import { sql, type Kysely } from 'kysely'
import { createPublicClient, createWalletClient, http, parseAbi } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { celo, celoSepolia } from 'viem/chains'

import { REGIONAL_DONATION_ADDRESS } from '@/lib/contractAddresses'
import { acreditar } from '@/lib/creditos'
import { identidadEnLearnTg } from '@/lib/learnTgPartner'
import { cuentaTesoreria, microUsdtDe, usdtDeMicro, type CuentaFondo } from '@/lib/fondos'
import { recompensaCreditos } from '@/lib/precios'
import { transferirRegionDefault } from '@/lib/topeIngresos'

// Pagos con los fondos regionales (R-#78, VISION.md §3.1, §3.2, §4 y §5).
//
// Los saldos por región viven en `SIVeL3RegionalDonationV2`; el contrato paga
// con su `withdraw(regionId, amount, to)` (sólo el owner). Si falta saldo,
// llave o la billetera no está verificada en learn.tg, el pago se compensa en
// créditos con el libro mayor. Cada intento queda en `regional_payout` con
// referencia idempotente y sin datos personales de víctimas o fuentes.

export const REGIONAL_FUND_KEY_ENV = 'REGIONAL_FUND_PRIVATE_KEY'
export const DOCUMENTER_STIPEND_ENV = 'DOCUMENTER_STIPEND_USDT'
export const ESTIPENDIO_DOCUMENTER_USDT = 300
export const CREDITOS_EQUIVALENTES_POR_USDT = 100
export const COMPENSACION_PREALERTA_USDT = 6

const REGIONAL_DONATION_ABI = parseAbi([
  'function regionalBalances(uint256 regionId) view returns (uint256)',
  'function withdraw(uint256 regionId, uint256 amount, address to)',
])

export type TipoPagoRegional = 'citizen_reward' | 'documenter_compensation'

export interface OpcionesPagoRegional {
  kind: TipoPagoRegional
  reference: string
  regionId: number
  wallet: string
  preAlertId: number | null
  score: number | null
  amountMicro: bigint
  credits: number
  rule: string
  creditRule: string
}

export interface PagoRegional {
  estado: 'pagado' | 'creditos' | 'pendiente' | 'tope'
  kind: TipoPagoRegional
  region_id: number
  amount_usdt: number
  credits: number
  tx_hash: string | null
  error: string | null
  duplicado: boolean
}

export interface FondosRegionalesDeps {
  retirarRegional?: (opciones: {
    privateKey: `0x${string}`
    regionId: number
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
  saldoRegional?: (regionId: number) => Promise<bigint>
  verificarWallet?: (wallet: string) => Promise<boolean>
  verificarTx?: (hash: string) => Promise<'exitosa' | 'fallida' | 'pendiente'>
  ahora?: () => Date
  timeoutReclamoMs?: number
  regionId?: number
}

const RECLAMO_TIMEOUT_MS = 15 * 60_000
const WALLET_RE = /^0x[0-9a-fA-F]{40}$/
const KEY_RE = /^0x[0-9a-fA-F]{64}$/

function cadena() {
  return process.env.NEXT_PUBLIC_NETWORK === 'celo' ? celo : celoSepolia
}

function rpcUrl(): string {
  return (process.env.NEXT_PUBLIC_RPC_URL || '').replace(/"/g, '')
}

function mensajeError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500)
}

/** Cuenta owner del contrato regional derivada de `REGIONAL_FUND_PRIVATE_KEY`. */
export function cuentaFondoRegional(): CuentaFondo | null {
  const raw = (process.env[REGIONAL_FUND_KEY_ENV] || '').trim()
  if (!KEY_RE.test(raw)) return null
  const privateKey = raw as `0x${string}`
  const cuenta = privateKeyToAccount(privateKey)
  return { cuenta, direccion: cuenta.address.toLowerCase(), privateKey }
}

async function saldoRegionalDefault(regionId: number): Promise<bigint> {
  const publicClient = createPublicClient({ chain: cadena(), transport: http(rpcUrl()) })
  const saldo = await publicClient.readContract({
    address: REGIONAL_DONATION_ADDRESS as `0x${string}`,
    abi: REGIONAL_DONATION_ABI,
    functionName: 'regionalBalances',
    args: [BigInt(regionId)],
  })
  return BigInt(saldo)
}

async function retirarRegionalDefault(opciones: {
  privateKey: `0x${string}`
  regionId: number
  hacia: string
  montoMicro: bigint
  onHash?: (hash: string) => Promise<void>
}): Promise<string> {
  const chain = cadena()
  const account = privateKeyToAccount(opciones.privateKey)
  const walletClient = createWalletClient({ account, chain, transport: http(rpcUrl()) })
  const publicClient = createPublicClient({ chain, transport: http(rpcUrl()) })
  const hash = await walletClient.writeContract({
    address: REGIONAL_DONATION_ADDRESS as `0x${string}`,
    abi: REGIONAL_DONATION_ABI,
    functionName: 'withdraw',
    args: [BigInt(opciones.regionId), opciones.montoMicro, opciones.hacia as `0x${string}`],
    chain,
    account,
  })
  if (opciones.onHash) {
    try {
      await opciones.onHash(hash)
    } catch (error) {
      console.error('[fondosRegionales] no se pudo guardar el hash del retiro:', error)
    }
  }
  await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 })
  return hash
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

export function estipendioDocumenterUsdt(): number {
  const crudo = Number(process.env[DOCUMENTER_STIPEND_ENV] || ESTIPENDIO_DOCUMENTER_USDT)
  return Number.isFinite(crudo) && crudo > 0 ? crudo : ESTIPENDIO_DOCUMENTER_USDT
}

/** Región de una prealerta: columna directa o departamento del `json_data`. */
export async function regionDePrealerta(
  db: Kysely<any>,
  preAlert: Record<string, any>,
): Promise<number | null> {
  const directa = Number(preAlert?.region_id)
  if (Number.isInteger(directa) && directa > 0) return directa
  const departamento = preAlert?.json_data?.departamento
  if (typeof departamento === 'string' && departamento.trim()) {
    try {
      const fila = await db
        .selectFrom('msip_departamento as d')
        .innerJoin('sivel2_gen_departamento_region as dr', 'dr.departamento_id', 'd.id')
        .select('dr.region_id as region_id')
        .where(sql<boolean>`lower(d.nombre) = lower(${departamento.trim()})`)
        .executeTakeFirst()
      const id = Number(fila?.region_id)
      if (Number.isInteger(id) && id > 0) return id
    } catch (error) {
      console.error('[fondosRegionales] no se pudo resolver la región:', error)
    }
  }
  return null
}

interface FilaPago {
  id: number
  kind: string
  reference: string
  region_id: number
  wallet: string
  pre_alert_id: number | null
  score: number | null
  amount_micro: string | number | bigint
  credits: number | null
  rule: string
  status: string
  tx_hash: string | null
  error: string | null
  created_at?: string | Date | null
  updated_at?: string | Date | null
}

function filaAPago(fila: FilaPago, duplicado: boolean): PagoRegional {
  const estado =
    fila.status === 'pagado'
      ? 'pagado'
      : fila.status === 'creditos'
        ? 'creditos'
        : fila.status === 'tope'
          ? 'tope'
          : 'pendiente'
  return {
    estado,
    kind: fila.kind as TipoPagoRegional,
    region_id: Number(fila.region_id),
    amount_usdt:
      estado === 'pagado' || estado === 'pendiente'
        ? usdtDeMicro(fila.amount_micro ?? 0)
        : 0,
    credits: Number(fila.credits ?? 0),
    tx_hash: fila.tx_hash ?? null,
    error: fila.error ?? null,
    duplicado,
  }
}

async function actualizarPago(
  db: Kysely<any>,
  id: number,
  cambios: Record<string, unknown>,
  ahora: Date,
): Promise<void> {
  await db
    .updateTable('regional_payout')
    .set({ ...cambios, updated_at: ahora } as any)
    .where('id', '=', id)
    .execute()
}

async function recuperarPagosAtascados(
  db: Kysely<any>,
  deps: FondosRegionalesDeps,
  ahora: Date,
): Promise<void> {
  const filas = ((await db
    .selectFrom('regional_payout')
    .selectAll()
    .where('status', '=', 'enviando')
    .execute()) ?? []) as unknown as FilaPago[]
  const limite = ahora.getTime() - (deps.timeoutReclamoMs ?? RECLAMO_TIMEOUT_MS)
  const verificar = deps.verificarTx ?? verificarTxDefault
  for (const fila of filas) {
    const actualizado = fila.updated_at ? new Date(fila.updated_at).getTime() : 0
    if (Number.isFinite(actualizado) && actualizado > limite) continue
    if (fila.tx_hash) {
      const estado = await verificar(fila.tx_hash)
      if (estado === 'exitosa') {
        await actualizarPago(
          db,
          fila.id,
          { status: 'pagado', error: null, paid_at: ahora },
          ahora,
        )
        continue
      }
      if (estado === 'pendiente') continue
    }
    await actualizarPago(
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
}

async function pagarEnCreditos(
  db: Kysely<any>,
  fila: FilaPago,
  motivo: string,
  creditRule: string,
  ahora: Date,
): Promise<PagoRegional> {
  const credits = Number(fila.credits ?? 0)
  let creditosPagados = 0
  if (credits > 0) {
    const resultado = await acreditar(db, {
      wallet: fila.wallet,
      creditos: credits,
      motivo: 'recompensa',
      referencia: `${fila.kind}:${fila.reference}`,
      regla: creditRule,
    })
    creditosPagados = credits
    void resultado
  }
  await actualizarPago(
    db,
    fila.id,
    { status: 'creditos', credits, error: motivo, paid_at: ahora },
    ahora,
  )
  return filaAPago({ ...fila, status: 'creditos', credits: creditosPagados, error: motivo }, false)
}

async function ejecutarPagoRegional(
  db: Kysely<any>,
  opciones: OpcionesPagoRegional,
  deps: FondosRegionalesDeps = {},
): Promise<PagoRegional> {
  const wallet = opciones.wallet.trim().toLowerCase()
  const ahora = deps.ahora?.() ?? new Date()
  const regionId = deps.regionId ?? opciones.regionId

  await recuperarPagosAtascados(db, deps, ahora)

  let insertado: { id: number } | undefined
  let fila: FilaPago | undefined
  try {
    insertado = await db
      .insertInto('regional_payout')
      .values({
        kind: opciones.kind,
        reference: opciones.reference,
        region_id: regionId,
        wallet,
        pre_alert_id: opciones.preAlertId,
        score: opciones.score,
        amount_micro: opciones.amountMicro.toString(),
        credits: opciones.credits,
        rule: opciones.rule,
        status: 'pendiente',
        created_at: ahora,
        updated_at: ahora,
      } as any)
      .onConflict((oc: any) => oc.columns(['kind', 'reference']).doNothing())
      .returning('id')
      .executeTakeFirst()
    fila = (await db
      .selectFrom('regional_payout')
      .selectAll()
      .where('kind', '=', opciones.kind)
      .where('reference', '=', opciones.reference)
      .executeTakeFirst()) as unknown as FilaPago | undefined
  } catch (error) {
    console.error('[fondosRegionales] no se pudo registrar el pago:', error)
    if (!cuentaFondoRegional()) {
      try {
        await acreditar(db, {
          wallet,
          creditos: opciones.credits,
          motivo: 'recompensa',
          referencia: `${opciones.kind}:${opciones.reference}`,
          regla: opciones.creditRule,
        })
      } catch {
        // La tabla del libro mayor tampoco está disponible en este entorno.
      }
      return {
        estado: 'creditos',
        kind: opciones.kind,
        region_id: regionId,
        amount_usdt: 0,
        credits: opciones.credits,
        tx_hash: null,
        error: 'sin_tabla_pagos_regionales',
        duplicado: false,
      }
    }
  }
  if (!fila) {
    if (!cuentaFondoRegional()) {
      try {
        await acreditar(db, {
          wallet,
          creditos: opciones.credits,
          motivo: 'recompensa',
          referencia: `${opciones.kind}:${opciones.reference}`,
          regla: opciones.creditRule,
        })
      } catch {
        // Sin libro mayor disponible se informa el equivalente calculado.
      }
      return {
        estado: 'creditos',
        kind: opciones.kind,
        region_id: regionId,
        amount_usdt: 0,
        credits: opciones.credits,
        tx_hash: null,
        error: 'pago_no_registrado',
        duplicado: false,
      }
    }
    return {
      estado: 'pendiente',
      kind: opciones.kind,
      region_id: regionId,
      amount_usdt: usdtDeMicro(opciones.amountMicro),
      credits: 0,
      tx_hash: null,
      error: 'pago_no_registrado',
      duplicado: false,
    }
  }

  fila = {
    ...fila,
    kind: fila.kind ?? opciones.kind,
    reference: fila.reference ?? opciones.reference,
    region_id: fila.region_id ?? regionId,
    wallet: fila.wallet ?? wallet,
    pre_alert_id: fila.pre_alert_id ?? opciones.preAlertId,
    score: fila.score ?? opciones.score,
    amount_micro: fila.amount_micro ?? opciones.amountMicro.toString(),
    credits: fila.credits ?? opciones.credits,
    rule: fila.rule ?? opciones.rule,
    status: fila.status ?? 'pendiente',
    tx_hash: fila.tx_hash ?? null,
    error: fila.error ?? null,
  }
  const yaRegistrado = !insertado
  if (fila.status !== 'pendiente') {
    return filaAPago(fila, yaRegistrado)
  }

  const monto = BigInt(fila.amount_micro ?? 0)
  if (monto <= 0n) {
    await actualizarPago(db, fila.id, { status: 'tope', error: 'monto_cero', paid_at: ahora }, ahora)
    return filaAPago({ ...fila, status: 'tope', error: 'monto_cero' }, yaRegistrado)
  }

  const cuenta = cuentaFondoRegional()
  if (!cuenta) {
    return pagarEnCreditos(db, fila, 'sin_llave_fondo_regional', opciones.creditRule, ahora)
  }

  const verificar = deps.verificarWallet
    ? { verificado: await deps.verificarWallet(wallet) }
    : await identidadEnLearnTg(wallet).catch(() => ({ verificado: false }))
  if (!verificar.verificado) {
    return pagarEnCreditos(db, fila, 'no_verificado_learn_tg', opciones.creditRule, ahora)
  }

  let saldo: bigint
  try {
    saldo = await (deps.saldoRegional ?? saldoRegionalDefault)(regionId)
  } catch (error) {
    console.error('[fondosRegionales] no se pudo consultar el saldo regional:', error)
    return pagarEnCreditos(db, fila, 'saldo_regional_no_disponible', opciones.creditRule, ahora)
  }
  if (saldo < monto) {
    return pagarEnCreditos(db, fila, 'fondo_regional_insuficiente', opciones.creditRule, ahora)
  }

  const reclamada = await db
    .updateTable('regional_payout')
    .set({ status: 'enviando', updated_at: ahora } as any)
    .where('id', '=', fila.id)
    .where('status', '=', 'pendiente')
    .returning('id')
    .executeTakeFirst()
  if (!reclamada) {
    const actual = (await db
      .selectFrom('regional_payout')
      .selectAll()
      .where('id', '=', fila.id)
      .executeTakeFirst()) as unknown as FilaPago | undefined
    return actual ? filaAPago(actual, true) : filaAPago(fila, true)
  }

  try {
    const retirar = deps.retirarRegional ?? retirarRegionalDefault
    const txHash = await retirar({
      privateKey: cuenta.privateKey,
      regionId,
      hacia: wallet,
      montoMicro: monto,
      onHash: async (hash) => {
        await actualizarPago(db, fila.id, { tx_hash: hash }, ahora)
      },
    })
    await actualizarPago(
      db,
      fila.id,
      { status: 'pagado', tx_hash: txHash, error: null, paid_at: ahora },
      ahora,
    )
    return filaAPago(
      { ...fila, status: 'pagado', tx_hash: txHash, error: null },
      yaRegistrado,
    )
  } catch (error) {
    const mensaje = mensajeError(error)
    await actualizarPago(
      db,
      fila.id,
      { status: 'pendiente', error: mensaje },
      ahora,
    )
    return filaAPago({ ...fila, status: 'pendiente', error: mensaje }, yaRegistrado)
  }
}

/** Recompensa al ciudadano por una alerta verificada con puntaje 2–5. */
export async function pagarRecompensaCiudadana(
  db: Kysely<any>,
  input: {
    preAlertId: number
    score: number
    wallet: string
    regionId?: number | null
  },
  deps: FondosRegionalesDeps = {},
): Promise<PagoRegional> {
  const regionId = deps.regionId ?? input.regionId ?? 1
  const credits = recompensaCreditos(input.score)
  if (credits <= 0) {
    return {
      estado: 'tope',
      kind: 'citizen_reward',
      region_id: regionId,
      amount_usdt: 0,
      credits: 0,
      tx_hash: null,
      error: 'score_sin_recompensa',
      duplicado: true,
    }
  }
  const montoMicro = microUsdtDe(input.score)
  return ejecutarPagoRegional(
    db,
    {
      kind: 'citizen_reward',
      reference: `recompensa:prealerta:${input.preAlertId}`,
      regionId,
      wallet: input.wallet,
      preAlertId: input.preAlertId,
      score: input.score,
      amountMicro: montoMicro,
      credits,
      rule: `recompensa:usdt:score:${input.score}`,
      creditRule: `recompensa:creditos:score:${input.score}`,
    },
    deps,
  )
}

/** Suma en USDT de las compensaciones del documentador en el mes calendario UTC. */
async function compensacionesDelMes(
  db: Kysely<any>,
  wallet: string,
  ahora: Date,
): Promise<number> {
  const inicio = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1))
  const fin = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() + 1, 1))
  const filas = ((await db
    .selectFrom('regional_payout')
    .select(['amount_micro', 'status', 'created_at'])
    .where('kind', '=', 'documenter_compensation')
    .where('wallet', '=', wallet.trim().toLowerCase())
    .execute()) ?? []) as unknown as { amount_micro: string | number | bigint; status: string; created_at?: string | Date | null }[]
  return filas.reduce((total, fila) => {
    if (!['pagado', 'creditos', 'enviando'].includes(fila.status)) return total
    const creado = fila.created_at ? new Date(fila.created_at) : null
    if (creado && (creado < inicio || creado >= fin)) return total
    return total + usdtDeMicro(fila.amount_micro)
  }, 0)
}

/**
 * Compensación de un documentador por caso: `7 − score` USDT si parte de una
 * alerta y 6 USDT si parte de una prealerta, con tope mensual de estipendio
 * (`DOCUMENTER_STIPEND_USDT`, 300 por omisión) y respaldo en créditos.
 */
export async function pagarCompensacionDocumenter(
  db: Kysely<any>,
  input: {
    preAlertId: number
    documenterWallet: string
    score: number
    origen: 'alerta' | 'prealerta'
    regionId?: number | null
  },
  deps: FondosRegionalesDeps = {},
): Promise<PagoRegional> {
  const regionId = deps.regionId ?? input.regionId ?? 1
  const wallet = input.documenterWallet.trim().toLowerCase()
  const ahora = deps.ahora?.() ?? new Date()
  const nominal =
    input.origen === 'prealerta'
      ? COMPENSACION_PREALERTA_USDT
      : Math.max(0, 7 - input.score)
  const referencia = `compensacion:prealerta:${input.preAlertId}:${wallet}`
  const rule =
    input.origen === 'prealerta'
      ? 'compensacion:prealerta:6'
      : `compensacion:alerta:${nominal}`

  if (nominal <= 0) {
    return {
      estado: 'tope',
      kind: 'documenter_compensation',
      region_id: regionId,
      amount_usdt: 0,
      credits: 0,
      tx_hash: null,
      error: 'score_sin_compensacion',
      duplicado: true,
    }
  }

  const yaPagado = await compensacionesDelMes(db, wallet, ahora)
  const restante = Math.max(0, estipendioDocumenterUsdt() - yaPagado)
  const montoUsdt = Math.min(nominal, restante)

  if (montoUsdt <= 0) {
    return ejecutarPagoRegional(
      db,
      {
        kind: 'documenter_compensation',
        reference: referencia,
        regionId,
        wallet,
        preAlertId: input.preAlertId,
        score: input.score,
        amountMicro: 0n,
        credits: 0,
        rule: 'compensacion:tope',
        creditRule: 'compensacion:tope',
      },
      { ...deps, ahora: () => ahora },
    )
  }

  const credits = Math.round(montoUsdt * CREDITOS_EQUIVALENTES_POR_USDT)
  return ejecutarPagoRegional(
    db,
    {
      kind: 'documenter_compensation',
      reference: referencia,
      regionId,
      wallet,
      preAlertId: input.preAlertId,
      score: input.score,
      amountMicro: microUsdtDe(montoUsdt),
      credits,
      rule,
      creditRule: `compensacion:creditos:${montoUsdt}`,
    },
    { ...deps, ahora: () => ahora },
  )
}

/** Reintenta pagos regionales `pendiente` (operador/cron). */
export async function procesarPagosRegionalesPendientes(
  db: Kysely<any>,
  deps: FondosRegionalesDeps = {},
): Promise<{ pagados: number; creditos: number; pendientes: number }> {
  const ahora = deps.ahora?.() ?? new Date()
  await recuperarPagosAtascados(db, deps, ahora)
  const filas = ((await db
    .selectFrom('regional_payout')
    .selectAll()
    .where('status', '=', 'pendiente')
    .orderBy('id', 'asc')
    .limit(100)
    .execute()) ?? []) as unknown as FilaPago[]

  let pagados = 0
  let creditos = 0
  let pendientes = 0
  for (const fila of filas) {
    const pago = await ejecutarPagoRegional(
      db,
      {
        kind: fila.kind as TipoPagoRegional,
        reference: fila.reference,
        regionId: Number(fila.region_id),
        wallet: fila.wallet,
        preAlertId: fila.pre_alert_id,
        score: fila.score,
        amountMicro: BigInt(fila.amount_micro ?? 0),
        credits: Number(fila.credits ?? 0),
        rule: fila.rule,
        creditRule: fila.kind === 'citizen_reward' ? `recompensa:creditos:score:${fila.score}` : 'compensacion:creditos',
      },
      { ...deps, ahora: () => ahora },
    )
    if (pago.estado === 'pagado') pagados += 1
    else if (pago.estado === 'creditos') creditos += 1
    else pendientes += 1
  }
  return { pagados, creditos, pendientes }
}

export interface PagoRegionalPublico {
  id: number
  kind: string
  region_id: number
  amount_usdt: number
  credits: number
  score: number | null
  status: string
  tx_hash: string | null
  created_at: Date | string | null
}

/** Lectura pública y mínima de los pagos regionales (sin datos personales). */
export async function pagosRegionalesPublicos(
  db: Kysely<any>,
  limite = 100,
): Promise<PagoRegionalPublico[]> {
  const tope = Math.min(Math.max(Math.floor(limite) || 100, 1), 500)
  const filas = (await db
    .selectFrom('regional_payout')
    .select([
      'id',
      'kind',
      'region_id',
      'amount_micro',
      'credits',
      'score',
      'status',
      'tx_hash',
      'created_at',
    ])
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(tope)
    .execute()) as unknown as {
    id: number
    kind: string
    region_id: number
    amount_micro: string | number | bigint
    credits: number | null
    score: number | null
    status: string
    tx_hash: string | null
    created_at: Date | string | null
  }[]
  return filas.map((fila) => ({
    id: Number(fila.id),
    kind: fila.kind,
    region_id: Number(fila.region_id),
    amount_usdt: fila.status === 'pagado' || fila.status === 'pendiente' ? usdtDeMicro(fila.amount_micro) : 0,
    credits: Number(fila.credits ?? 0),
    score: fila.score ?? null,
    status: fila.status,
    tx_hash: fila.tx_hash,
    created_at: fila.created_at,
  }))
}



export const PORCENTAJE_FONDOS_REGIONALES = 30

interface FilaShare {
  id: number
  source_tx_hash: string
  region_id: number
  amount_micro: string | number | bigint
  status: string
  tx_hash: string | null
  error: string | null
  updated_at?: string | Date | null
}

async function procesarSharePendiente(
  db: Kysely<any>,
  fila: FilaShare,
  deps: FondosRegionalesDeps,
  ahora: Date,
): Promise<boolean> {
  if (fila.status === 'enviada') return true
  const monto = BigInt(fila.amount_micro ?? 0)
  if (monto <= 0n) return true
  const fuente = cuentaTesoreria()
  if (!fuente) {
    await db
      .updateTable('regional_share_transfer')
      .set({ status: 'pendiente', error: 'sin_llave_tesoreria', updated_at: ahora } as any)
      .where('id', '=', fila.id)
      .execute()
    return false
  }
  const reclamada = await db
    .updateTable('regional_share_transfer')
    .set({ status: 'enviando', updated_at: ahora } as any)
    .where('id', '=', fila.id)
    .where('status', '=', 'pendiente')
    .returning('id')
    .executeTakeFirst()
  if (!reclamada) return false
  try {
    const transferir = deps.transferirRegion ?? transferirRegionDefault
    const hash = await transferir({
      privateKey: fuente.privateKey,
      regionId: Number(fila.region_id),
      montoMicro: monto,
      onHash: async (h) => {
        await db
          .updateTable('regional_share_transfer')
          .set({ tx_hash: h, updated_at: ahora } as any)
          .where('id', '=', fila.id)
          .execute()
      },
    })
    await db
      .updateTable('regional_share_transfer')
      .set({ status: 'enviada', tx_hash: hash, error: null, updated_at: ahora } as any)
      .where('id', '=', fila.id)
      .execute()
    return true
  } catch (error) {
    await db
      .updateTable('regional_share_transfer')
      .set({ status: 'pendiente', error: mensajeError(error), updated_at: ahora } as any)
      .where('id', '=', fila.id)
      .execute()
    return false
  }
}

/**
 * Registra y transfiere la participación del 30 % de una compra de créditos a cada
 * región activa en `SIVeL3RegionalDonationV2` (R-#78, VISION.md §5). Idempotente
 * por `(source_tx_hash, region_id)`; sin llave o con fallo queda `pendiente`.
 */
export async function registrarParticipacionRegionalCompra(
  db: Kysely<any>,
  input: { txHash: string; montoUSDT: number },
  deps: FondosRegionalesDeps = {},
): Promise<{ enviadas: number; pendientes: number }> {
  const txHash = input.txHash.trim().toLowerCase()
  const ahora = deps.ahora?.() ?? new Date()
  const totalMicro = microUsdtDe(input.montoUSDT)
  const shareMicro = (totalMicro * BigInt(PORCENTAJE_FONDOS_REGIONALES)) / 100n
  if (shareMicro <= 0n) return { enviadas: 0, pendientes: 0 }

  let regiones: { id: number | string }[] = []
  try {
    regiones = ((await db.selectFrom('region').select('id').orderBy('id').execute()) ?? []) as any[]
  } catch (error) {
    console.error('[fondosRegionales] no se pudieron leer las regiones:', error)
    return { enviadas: 0, pendientes: 0 }
  }
  const ids = regiones.map((r) => Number(r.id)).filter((id) => Number.isInteger(id) && id > 0)
  if (ids.length === 0) return { enviadas: 0, pendientes: 0 }

  const cuota = shareMicro / BigInt(ids.length)
  const resto = Number(shareMicro % BigInt(ids.length))
  for (let i = 0; i < ids.length; i += 1) {
    const monto = cuota + (i < resto ? 1n : 0n)
    if (monto <= 0n) continue
    await db
      .insertInto('regional_share_transfer')
      .values({
        source_tx_hash: txHash,
        region_id: ids[i],
        amount_micro: monto.toString(),
        status: 'pendiente',
        created_at: ahora,
        updated_at: ahora,
      } as any)
      .onConflict((oc: any) => oc.columns(['source_tx_hash', 'region_id']).doNothing())
      .execute()
  }

  const filas = ((await db
    .selectFrom('regional_share_transfer')
    .selectAll()
    .where('source_tx_hash', '=', txHash)
    .execute()) ?? []) as unknown as FilaShare[]
  let enviadas = 0
  for (const fila of filas) {
    if (await procesarSharePendiente(db, fila, deps, ahora)) enviadas += 1
  }
  return { enviadas, pendientes: filas.length - enviadas }
}

/** Reintenta participaciones regionales `pendiente` (operador/cron). */
export async function procesarParticipacionesRegionalesPendientes(
  db: Kysely<any>,
  deps: FondosRegionalesDeps = {},
): Promise<{ enviadas: number; pendientes: number }> {
  const ahora = deps.ahora?.() ?? new Date()
  const filas = ((await db
    .selectFrom('regional_share_transfer')
    .selectAll()
    .where('status', '=', 'pendiente')
    .orderBy('id', 'asc')
    .limit(100)
    .execute()) ?? []) as unknown as FilaShare[]
  let enviadas = 0
  for (const fila of filas) {
    if (await procesarSharePendiente(db, fila, deps, ahora)) enviadas += 1
  }
  return { enviadas, pendientes: filas.length - enviadas }
}
