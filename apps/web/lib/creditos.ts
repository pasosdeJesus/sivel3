import { createHash, randomBytes } from 'node:crypto'
import { sql, type Kysely } from 'kysely'

import {
  notificarBonoBienvenida,
  notificarCuotaMensual,
} from '@/lib/notificacionesCredito'
import { CUOTA_MENSUAL, GAS, GAS_VERSION } from '@/lib/precios'

// Créditos de uso (R-#17, R-#72): el libro mayor es la fuente de verdad.
//
// - Los créditos por USDT dependen de la banda de ingreso de quien compra (ver
//   `lib/precios.ts` y `creditosPorUsdt`).
// - Ficha de caso fuera de la cuota: 10 créditos. Comprar una prealerta: 50 en el
//   mercado o 0 para el autor dentro de sus primeras 24 h (convertir: 20 o 10).
// - 100 créditos gratis por billetera, recargados hasta 100 al reconectar tras un mes
//   desde la última recarga (no acumulables, `cuotaMensual`).
// - Estipendio del documentador: 4.000 créditos/mes (`DOCUMENTER_WALLETS`).
// - `reference` es única por billetera: reintentar una compra, un cobro o el cron no
//   duplica el asiento, y cada asiento guarda la regla y la versión de la tabla
//   (`gas_version`). Las compras guardan también el monto recibido (`usdt_micro`).
export const CREDITOS_POR_USDT = 100
export const CREDITO_DETALLE = GAS.detalle
export const CREDITO_CASO = GAS.caso
export const CREDITO_EXPORTACION = GAS.exportacion
export const CREDITO_DIA_CONSULTA = GAS.dia_consulta
export const CREDITOS_API_PACK = GAS.api_por_mil_llamadas
export const LLAMADAS_API_PACK = 1000
export const CREDITO_PROPUESTA_ANALISIS = GAS.propuesta_analisis
export const CREDITOS_ESTIPENDIO = 4000
export const BONO_BIENVENIDA = 400

export type MotivoCredito =
  | 'compra'
  | 'estipendio'
  | 'detalle'
  | 'caso'
  | 'ajuste'
  | 'cuota'
  | 'prealerta'
  | 'recompensa'
  | 'exportacion'
  | 'consulta'
  | 'filtro'
  | 'dia_consulta'
  | 'api'
  | 'propuesta_analisis'
  | 'revision_humana'
  | 'devolucion'
  | 'bienvenida'

export interface Asiento {
  wallet: string
  creditos: number
  motivo: MotivoCredito
  referencia: string
  /** Regla de la tabla de precios que justifica el monto (`prealerta:mercado:50`). */
  regla?: string
  /** Versión de la tabla de precios usada al cobrar o acreditar. */
  gasVersion?: number
  /** Monto en USDT recibido en una compra (R-#75); se guarda en `credit_ledger.usdt_micro`. */
  montoUSDT?: number
}

function columnasAsiento(opciones: Asiento, signo: 1 | -1) {
  const columnas: Record<string, unknown> = {
    wallet: opciones.wallet.toLowerCase(),
    delta: signo * opciones.creditos,
    reason: opciones.motivo,
    reference: opciones.referencia,
    gas_version: opciones.gasVersion ?? GAS_VERSION,
    rule: opciones.regla ?? null,
  }
  if (opciones.montoUSDT !== undefined) {
    columnas.usdt_micro = Math.round(opciones.montoUSDT * 1_000_000).toString()
  }
  return columnas
}

/** Bono único de 400 créditos para billeteras verificadas en learn.tg (R-#79). */
export async function reclamarBonoBienvenida(
  db: Kysely<any>,
  wallet: string,
): Promise<Acreditacion> {
  const w = wallet.toLowerCase()
  const resultado = await acreditar(db, {
    wallet: w,
    creditos: BONO_BIENVENIDA,
    motivo: 'bienvenida',
    referencia: `bienvenida:${w}`,
    regla: 'bienvenida:400',
  })
  if (resultado.ok && !resultado.duplicada) {
    await notificarBonoBienvenida(db, w)
  }
  return resultado
}

export async function saldoDe(db: Kysely<any>, wallet: string): Promise<number> {
  const fila = await db
    .selectFrom('credit_balance')
    .select('credits')
    .where('wallet', '=', wallet.toLowerCase())
    .executeTakeFirst()
  return Number(fila?.credits ?? 0)
}

export interface Acreditacion {
  ok: boolean
  duplicada: boolean
  saldo: number
}

/**
 * Acredita créditos una sola vez por `referencia`. Devuelve `duplicada` cuando la
 * referencia ya existía (reintento del mismo `tx_hash`, del cron o de una recompensa).
 */
export async function acreditar(db: Kysely<any>, opciones: Asiento): Promise<Acreditacion> {
  const wallet = opciones.wallet.toLowerCase()
  if (!Number.isInteger(opciones.creditos) || opciones.creditos <= 0) {
    return { ok: false, duplicada: false, saldo: await saldoDe(db, wallet) }
  }

  const insertado = await db
    .insertInto('credit_ledger')
    .values(columnasAsiento(opciones, 1))
    .onConflict((oc) => oc.columns(['wallet', 'reference']).doNothing())
    .returning('id')
    .executeTakeFirst()

  if (!insertado) {
    return { ok: true, duplicada: true, saldo: await saldoDe(db, wallet) }
  }

  await db
    .insertInto('credit_balance')
    .values({ wallet, credits: opciones.creditos, updated_at: sql`now()` as any })
    .onConflict((oc) =>
      oc.column('wallet').doUpdateSet({
        credits: sql`credit_balance.credits + ${opciones.creditos}` as any,
        updated_at: sql`now()` as any,
      }),
    )
    .execute()

  return { ok: true, duplicada: false, saldo: await saldoDe(db, wallet) }
}

export interface Consumo {
  ok: boolean
  motivo: 'sin_saldo' | 'ok' | 'duplicada'
  saldo: number
}

/**
 * Gasta créditos sin dejar saldo negativo. La fila de `credit_balance` se bloquea
 * (`FOR UPDATE`) dentro de una transacción: las peticiones concurrentes de la misma
 * billetera se serializan, así dos reintentos con la misma `referencia` o dos gastos
 * simultáneos no pueden debitar dos veces ni dejar saldo negativo.
 */
export async function gastarEnTransaccion(
  trx: Kysely<any>,
  opciones: Asiento,
): Promise<Consumo> {
  const wallet = opciones.wallet.toLowerCase()
  if (!Number.isInteger(opciones.creditos) || opciones.creditos <= 0) {
    return { ok: false, motivo: 'sin_saldo', saldo: await saldoDe(trx, wallet) }
  }

  const fila = await trx
    .selectFrom('credit_balance')
    .select('credits')
    .where('wallet', '=', wallet)
    .forUpdate()
    .executeTakeFirst()
  const saldoActual = Number(fila?.credits ?? 0)

  const yaRegistrado = await trx
    .selectFrom('credit_ledger')
    .select('id')
    .where('wallet', '=', wallet)
    .where('reference', '=', opciones.referencia)
    .executeTakeFirst()
  if (yaRegistrado) {
    return { ok: true, motivo: 'duplicada', saldo: saldoActual }
  }

  if (!fila || saldoActual < opciones.creditos) {
    return { ok: false, motivo: 'sin_saldo', saldo: saldoActual }
  }

  // El saldo ya está bloqueado y verificado dentro de la transacción.
  const descontado = await trx
    .updateTable('credit_balance')
    .set({
      credits: saldoActual - opciones.creditos,
      updated_at: sql`now()` as any,
    })
    .where('wallet', '=', wallet)
    .returning('credits')
    .executeTakeFirst()

  if (!descontado) {
    return { ok: false, motivo: 'sin_saldo', saldo: saldoActual }
  }

  await trx
    .insertInto('credit_ledger')
    .values(columnasAsiento(opciones, -1))
    .onConflict((oc) => oc.columns(['wallet', 'reference']).doNothing())
    .execute()

  return { ok: true, motivo: 'ok', saldo: Number(descontado.credits) }
}

export async function gastar(db: Kysely<any>, opciones: Asiento): Promise<Consumo> {
  return db.transaction().execute((trx) => gastarEnTransaccion(trx, opciones))
}

/** `YYYY-MM` del periodo de la cuota gratuita. */
export function periodoCuota(fecha = new Date()): string {
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`
}

/** Suma un mes calendario conservando la hora y recortando el día al fin de mes. */
export function sumarUnMes(fecha: Date): Date {
  const dia = fecha.getUTCDate()
  const destino = new Date(
    Date.UTC(
      fecha.getUTCFullYear(),
      fecha.getUTCMonth() + 1,
      1,
      fecha.getUTCHours(),
      fecha.getUTCMinutes(),
      fecha.getUTCSeconds(),
      fecha.getUTCMilliseconds(),
    ),
  )
  const ultimoDia = new Date(
    Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0),
  ).getUTCDate()
  destino.setUTCDate(Math.min(dia, ultimoDia))
  return destino
}

/** La recarga mensual aplica si nunca se recargó o si ya pasó un mes desde la última. */
export function tocaRecargarCuota(
  ultimaRecarga: Date | string | null | undefined,
  ahora = new Date(),
): boolean {
  if (!ultimaRecarga) return true
  const ultima = new Date(ultimaRecarga)
  if (Number.isNaN(ultima.getTime())) return true
  return ahora.getTime() >= sumarUnMes(ultima).getTime()
}

export interface CuotaMensual extends Acreditacion {
  periodo: string
  monto: number
  /** Créditos realmente añadidos por esta recarga (0 si el saldo ya llegaba a 100). */
  acreditado: number
}

/**
 * Recarga la cuota gratuita (VISION.md §5): completa el saldo hasta 100 créditos,
 * sin acumular remanentes, cuando la billetera vuelve a conectar (o se consulta su
 * saldo o gasta) y ya pasó un mes desde la última recarga (`cuota:*`). Si el saldo
 * ya es 100 o mayor (por ejemplo por compras), no agrega créditos pero registra la
 * recarga del periodo para no volver a evaluarla ese mes. Se aplica de forma
 * perezosa, sin depender de un cron del servidor.
 */
export async function cuotaMensualEnTransaccion(
  trx: Kysely<any>,
  wallet: string,
  fecha = new Date(),
): Promise<CuotaMensual> {
  const w = wallet.toLowerCase()
  // Garantiza una fila que bloquear: serializa las recargas/gastos concurrentes.
  await trx
    .insertInto('credit_balance')
    .values({ wallet: w, credits: 0, updated_at: sql`now()` as any })
    .onConflict((oc) => oc.column('wallet').doNothing())
    .execute()
  const fila = await trx
    .selectFrom('credit_balance')
    .select('credits')
    .where('wallet', '=', w)
    .forUpdate()
    .executeTakeFirst()
  const saldoActual = Number(fila?.credits ?? 0)

  const ultima = await trx
    .selectFrom('credit_ledger')
    .select('created_at')
    .where('wallet', '=', w)
    .where('reason', '=', 'cuota')
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .executeTakeFirst()

  if (ultima?.created_at && !tocaRecargarCuota(ultima.created_at, fecha)) {
    return {
      ok: true,
      duplicada: true,
      saldo: saldoActual,
      periodo: periodoCuota(new Date(ultima.created_at)),
      monto: CUOTA_MENSUAL,
      acreditado: 0,
    }
  }

  const periodo = periodoCuota(fecha)
  const referencia = `cuota:${periodo}:${w}`
  const acreditado = Math.max(0, CUOTA_MENSUAL - saldoActual)
  const insertado = await trx
    .insertInto('credit_ledger')
    .values(
      columnasAsiento(
        {
          wallet: w,
          creditos: acreditado,
          motivo: 'cuota',
          referencia,
          regla: 'cuota:mensual',
        },
        1,
      ),
    )
    .onConflict((oc) => oc.columns(['wallet', 'reference']).doNothing())
    .returning('id')
    .executeTakeFirst()

  if (!insertado) {
    return {
      ok: true,
      duplicada: true,
      saldo: saldoActual,
      periodo,
      monto: CUOTA_MENSUAL,
      acreditado: 0,
    }
  }

  if (acreditado > 0) {
    await trx
      .updateTable('credit_balance')
      .set({ credits: saldoActual + acreditado, updated_at: sql`now()` as any })
      .where('wallet', '=', w)
      .execute()
  }

  return {
    ok: true,
    duplicada: false,
    saldo: saldoActual + acreditado,
    periodo,
    monto: CUOTA_MENSUAL,
    acreditado,
  }
}

export async function cuotaMensual(
  db: Kysely<any>,
  wallet: string,
  fecha = new Date(),
): Promise<CuotaMensual> {
  const resultado = await db
    .transaction()
    .execute((trx) => cuotaMensualEnTransaccion(trx, wallet, fecha))
  if (!resultado.duplicada && resultado.acreditado > 0) {
    await notificarCuotaMensual(db, wallet, {
      periodo: resultado.periodo,
      acreditado: resultado.acreditado,
    })
  }
  return resultado
}

export interface AsientoHistorial {
  id: number
  delta: number
  reason: string
  reference: string
  gas_version: number | null
  rule: string | null
  created_at: Date | string | null
}

/*** Últimos movimientos del libro mayor de una billetera (R-#17). */
export async function historialDe(
  db: Kysely<any>,
  wallet: string,
  limite = 50,
): Promise<AsientoHistorial[]> {
  const tope = Math.min(Math.max(Math.floor(limite) || 50, 1), 200)
  const filas = await db
    .selectFrom('credit_ledger')
    .select(['id', 'delta', 'reason', 'reference', 'gas_version', 'rule', 'created_at'])
    .where('wallet', '=', wallet.toLowerCase())
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(tope)
    .execute()
  return filas as AsientoHistorial[]
}

/*** Fecha de expiración del día de consulta de una billetera, o null. */
export async function expiraPaseDia(
  db: Kysely<any>,
  wallet: string,
): Promise<Date | null> {
  const fila = await db
    .selectFrom('credit_day_pass')
    .select('expires_at')
    .where('wallet', '=', wallet.toLowerCase())
    .executeTakeFirst()
  return fila?.expires_at ? new Date(fila.expires_at) : null
}

/*** ¿La billetera tiene un día de consulta activo (24 h sin contar por caso)? */
export async function tienePaseDia(
  db: Kysely<any>,
  wallet: string,
  ahora = new Date(),
): Promise<boolean> {
  const fila = await db
    .selectFrom('credit_day_pass')
    .select('expires_at')
    .where('wallet', '=', wallet.toLowerCase())
    .executeTakeFirst()
  if (!fila?.expires_at) return false
  return new Date(fila.expires_at).getTime() > ahora.getTime()
}

/*** Otorga o renueva un día de consulta por 24 horas desde ahora. */
export async function otorgarPaseDia(
  db: Kysely<any>,
  wallet: string,
  ahora = new Date(),
): Promise<{ wallet: string; expires_at: Date }> {
  const direccion = wallet.toLowerCase()
  const expira = new Date(ahora.getTime() + 24 * 60 * 60 * 1000)
  const fila = await db
    .insertInto('credit_day_pass')
    .values({
      wallet: direccion,
      expires_at: expira,
      created_at: ahora,
      updated_at: ahora,
    })
    .onConflict((oc) =>
      oc.column('wallet').doUpdateSet({
        expires_at: expira,
        updated_at: ahora,
      }),
    )
    .returning('expires_at')
    .executeTakeFirst()
  return { wallet: direccion, expires_at: fila?.expires_at ? new Date(fila.expires_at) : expira }
}

function hashApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex')
}

/*** Crea una clave de API con llamadas prepagadas para una billetera (R-#72). */
export async function crearApiKey(
  db: Kysely<any>,
  wallet: string,
  llamadas = LLAMADAS_API_PACK,
): Promise<{ api_key: string; wallet: string; calls_remaining: number }> {
  const direccion = wallet.toLowerCase()
  const apiKey = `sivel3_${randomBytes(24).toString('hex')}`
  const hash = hashApiKey(apiKey)
  await db
    .insertInto('credit_api_key')
    .values({
      key_hash: hash,
      wallet: direccion,
      calls_remaining: llamadas,
    })
    .execute()
  return { api_key: apiKey, wallet: direccion, calls_remaining: llamadas }
}

/*** Suma de llamadas de API prepagadas activas de una billetera. */
export async function llamadasApiDe(
  db: Kysely<any>,
  wallet: string,
): Promise<number> {
  const filas = await db
    .selectFrom('credit_api_key')
    .select('calls_remaining')
    .where('wallet', '=', wallet.toLowerCase())
    .where('revoked_at', 'is', null)
    .execute()
  return filas.reduce((total: number, fila: any) => total + Number(fila.calls_remaining || 0), 0)
}

export async function consumirLlamadaApi(
  db: Kysely<any>,
  apiKey: string,
): Promise<{ ok: boolean; remaining: number }> {
  const hash = hashApiKey(apiKey)
  const fila = await db
    .selectFrom('credit_api_key')
    .select(['id', 'calls_remaining'])
    .where('key_hash', '=', hash)
    .where('revoked_at', 'is', null)
    .executeTakeFirst()
  if (!fila) return { ok: false, remaining: 0 }

  const descontada = await db
    .updateTable('credit_api_key')
    .set((eb: any) => ({ calls_remaining: eb('calls_remaining', '-', 1) }))
    .where('id', '=', fila.id)
    .where('calls_remaining', '>=', 1)
    .returning('calls_remaining')
    .executeTakeFirst()
  if (!descontada) return { ok: false, remaining: 0 }
  return { ok: true, remaining: Number(descontada.calls_remaining) }
}

export async function revocarApiKey(
  db: Kysely<any>,
  apiKey: string,
): Promise<boolean> {
  const resultado = await db
    .updateTable('credit_api_key')
    .set({ revoked_at: new Date() as any })
    .where('key_hash', '=', hashApiKey(apiKey))
    .where('revoked_at', 'is', null)
    .returning('id')
    .executeTakeFirst()
  return Boolean(resultado)
}
