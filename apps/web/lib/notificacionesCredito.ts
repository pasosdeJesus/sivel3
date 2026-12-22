import type { Kysely } from 'kysely'
import { createNotification, walletRecipient } from '@pasosdejesus/m/notifications'

// Notificaciones de créditos para la billetera (R-#90, R-#17/R-#79): cuota
// mensual gratuita y bono único de bienvenida para billeteras verificadas.
// La creación es idempotente por la misma referencia del libro mayor y nunca
// debe perder el crédito si falla: el llamador atrapa el error y
// `sincronizarNotificacionesCredito()` repara avisos faltantes desde el libro.

export const TIPO_NOTIFICACION_CUOTA = 'creditos_cuota'
export const TIPO_NOTIFICACION_BIENVENIDA = 'bono_bienvenida'

export const TITULO_CUOTA_MENSUAL = 'Completados 100 créditos de un mes de uso gratuito'
export const TITULO_BONO_BIENVENIDA = 'Bono de 400 créditos para billeteras verificadas'

function referenciaCuota(periodo: string, wallet: string): string {
  return `cuota:${periodo}:${wallet.toLowerCase()}`
}

function referenciaBienvenida(wallet: string): string {
  return `bienvenida:${wallet.toLowerCase()}`
}

async function avisarCuota(
  db: Kysely<any>,
  wallet: string,
  periodo: string,
  acreditado: number,
  refKey: string,
): Promise<boolean> {
  if (acreditado <= 0) return false
  try {
    const { created } = await createNotification(db, {
      recipient: walletRecipient(wallet),
      type: TIPO_NOTIFICACION_CUOTA,
      title: TITULO_CUOTA_MENSUAL,
      body: `Se acreditaron ${acreditado} créditos de tu cuota mensual gratuita (${periodo}).`,
      payload: { creditos: acreditado, periodo, regla: 'cuota:mensual' },
      refKey,
    })
    return created
  } catch (error) {
    console.error('[notificacionesCredito] no se pudo avisar la cuota mensual:', error)
    return false
  }
}

async function avisarBienvenida(
  db: Kysely<any>,
  wallet: string,
  refKey: string,
): Promise<boolean> {
  try {
    const { created } = await createNotification(db, {
      recipient: walletRecipient(wallet),
      type: TIPO_NOTIFICACION_BIENVENIDA,
      title: TITULO_BONO_BIENVENIDA,
      body: 'Tu billetera verificada en learn.tg recibió el bono único de bienvenida.',
      payload: { creditos: 400, regla: 'bienvenida:400' },
      refKey,
    })
    return created
  } catch (error) {
    console.error('[notificacionesCredito] no se pudo avisar el bono de bienvenida:', error)
    return false
  }
}

export async function notificarCuotaMensual(
  db: Kysely<any>,
  wallet: string,
  input: { periodo: string; acreditado: number },
): Promise<boolean> {
  if (input.acreditado <= 0) return false
  return avisarCuota(
    db,
    wallet,
    input.periodo,
    input.acreditado,
    referenciaCuota(input.periodo, wallet),
  )
}

export async function notificarBonoBienvenida(
  db: Kysely<any>,
  wallet: string,
): Promise<boolean> {
  return avisarBienvenida(db, wallet, referenciaBienvenida(wallet))
}

interface FilaCredito {
  delta: number | string
  reason: string
  reference: string | null
}

/**
 * Repara avisos faltantes de cuota/bono mirando el libro mayor. Es idempotente
 * por la referencia del asiento y se puede llamar al listar las notificaciones
 * de la billetera, por si una escritura de notificación falló tras acreditar.
 */
export async function sincronizarNotificacionesCredito(
  db: Kysely<any>,
  wallet: string,
): Promise<number> {
  const w = wallet.toLowerCase()
  let filas: FilaCredito[]
  try {
    filas = (await db
      .selectFrom('credit_ledger')
      .select(['delta', 'reason', 'reference'])
      .where('wallet', '=', w)
      .where('reason', 'in', ['cuota', 'bienvenida'])
      .where('delta', '>', 0)
      .orderBy('created_at', 'desc')
      .limit(50)
      .execute()) as unknown as FilaCredito[]
  } catch (error) {
    console.error('[notificacionesCredito] no se pudo leer el libro mayor:', error)
    return 0
  }

  let creadas = 0
  for (const fila of filas) {
    if (!fila.reference) continue
    const delta = Number(fila.delta)
    if (fila.reason === 'cuota') {
      const periodo = fila.reference.split(':')[1] || ''
      if (await avisarCuota(db, w, periodo, delta, fila.reference)) creadas += 1
    } else if (fila.reason === 'bienvenida') {
      if (await avisarBienvenida(db, w, fila.reference)) creadas += 1
    }
  }
  return creadas
}
