import { createPublicClient, createWalletClient, http, parseAbi } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { celo, celoSepolia } from 'viem/chains'
import type { Kysely } from 'kysely'

import { USDT_ADDRESS } from '@/lib/contractAddresses'

// Diezmo de ingresos por compra de créditos y Fondo de Restauración (R-#18,
// R-#19, VISION.md §6).
//
// Al verificar una compra de créditos:
//  - 5% va a la billetera del fondo de iglesias de learn.tg
//    (`LEARNTG_CHURCH_FUND_ADDRESS`, sólo se necesita la dirección);
//  - 5% va a la billetera del Fondo de Restauración, derivada de
//    `RESTORATION_FUND_PRIVATE_KEY` (la llave también firma los desembolsos a
//    víctimas acreditadas).
// Las transferencias salen de la tesorería (`CREDITS_TREASURY_PRIVATE_KEY` o,
// si no está, `PRIVATE_KEY`), cuya dirección debe coincidir con
// `CREDITS_TREASURY_ADDRESS`. Si falta una dirección/llave o falla la red, la
// obligación queda `pendiente` en `tithe_transfer` y la compra no se pierde.
//
// Una víctima acreditada recibe el desembolso de bienvenida (5 USDT por omisión,
// `VICTIM_FUND_PAYOUT_USDT`) desde el Fondo de Restauración; si no hay saldo o
// llave queda en `victim_fund_payout` en fila de espera. La cola se reintenta al
// recibir el 5% de una compra de créditos y al acreditar a otra víctima.

export const PORCENTAJE_IGLESIAS = 5
export const PORCENTAJE_RESTAURACION = 5
export const MICRO_USDT = 1_000_000
export const VICTIM_PAYOUT_USDT_DEFAULT = 5
export const VICTIM_PAYOUT_USDT_MAX = 5

export const CHURCH_FUND_ENV = 'LEARNTG_CHURCH_FUND_ADDRESS'
export const RESTORATION_FUND_KEY_ENV = 'RESTORATION_FUND_PRIVATE_KEY'
export const TREASURY_KEY_ENV = 'CREDITS_TREASURY_PRIVATE_KEY'
export const VICTIM_PAYOUT_ENV = 'VICTIM_FUND_PAYOUT_USDT'

const WALLET_RE = /^0x[0-9a-fA-F]{40}$/
const KEY_RE = /^0x[0-9a-fA-F]{64}$/

const ERC20_ABI = parseAbi([
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
])

function cadena() {
  return process.env.NEXT_PUBLIC_NETWORK === 'celo' ? celo : celoSepolia
}

function rpcUrl(): string {
  return (process.env.NEXT_PUBLIC_RPC_URL || '').replace(/"/g, '')
}

export function direccionIglesias(): string | null {
  const raw = (process.env[CHURCH_FUND_ENV] || '').trim()
  if (!WALLET_RE.test(raw)) return null
  return raw.toLowerCase()
}

export interface CuentaFondo {
  cuenta: ReturnType<typeof privateKeyToAccount>
  direccion: string
  privateKey: `0x${string}`
}

/** Cuenta del Fondo de Restauración derivada de `RESTORATION_FUND_PRIVATE_KEY`. */
export function cuentaFondoRestauracion(): CuentaFondo | null {
  const raw = (process.env[RESTORATION_FUND_KEY_ENV] || '').trim()
  if (!KEY_RE.test(raw)) return null
  const privateKey = raw as `0x${string}`
  const cuenta = privateKeyToAccount(privateKey)
  return { cuenta, direccion: cuenta.address.toLowerCase(), privateKey }
}

/**
 * Cuenta de la tesorería que firma el diezmo. Usa `CREDITS_TREASURY_PRIVATE_KEY`
 * y, si no está, `PRIVATE_KEY`; si `CREDITS_TREASURY_ADDRESS` está definida debe
 * coincidir con la dirección derivada para no mover fondos desde otra billetera.
 */
export function cuentaTesoreria(): CuentaFondo | null {
  const raw = (process.env[TREASURY_KEY_ENV] || process.env.PRIVATE_KEY || '').trim()
  if (!KEY_RE.test(raw)) return null
  const privateKey = raw as `0x${string}`
  const cuenta = privateKeyToAccount(privateKey)
  const direccion = cuenta.address.toLowerCase()
  const esperada = (process.env.CREDITS_TREASURY_ADDRESS || '').trim().toLowerCase()
  if (esperada && WALLET_RE.test(esperada) && direccion !== esperada) return null
  return { cuenta, direccion, privateKey }
}

export function montoVictimaMicro(): bigint {
  const crudo = Number(process.env[VICTIM_PAYOUT_ENV] || VICTIM_PAYOUT_USDT_DEFAULT)
  const usdt = Number.isFinite(crudo) && crudo > 0 ? crudo : VICTIM_PAYOUT_USDT_DEFAULT
  const acotado = Math.min(usdt, VICTIM_PAYOUT_USDT_MAX)
  return BigInt(Math.round(acotado * MICRO_USDT))
}

export function microUsdtDe(usdt: number): bigint {
  if (!Number.isFinite(usdt) || usdt <= 0) return 0n
  return BigInt(Math.round(usdt * MICRO_USDT))
}

export function usdtDeMicro(micro: bigint | number | string): number {
  return Number(BigInt(micro)) / MICRO_USDT
}

export interface TransferenciaFondo {
  privateKey: `0x${string}`
  hacia: string
  montoMicro: bigint
  onHash?: (hash: string) => Promise<void>
}

export type EstadoTx = 'exitosa' | 'fallida' | 'pendiente'

export interface FondosDeps {
  transferir?: (opciones: TransferenciaFondo) => Promise<string>
  saldoUsdt?: (direccion: string) => Promise<bigint>
  verificarTx?: (hash: string) => Promise<EstadoTx>
  ahora?: () => Date
  timeoutReclamoMs?: number
}

const RECLAMO_TIMEOUT_MS = 15 * 60_000

async function transferirUsdtDefault(opciones: TransferenciaFondo): Promise<string> {
  const chain = cadena()
  const rpc = rpcUrl()
  const account = privateKeyToAccount(opciones.privateKey)
  const walletClient = createWalletClient({ account, chain, transport: http(rpc) })
  const publicClient = createPublicClient({ chain, transport: http(rpc) })
  const hash = await walletClient.writeContract({
    address: USDT_ADDRESS as `0x${string}`,
    abi: ERC20_ABI,
    functionName: 'transfer',
    args: [opciones.hacia as `0x${string}`, opciones.montoMicro],
    chain,
    account,
  })
  if (opciones.onHash) {
    try {
      await opciones.onHash(hash)
    } catch (error) {
      console.error('[fondos] no se pudo guardar el hash de la transferencia:', error)
    }
  }
  await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 })
  return hash
}

async function saldoUsdtDefault(direccion: string): Promise<bigint> {
  const chain = cadena()
  const publicClient = createPublicClient({ chain, transport: http(rpcUrl()) })
  const saldo = await publicClient.readContract({
    address: USDT_ADDRESS as `0x${string}`,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [direccion as `0x${string}`],
  })
  return BigInt(saldo)
}

async function verificarTxDefault(hash: string): Promise<EstadoTx> {
  try {
    const chain = cadena()
    const publicClient = createPublicClient({ chain, transport: http(rpcUrl()) })
    const recibo = await publicClient.getTransactionReceipt({
      hash: hash as `0x${string}`,
    })
    return recibo.status === 'success' ? 'exitosa' : 'fallida'
  } catch {
    return 'pendiente'
  }
}

function mensajeError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500)
}

export type TipoDiezmo = 'church' | 'restoration'

export interface DiezmoResultado {
  kind: TipoDiezmo
  estado: 'enviada' | 'pendiente'
  monto_usdt: number
  destino: string | null
  tx_hash: string | null
  error: string | null
}

interface FilaDiezmo {
  id: number
  source_tx_hash: string
  kind: TipoDiezmo
  amount_micro: string | number | bigint
  destination: string | null
  status: string
  tx_hash: string | null
  error: string | null
  updated_at?: string | Date | null
}

async function actualizarDiezmo(
  db: Kysely<any>,
  id: number,
  cambios: Record<string, unknown>,
  ahora: Date,
): Promise<void> {
  await db
    .updateTable('tithe_transfer')
    .set({ ...cambios, updated_at: ahora } as any)
    .where('id', '=', id)
    .execute()
}

async function intentarDiezmo(
  db: Kysely<any>,
  fila: FilaDiezmo,
  deps: FondosDeps,
  ahora: Date,
): Promise<DiezmoResultado> {
  const monto = BigInt(fila.amount_micro ?? 0)
  const base: DiezmoResultado = {
    kind: fila.kind,
    estado: 'pendiente',
    monto_usdt: usdtDeMicro(monto),
    destino: fila.destination ?? null,
    tx_hash: fila.tx_hash ?? null,
    error: fila.error ?? null,
  }
  if (fila.status === 'enviada') {
    return { ...base, estado: 'enviada' }
  }
  if (monto <= 0n) {
    return base
  }

  let destino: string | null
  if (fila.kind === 'church') {
    destino = direccionIglesias()
    if (!destino) {
      const error = 'sin_direccion_iglesias'
      await actualizarDiezmo(db, fila.id, { error }, ahora)
      return { ...base, error }
    }
  } else {
    destino = cuentaFondoRestauracion()?.direccion ?? null
    if (!destino) {
      const error = 'sin_llave_fondo_restauracion'
      await actualizarDiezmo(db, fila.id, { error }, ahora)
      return { ...base, error }
    }
  }

  const fuente = cuentaTesoreria()
  if (!fuente) {
    const error = 'sin_llave_tesoreria'
    await actualizarDiezmo(db, fila.id, { destination: destino, error }, ahora)
    return { ...base, destino, error }
  }

  // Reclama la fila para no pagar dos veces si dos peticiones llegan a la vez.
  const reclamada = await db
    .updateTable('tithe_transfer')
    .set({ status: 'enviando', destination: destino, updated_at: ahora } as any)
    .where('id', '=', fila.id)
    .where('status', '=', 'pendiente')
    .returning('id')
    .executeTakeFirst()
  if (!reclamada) {
    return { ...base, destino }
  }

  try {
    const transferir = deps.transferir ?? transferirUsdtDefault
    const txHash = await transferir({
      privateKey: fuente.privateKey,
      hacia: destino,
      montoMicro: monto,
      onHash: async (hash) => {
        await actualizarDiezmo(
          db,
          fila.id,
          { tx_hash: hash, destination: destino },
          ahora,
        )
      },
    })
    await actualizarDiezmo(
      db,
      fila.id,
      { status: 'enviada', tx_hash: txHash, error: null, destination: destino },
      ahora,
    )
    return { ...base, estado: 'enviada', destino, tx_hash: txHash, error: null }
  } catch (error) {
    const mensaje = mensajeError(error)
    await actualizarDiezmo(
      db,
      fila.id,
      { status: 'pendiente', destination: destino, error: mensaje },
      ahora,
    )
    return { ...base, destino, error: mensaje }
  }
}

/** Recupera reclamos vencidos en `enviando` verificando su transacción. */
async function recuperarDiezmosAtascados(
  db: Kysely<any>,
  deps: FondosDeps,
  ahora: Date,
): Promise<number> {
  const filas = (await db
    .selectFrom('tithe_transfer')
    .selectAll()
    .where('status', '=', 'enviando')
    .execute()) as unknown as FilaDiezmo[]
  const limite = ahora.getTime() - (deps.timeoutReclamoMs ?? RECLAMO_TIMEOUT_MS)
  const verificar = deps.verificarTx ?? verificarTxDefault
  let recuperados = 0

  for (const fila of filas) {
    const actualizado = fila.updated_at ? new Date(fila.updated_at).getTime() : 0
    if (Number.isFinite(actualizado) && actualizado > limite) continue
    if (fila.tx_hash) {
      const estado = await verificar(fila.tx_hash)
      if (estado === 'exitosa') {
        await actualizarDiezmo(db, fila.id, { status: 'enviada', error: null }, ahora)
        recuperados += 1
        continue
      }
      if (estado === 'pendiente') continue
    }
    await actualizarDiezmo(
      db,
      fila.id,
      {
        status: 'pendiente',
        tx_hash: null,
        error: fila.tx_hash ? 'tx_fallida' : 'reclamo_vencido',
      },
      ahora,
    )
  }
  return recuperados
}

/**
 * Registra y, cuando hay llaves/direcciones, transfiere el 5% a iglesias y el 5%
 * al Fondo de Restauración de una compra de créditos. Idempotente por
 * `(source_tx_hash, kind)`: repetir la misma transacción no crea otra obligación
 * ni vuelve a pagar una ya `enviada`.
 */
export async function registrarDiezmoCompra(
  db: Kysely<any>,
  input: { txHash: string; montoUSDT: number },
  deps: FondosDeps = {},
): Promise<DiezmoResultado[]> {
  const txHash = input.txHash.trim().toLowerCase()
  const montoMicro = microUsdtDe(input.montoUSDT)
  const ahora = deps.ahora?.() ?? new Date()
  await recuperarDiezmosAtascados(db, deps, ahora)
  const partes: { kind: TipoDiezmo; monto: bigint }[] = [
    { kind: 'church', monto: (montoMicro * BigInt(PORCENTAJE_IGLESIAS)) / 100n },
    { kind: 'restoration', monto: (montoMicro * BigInt(PORCENTAJE_RESTAURACION)) / 100n },
  ]

  const resultados: DiezmoResultado[] = []
  for (const parte of partes) {
    await db
      .insertInto('tithe_transfer')
      .values({
        source_tx_hash: txHash,
        kind: parte.kind,
        amount_micro: parte.monto.toString(),
        status: 'pendiente',
        created_at: ahora,
        updated_at: ahora,
      } as any)
      .onConflict((oc: any) => oc.columns(['source_tx_hash', 'kind']).doNothing())
      .execute()

    const fila = (await db
      .selectFrom('tithe_transfer')
      .selectAll()
      .where('source_tx_hash', '=', txHash)
      .where('kind', '=', parte.kind)
      .executeTakeFirst()) as unknown as FilaDiezmo | undefined
    if (!fila) continue
    resultados.push(await intentarDiezmo(db, fila, deps, ahora))
  }
  return resultados
}

/** Reintenta las obligaciones `pendiente` de `tithe_transfer` (operador/cron). */
export async function procesarDiezmosPendientes(
  db: Kysely<any>,
  deps: FondosDeps = {},
): Promise<{ enviados: number; pendientes: number }> {
  const ahora = deps.ahora?.() ?? new Date()
  const recuperados = await recuperarDiezmosAtascados(db, deps, ahora)
  const filas = (await db
    .selectFrom('tithe_transfer')
    .selectAll()
    .where('status', '=', 'pendiente')
    .orderBy('id', 'asc')
    .limit(100)
    .execute()) as unknown as FilaDiezmo[]

  let enviados = recuperados
  let pendientes = 0
  for (const fila of filas) {
    const resultado = await intentarDiezmo(db, fila, deps, ahora)
    if (resultado.estado === 'enviada') enviados += 1
    else pendientes += 1
  }
  return { enviados, pendientes }
}

export interface PagoVictima {
  estado: 'pagado' | 'pendiente'
  monto_usdt: number
  tx_hash: string | null
  error: string | null
  en_cola: boolean
}

interface FilaPagoVictima {
  id: number
  wallet: string
  amount_micro: string | number | bigint
  status: string
  tx_hash: string | null
  error: string | null
  updated_at?: string | Date | null
}

function filaAPago(fila: FilaPagoVictima): PagoVictima {
  const pagado = fila.status === 'pagado'
  return {
    estado: pagado ? 'pagado' : 'pendiente',
    monto_usdt: usdtDeMicro(fila.amount_micro),
    tx_hash: fila.tx_hash ?? null,
    error: fila.error ?? null,
    en_cola: !pagado,
  }
}

export async function estadoPagoVictima(
  db: Kysely<any>,
  wallet: string,
): Promise<PagoVictima | null> {
  const fila = (await db
    .selectFrom('victim_fund_payout')
    .selectAll()
    .where('wallet', '=', wallet.trim().toLowerCase())
    .executeTakeFirst()) as unknown as FilaPagoVictima | undefined
  return fila ? filaAPago(fila) : null
}

/** Recupera reclamos vencidos en `pagando` verificando su transacción. */
async function recuperarPagosAtascados(
  db: Kysely<any>,
  deps: FondosDeps,
  ahora: Date,
): Promise<number> {
  const filas = (await db
    .selectFrom('victim_fund_payout')
    .selectAll()
    .where('status', '=', 'pagando')
    .execute()) as unknown as FilaPagoVictima[]
  const limite = ahora.getTime() - (deps.timeoutReclamoMs ?? RECLAMO_TIMEOUT_MS)
  const verificar = deps.verificarTx ?? verificarTxDefault
  let recuperados = 0

  for (const fila of filas) {
    const actualizado = fila.updated_at ? new Date(fila.updated_at).getTime() : 0
    if (Number.isFinite(actualizado) && actualizado > limite) continue
    if (fila.tx_hash) {
      const estado = await verificar(fila.tx_hash)
      if (estado === 'exitosa') {
        await db
          .updateTable('victim_fund_payout')
          .set({
            status: 'pagado',
            error: null,
            paid_at: ahora,
            updated_at: ahora,
          } as any)
          .where('id', '=', fila.id)
          .execute()
        recuperados += 1
        continue
      }
      if (estado === 'pendiente') continue
    }
    await db
      .updateTable('victim_fund_payout')
      .set({
        status: 'pendiente',
        tx_hash: null,
        error: fila.tx_hash ? 'tx_fallida' : 'reclamo_vencido',
        updated_at: ahora,
      } as any)
      .where('id', '=', fila.id)
      .execute()
  }
  return recuperados
}

/**
 * Procesa la fila de espera de víctimas con el saldo del Fondo de Restauración:
 * paga en orden de llegada mientras alcance el saldo y detiene la cola si falta
 * saldo o llave. Idempotente: cada fila se reclama antes de transferir.
 */
export async function procesarColaFondoVictima(
  db: Kysely<any>,
  deps: FondosDeps = {},
): Promise<{ pagados: number; pendientes: number }> {
  const ahora = deps.ahora ?? (() => new Date())
  const recuperados = await recuperarPagosAtascados(db, deps, ahora())
  const filas = (await db
    .selectFrom('victim_fund_payout')
    .selectAll()
    .where('status', '=', 'pendiente')
    .orderBy('id', 'asc')
    .limit(100)
    .execute()) as unknown as FilaPagoVictima[]

  if (filas.length === 0) return { pagados: recuperados, pendientes: 0 }

  const fondo = cuentaFondoRestauracion()
  if (!fondo) return { pagados: recuperados, pendientes: filas.length }

  const leerSaldo = deps.saldoUsdt ?? saldoUsdtDefault
  let saldo: bigint
  try {
    saldo = await leerSaldo(fondo.direccion)
  } catch (error) {
    console.error('[fondos] no se pudo consultar el saldo del fondo de restauración:', error)
    return { pagados: recuperados, pendientes: filas.length }
  }

  const transferir = deps.transferir ?? transferirUsdtDefault
  let pagados = 0

  for (const fila of filas) {
    const monto = BigInt(fila.amount_micro ?? 0)
    if (monto <= 0n) continue
    if (saldo < monto) break

    const reclamada = await db
      .updateTable('victim_fund_payout')
      .set({ status: 'pagando', updated_at: ahora() } as any)
      .where('id', '=', fila.id)
      .where('status', '=', 'pendiente')
      .returning('id')
      .executeTakeFirst()
    if (!reclamada) continue

    try {
      const txHash = await transferir({
        privateKey: fondo.privateKey,
        hacia: fila.wallet,
        montoMicro: monto,
        onHash: async (hash) => {
          await db
            .updateTable('victim_fund_payout')
            .set({ tx_hash: hash, updated_at: ahora() } as any)
            .where('id', '=', fila.id)
            .execute()
        },
      })
      const pagadoEn = ahora()
      await db
        .updateTable('victim_fund_payout')
        .set({
          status: 'pagado',
          tx_hash: txHash,
          error: null,
          paid_at: pagadoEn,
          updated_at: pagadoEn,
        } as any)
        .where('id', '=', fila.id)
        .execute()
      saldo -= monto
      pagados += 1
    } catch (error) {
      const mensaje = mensajeError(error)
      await db
        .updateTable('victim_fund_payout')
        .set({ status: 'pendiente', error: mensaje, updated_at: ahora() } as any)
        .where('id', '=', fila.id)
        .execute()
      break
    }
  }

  return { pagados: recuperados + pagados, pendientes: filas.length - pagados }
}

/**
 * Garantiza el desembolso de bienvenida de una víctima acreditada: si el Fondo
 * de Restauración tiene saldo y llave lo transfiere; si no, la deja en la fila
 * de espera. Nunca lanza por falta de saldo/llave; devuelve el estado del pago.
 */
export async function otorgarFondoVictima(
  db: Kysely<any>,
  wallet: string,
  deps: FondosDeps = {},
): Promise<PagoVictima> {
  const direccion = wallet.trim().toLowerCase()
  if (!WALLET_RE.test(direccion)) {
    throw new Error('Billetera inválida')
  }
  const montoMicro = montoVictimaMicro()
  const ahora = deps.ahora?.() ?? new Date()
  await db
    .insertInto('victim_fund_payout')
    .values({
      wallet: direccion,
      amount_micro: montoMicro.toString(),
      status: 'pendiente',
      created_at: ahora,
      updated_at: ahora,
    } as any)
    .onConflict((oc: any) => oc.column('wallet').doNothing())
    .execute()

  await procesarColaFondoVictima(db, deps)
  const pago = await estadoPagoVictima(db, direccion)
  return (
    pago ?? {
      estado: 'pendiente' as const,
      monto_usdt: usdtDeMicro(montoMicro),
      tx_hash: null,
      error: null,
      en_cola: true,
    }
  )
}

export interface DiezmoPublico {
  id: number
  kind: TipoDiezmo
  source_tx_hash: string
  amount_usdt: number
  destination: string | null
  status: string
  tx_hash: string | null
  created_at: Date | string | null
  updated_at: Date | string | null
}

/**
 * Lectura pública y mínima de las obligaciones/transferencias del diezmo
 * (`tithe_transfer`) para transparencia (R-#19): monto en USDT, destino, estado
 * y hashes; nunca datos personales.
 */
export async function diezmosPublicos(
  db: Kysely<any>,
  limite = 100,
): Promise<DiezmoPublico[]> {
  const tope = Math.min(Math.max(Math.floor(limite) || 100, 1), 500)
  const filas = (await db
    .selectFrom('tithe_transfer')
    .select([
      'id',
      'kind',
      'source_tx_hash',
      'amount_micro',
      'destination',
      'status',
      'tx_hash',
      'created_at',
      'updated_at',
    ])
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(tope)
    .execute()) as unknown as {
    id: number
    kind: TipoDiezmo
    source_tx_hash: string
    amount_micro: string | number | bigint
    destination: string | null
    status: string
    tx_hash: string | null
    created_at: Date | string | null
    updated_at: Date | string | null
  }[]

  return filas.map((fila) => ({
    id: Number(fila.id),
    kind: fila.kind,
    source_tx_hash: fila.source_tx_hash,
    amount_usdt: usdtDeMicro(fila.amount_micro),
    destination: fila.destination,
    status: fila.status,
    tx_hash: fila.tx_hash,
    created_at: fila.created_at,
    updated_at: fila.updated_at,
  }))
}
