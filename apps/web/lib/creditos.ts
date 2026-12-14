import { sql, type Kysely } from 'kysely'

import { CUOTA_MENSUAL, GAS_VERSION } from '@/lib/precios'

// Créditos de uso (R-#17, R-#72): el libro mayor es la fuente de verdad.
//
// - 100 créditos por USDT al comprar; el precio en USDT depende de la banda de
//   ingreso de quien compra (ver `lib/precios.ts`).
// - Ficha de caso fuera de la cuota: 4 créditos. Comprar una prealerta: 100.
// - 100 créditos gratis por billetera y mes, no acumulables (`cuotaMensual`).
// - Estipendio del documentador: 4.000 créditos/mes (`DOCUMENTER_WALLETS`).
// - `reference` es única: reintentar una compra, un cobro o el cron no duplica el
//   asiento, y cada asiento guarda la regla y la versión de la tabla (`gas_version`).
export const CREDITOS_POR_USDT = 100
export const CREDITO_DETALLE = 4
export const CREDITOS_ESTIPENDIO = 4000

export type MotivoCredito =
  | 'compra'
  | 'estipendio'
  | 'detalle'
  | 'ajuste'
  | 'cuota'
  | 'prealerta'
  | 'recompensa'
  | 'exportacion'
  | 'consulta'
  | 'filtro'
  | 'api'

export interface Asiento {
  wallet: string
  creditos: number
  motivo: MotivoCredito
  referencia: string
  /** Regla de la tabla de precios que justifica el monto (`prealerta:base`). */
  regla?: string
  /** Versión de la tabla de precios usada al cobrar o acreditar. */
  gasVersion?: number
}

function columnasAsiento(opciones: Asiento, signo: 1 | -1) {
  return {
    wallet: opciones.wallet.toLowerCase(),
    delta: signo * opciones.creditos,
    reason: opciones.motivo,
    reference: opciones.referencia,
    gas_version: opciones.gasVersion ?? GAS_VERSION,
    rule: opciones.regla ?? null,
  }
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
    .onConflict((oc) => oc.column('reference').doNothing())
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
 * Gasta créditos sin dejar saldo negativo: el `UPDATE` condicionado es la garantía,
 * así no hay carrera entre dos peticiones. Es idempotente por `referencia`: un
 * reintento del mismo cobro no vuelve a debitar.
 */
export async function gastar(db: Kysely<any>, opciones: Asiento): Promise<Consumo> {
  const wallet = opciones.wallet.toLowerCase()
  if (!Number.isInteger(opciones.creditos) || opciones.creditos <= 0) {
    return { ok: false, motivo: 'sin_saldo', saldo: await saldoDe(db, wallet) }
  }

  const yaRegistrado = await db
    .selectFrom('credit_ledger')
    .select('id')
    .where('reference', '=', opciones.referencia)
    .executeTakeFirst()
  if (yaRegistrado) {
    return { ok: true, motivo: 'duplicada', saldo: await saldoDe(db, wallet) }
  }

  // Un solo UPDATE condicionado: el saldo no queda negativo ni se puede colar una
  // segunda petición simultánea por encima del saldo disponible.
  const descontado = await db
    .updateTable('credit_balance')
    .set((eb: any) => ({
      credits: eb('credits', '-', opciones.creditos),
      updated_at: sql`now()`,
    }))
    .where('wallet', '=', wallet)
    .where('credits', '>=', opciones.creditos)
    .returning('credits')
    .executeTakeFirst()

  if (!descontado) {
    return { ok: false, motivo: 'sin_saldo', saldo: await saldoDe(db, wallet) }
  }

  await db
    .insertInto('credit_ledger')
    .values(columnasAsiento(opciones, -1))
    .onConflict((oc) => oc.column('reference').doNothing())
    .execute()

  return { ok: true, motivo: 'ok', saldo: Number(descontado.credits) }
}

/** `YYYY-MM` del periodo de la cuota gratuita. */
export function periodoCuota(fecha = new Date()): string {
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`
}

export interface CuotaMensual extends Acreditacion {
  periodo: string
  monto: number
}

/**
 * Acredita los 100 créditos gratis del mes (VISION.md §5). No se acumulan: el
 * periodo va en la `referencia`, así el mes siguiente acredita otra vez pero el
 * mismo mes no acredita dos veces. Se aplica al consultar el saldo o al gastar, para
 * no depender de un cron del servidor.
 */
export async function cuotaMensual(
  db: Kysely<any>,
  wallet: string,
  fecha = new Date(),
): Promise<CuotaMensual> {
  const periodo = periodoCuota(fecha)
  const acreditacion = await acreditar(db, {
    wallet,
    creditos: CUOTA_MENSUAL,
    motivo: 'cuota',
    referencia: `cuota:${periodo}:${wallet.toLowerCase()}`,
    regla: 'cuota:mensual',
  })
  return { ...acreditacion, periodo, monto: CUOTA_MENSUAL }
}
