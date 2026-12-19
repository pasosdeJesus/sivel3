import type { Kysely } from 'kysely'
import { createPublicClient, createWalletClient, http, parseAbi } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { celo, celoSepolia } from 'viem/chains'

import { REGIONAL_DONATION_ADDRESS, USDT_ADDRESS } from '@/lib/contractAddresses'
import {
  cuentaFondoRestauracion,
  cuentaTesoreria,
  direccionIglesias,
  microUsdtDe,
  transferirUsdtDefault,
  usdtDeMicro,
} from '@/lib/fondos'

// Tope mensual de ingresos por compra de créditos (R-#75, VISION.md §5).
//
// Base = compras verificadas del mes calendario UTC (`credit_ledger` con
// `reason='compra'` y `usdt_micro`). El 30 % nominal de PdJ se limita a 1.500 USD
// mensuales; el excedente se reparte en partes iguales entre el Fondo de
// Restauración, el Fondo de Iglesias y cada región activa. Todo el cálculo y las
// transferencias quedan auditables e idempotentes por periodo.

export const PORCENTAJE_PDJ = 30
export const TOPE_MENSUAL_USD_DEFAULT = 1500
export const TOPE_MENSUAL_ENV = 'INCOME_CAP_USD'

export interface TopeDeps {
  transferir?: (opciones: {
    privateKey: `0x${string}`
    hacia: string
    montoMicro: bigint
    onHash?: (hash: string) => Promise<void>
  }) => Promise<string>
  transferirRegion?: (opciones: {
    privateKey: `0x${string}`
    regionId: number
    montoMicro: bigint
    onHash?: (hash: string) => Promise<void>
  }) => Promise<string>
  verificarTx?: (hash: string) => Promise<'exitosa' | 'fallida' | 'pendiente'>
  ahora?: () => Date
  timeoutReclamoMs?: number
}

export type TipoDestinoTope = 'church' | 'restoration' | 'region'

export interface TransferenciaTope {
  id: number
  period: string
  reference: string
  destination_kind: TipoDestinoTope
  region_id: number | null
  amount_usdt: number
  destination: string | null
  status: string
  tx_hash: string | null
  error: string | null
}

export interface ResumenTope {
  period: string
  base_income_usdt: number
  pdj_share_usdt: number
  cap_usdt: number
  surplus_usdt: number
  status: string
  transfers: TransferenciaTope[]
}

export function topeMensualUsd(): number {
  const crudo = Number(process.env[TOPE_MENSUAL_ENV] || TOPE_MENSUAL_USD_DEFAULT)
  return Number.isFinite(crudo) && crudo > 0 ? crudo : TOPE_MENSUAL_USD_DEFAULT
}

export function periodoIngresosValido(periodo: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)
}

export function rangoPeriodoIngresos(periodo: string): { inicio: Date; fin: Date } {
  const [anio, mes] = periodo.split('-').map(Number)
  return {
    inicio: new Date(Date.UTC(anio, mes - 1, 1)),
    fin: new Date(Date.UTC(anio, mes, 1)),
  }
}

function cadena() {
  return process.env.NEXT_PUBLIC_NETWORK === 'celo' ? celo : celoSepolia
}

function rpcUrl(): string {
  return (process.env.NEXT_PUBLIC_RPC_URL || '').replace(/"/g, '')
}

const REGIONAL_ABI = parseAbi([
  'function assignDonation(uint256 regionId, address donor, uint256 amount, bytes32 txHash)',
])
const ERC20_ABI = parseAbi(['function transfer(address to, uint256 amount) returns (bool)'])

export async function transferirRegionDefault(opciones: {
  privateKey: `0x${string}`
  regionId: number
  montoMicro: bigint
  onHash?: (hash: string) => Promise<void>
}): Promise<string> {
  const chain = cadena()
  const account = privateKeyToAccount(opciones.privateKey)
  const walletClient = createWalletClient({ account, chain, transport: http(rpcUrl()) })
  const publicClient = createPublicClient({ chain, transport: http(rpcUrl()) })

  const transferHash = await walletClient.writeContract({
    address: USDT_ADDRESS as `0x${string}`,
    abi: ERC20_ABI,
    functionName: 'transfer',
    args: [REGIONAL_DONATION_ADDRESS as `0x${string}`, opciones.montoMicro],
    chain,
    account,
  })
  await publicClient.waitForTransactionReceipt({ hash: transferHash, timeout: 60_000 })
  if (opciones.onHash) await opciones.onHash(transferHash)

  const assignHash = await walletClient.writeContract({
    address: REGIONAL_DONATION_ADDRESS as `0x${string}`,
    abi: REGIONAL_ABI,
    functionName: 'assignDonation',
    args: [
      BigInt(opciones.regionId),
      account.address,
      opciones.montoMicro,
      transferHash as `0x${string}`,
    ],
    chain,
    account,
  })
  await publicClient.waitForTransactionReceipt({ hash: assignHash, timeout: 60_000 })
  return assignHash
}

async function verificarTxDefault(hash: string): Promise<'exitosa' | 'fallida' | 'pendiente'> {
  try {
    const publicClient = createPublicClient({ chain: cadena(), transport: http(rpcUrl()) })
    const recibo = await publicClient.getTransactionReceipt({ hash: hash as `0x${string}` })
    return recibo.status === 'success' ? 'exitosa' : 'fallida'
  } catch {
    return 'pendiente'
  }
}

function mensajeError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500)
}

interface FilaPeriodo {
  id: number
  period: string
  base_income_micro: string | number | bigint
  pdj_share_micro: string | number | bigint
  cap_micro: string | number | bigint
  surplus_micro: string | number | bigint
  status: string
}

interface FilaTransferencia {
  id: number
  period: string
  reference: string
  destination_kind: string
  region_id: number | null
  amount_micro: string | number | bigint
  destination: string | null
  status: string
  tx_hash: string | null
  error: string | null
  updated_at?: string | Date | null
}

function filaATransferencia(fila: FilaTransferencia): TransferenciaTope {
  return {
    id: Number(fila.id),
    period: fila.period,
    reference: fila.reference,
    destination_kind: fila.destination_kind as TipoDestinoTope,
    region_id: fila.region_id ?? null,
    amount_usdt: usdtDeMicro(fila.amount_micro ?? 0),
    destination: fila.destination ?? null,
    status: fila.status,
    tx_hash: fila.tx_hash ?? null,
    error: fila.error ?? null,
  }
}

async function calcularBaseIngresos(db: Kysely<any>, periodo: string): Promise<bigint> {
  const { inicio, fin } = rangoPeriodoIngresos(periodo)
  const filas = ((await db
    .selectFrom('credit_ledger')
    .select(['usdt_micro', 'created_at'])
    .where('reason', '=', 'compra')
    .where('created_at', '>=', inicio)
    .where('created_at', '<', fin)
    .execute()) ?? []) as unknown as {
    usdt_micro: string | number | bigint | null
    created_at?: string | Date | null
  }[]
  return filas.reduce((total, fila) => {
    if (fila.usdt_micro === null || fila.usdt_micro === undefined) return total
    const creado = fila.created_at ? new Date(fila.created_at) : null
    if (creado && (creado < inicio || creado >= fin)) return total
    return total + BigInt(fila.usdt_micro)
  }, 0n)
}

async function destinosDelPeriodo(db: Kysely<any>) {
  const destinos: Array<{
    kind: TipoDestinoTope
    regionId: number | null
    reference: string
    destinoConfigurado: () => string | null
  }> = [
    {
      kind: 'restoration',
      regionId: null,
      reference: 'restoration',
      destinoConfigurado: () => cuentaFondoRestauracion()?.direccion ?? null,
    },
    {
      kind: 'church',
      regionId: null,
      reference: 'church',
      destinoConfigurado: () => direccionIglesias(),
    },
  ]
  const regiones = ((await db.selectFrom('region').select('id').orderBy('id').execute()) ??
    []) as unknown as { id: number | string }[]
  for (const region of regiones) {
    const regionId = Number(region.id)
    if (!Number.isInteger(regionId) || regionId <= 0) continue
    destinos.push({
      kind: 'region',
      regionId,
      reference: `region:${regionId}`,
      destinoConfigurado: () => REGIONAL_DONATION_ADDRESS,
    })
  }
  return destinos
}

async function recalcularYRegistrar(
  db: Kysely<any>,
  periodo: string,
): Promise<FilaPeriodo> {
  const base = await calcularBaseIngresos(db, periodo)
  const pdjShare = (base * BigInt(PORCENTAJE_PDJ)) / 100n
  const cap = microUsdtDe(topeMensualUsd())
  const surplus = pdjShare > cap ? pdjShare - cap : 0n

  await db
    .insertInto('income_cap_period')
    .values({
      period: periodo,
      base_income_micro: base.toString(),
      pdj_share_micro: pdjShare.toString(),
      cap_micro: cap.toString(),
      surplus_micro: surplus.toString(),
      status: surplus > 0n ? 'calculado' : 'sin_excedente',
    } as any)
    .onConflict((oc: any) => oc.column('period').doNothing())
    .execute()

  const fila = (await db
    .selectFrom('income_cap_period')
    .selectAll()
    .where('period', '=', periodo)
    .executeTakeFirst()) as unknown as FilaPeriodo | undefined
  if (fila) return fila
  return {
    id: 0,
    period: periodo,
    base_income_micro: base.toString(),
    pdj_share_micro: pdjShare.toString(),
    cap_micro: cap.toString(),
    surplus_micro: surplus.toString(),
    status: surplus > 0n ? 'calculado' : 'sin_excedente',
  }
}

async function registrarTransferencias(
  db: Kysely<any>,
  periodo: string,
  surplus: bigint,
): Promise<void> {
  if (surplus <= 0n) return
  const destinos = await destinosDelPeriodo(db)
  if (destinos.length === 0) return
  const cuota = surplus / BigInt(destinos.length)
  const resto = Number(surplus % BigInt(destinos.length))

  for (let i = 0; i < destinos.length; i += 1) {
    const destino = destinos[i]
    const monto = cuota + (i < resto ? 1n : 0n)
    if (monto <= 0n) continue
    const reference = `${periodo}:${destino.reference}`
    await db
      .insertInto('income_cap_transfer')
      .values({
        period: periodo,
        reference,
        destination_kind: destino.kind,
        region_id: destino.regionId,
        amount_micro: monto.toString(),
        destination: destino.destinoConfigurado(),
        status: 'pendiente',
      } as any)
      .onConflict((oc: any) => oc.column('reference').doNothing())
      .execute()
  }
}

async function recuperarAtascadas(
  db: Kysely<any>,
  deps: TopeDeps,
  ahora: Date,
): Promise<void> {
  const filas = ((await db
    .selectFrom('income_cap_transfer')
    .selectAll()
    .where('status', '=', 'enviando')
    .execute()) ?? []) as unknown as FilaTransferencia[]
  const limite = ahora.getTime() - (deps.timeoutReclamoMs ?? 15 * 60_000)
  const verificar = deps.verificarTx ?? verificarTxDefault
  for (const fila of filas) {
    const actualizado = fila.updated_at ? new Date(fila.updated_at).getTime() : 0
    if (Number.isFinite(actualizado) && actualizado > limite) continue
    if (fila.tx_hash) {
      const estado = await verificar(fila.tx_hash)
      if (estado === 'exitosa') {
        await db
          .updateTable('income_cap_transfer')
          .set({ status: 'enviada', error: null, updated_at: ahora } as any)
          .where('id', '=', fila.id)
          .execute()
        continue
      }
      if (estado === 'pendiente') continue
    }
    await db
      .updateTable('income_cap_transfer')
      .set({
        status: 'pendiente',
        tx_hash: null,
        error: fila.tx_hash ? 'tx_fallida' : 'reclamo_vencido',
        updated_at: ahora,
      } as any)
      .where('id', '=', fila.id)
      .execute()
  }
}

async function procesarTransferencia(
  db: Kysely<any>,
  fila: FilaTransferencia,
  deps: TopeDeps,
  ahora: Date,
): Promise<void> {
  if (fila.status === 'enviada') return
  const monto = BigInt(fila.amount_micro ?? 0)
  if (monto <= 0n) return

  let destino: string | null
  if (fila.destination_kind === 'church') destino = direccionIglesias()
  else if (fila.destination_kind === 'restoration') destino = cuentaFondoRestauracion()?.direccion ?? null
  else destino = REGIONAL_DONATION_ADDRESS

  if (!destino) {
    await db
      .updateTable('income_cap_transfer')
      .set({ status: 'pendiente', error: 'sin_destino', destination: null, updated_at: ahora } as any)
      .where('id', '=', fila.id)
      .execute()
    return
  }

  const fuente = cuentaTesoreria()
  if (!fuente) {
    await db
      .updateTable('income_cap_transfer')
      .set({ status: 'pendiente', error: 'sin_llave_tesoreria', destination: destino, updated_at: ahora } as any)
      .where('id', '=', fila.id)
      .execute()
    return
  }

  const reclamada = await db
    .updateTable('income_cap_transfer')
    .set({ status: 'enviando', destination: destino, updated_at: ahora } as any)
    .where('id', '=', fila.id)
    .where('status', '=', 'pendiente')
    .returning('id')
    .executeTakeFirst()
  if (!reclamada) return

  try {
    const onHash = async (hash: string) => {
      await db
        .updateTable('income_cap_transfer')
        .set({ tx_hash: hash, destination: destino, updated_at: ahora } as any)
        .where('id', '=', fila.id)
        .execute()
    }
    let hash: string
    if (fila.destination_kind === 'region') {
      const transferirRegion = deps.transferirRegion ?? transferirRegionDefault
      hash = await transferirRegion({
        privateKey: fuente.privateKey,
        regionId: Number(fila.region_id),
        montoMicro: monto,
        onHash,
      })
    } else {
      const transferir = deps.transferir ?? transferirUsdtDefault
      hash = await transferir({
        privateKey: fuente.privateKey,
        hacia: destino,
        montoMicro: monto,
        onHash,
      })
    }
    await db
      .updateTable('income_cap_transfer')
      .set({ status: 'enviada', tx_hash: hash, error: null, destination: destino, updated_at: ahora } as any)
      .where('id', '=', fila.id)
      .execute()
  } catch (error) {
    await db
      .updateTable('income_cap_transfer')
      .set({ status: 'pendiente', error: mensajeError(error), destination: destino, updated_at: ahora } as any)
      .where('id', '=', fila.id)
      .execute()
  }
}

async function leerResumen(
  db: Kysely<any>,
  fila: FilaPeriodo,
): Promise<ResumenTope> {
  const transferencias = ((await db
    .selectFrom('income_cap_transfer')
    .selectAll()
    .where('period', '=', fila.period)
    .orderBy('id', 'asc')
    .execute()) ?? []) as unknown as FilaTransferencia[]
  return {
    period: fila.period,
    base_income_usdt: usdtDeMicro(fila.base_income_micro),
    pdj_share_usdt: usdtDeMicro(fila.pdj_share_micro),
    cap_usdt: usdtDeMicro(fila.cap_micro),
    surplus_usdt: usdtDeMicro(fila.surplus_micro),
    status: fila.status,
    transfers: transferencias.map(filaATransferencia),
  }
}

/** Calcula y ejecuta (idempotentemente) el tope y reparto de un periodo. */
export async function procesarTopeMensual(
  db: Kysely<any>,
  periodo: string,
  deps: TopeDeps = {},
): Promise<ResumenTope> {
  if (!periodoIngresosValido(periodo)) throw new Error('periodo inválido')
  const ahora = deps.ahora?.() ?? new Date()
  await recuperarAtascadas(db, deps, ahora)
  let fila = await recalcularYRegistrar(db, periodo)
  const surplus = BigInt(fila.surplus_micro ?? 0)
  if (surplus > 0n) {
    await registrarTransferencias(db, periodo, surplus)
    const pendientes = ((await db
      .selectFrom('income_cap_transfer')
      .selectAll()
      .where('period', '=', periodo)
      .orderBy('id', 'asc')
      .limit(100)
      .execute()) ?? []) as unknown as FilaTransferencia[]
    for (const transferencia of pendientes) {
      await procesarTransferencia(db, transferencia, deps, ahora)
    }
    const trasEnvio = ((await db
      .selectFrom('income_cap_transfer')
      .selectAll()
      .where('period', '=', periodo)
      .execute()) ?? []) as unknown as FilaTransferencia[]
    const todasEnviadas =
      trasEnvio.length > 0 && trasEnvio.every((t) => t.status === 'enviada')
    await db
      .updateTable('income_cap_period')
      .set({
        status: todasEnviadas ? 'distribuido' : 'pendiente',
        updated_at: ahora,
      } as any)
      .where('period', '=', periodo)
      .execute()
    fila = {
      ...fila,
      status: todasEnviadas ? 'distribuido' : 'pendiente',
    }
  }
  return leerResumen(db, fila)
}

/** Lectura del cálculo y transferencias de un periodo (público, sin datos personales). */
export async function resumenTopeMensual(
  db: Kysely<any>,
  periodo: string,
): Promise<ResumenTope | null> {
  if (!periodoIngresosValido(periodo)) throw new Error('periodo inválido')
  const fila = (await db
    .selectFrom('income_cap_period')
    .selectAll()
    .where('period', '=', periodo)
    .executeTakeFirst()) as unknown as FilaPeriodo | undefined
  if (!fila) return null
  return leerResumen(db, fila)
}
