import { sql, type Kysely } from 'kysely'

import { GAS } from '@/lib/precios'

export const HORAS_PRIORIDAD = 24
export const PRECIO_MERCADO_REGLA = 'prealerta:mercado:60'
export const PRECIO_AUTOR_REGLA = 'prealerta:autor:20'

export function fechaFinPrioridad(desde = new Date()): Date {
  return new Date(desde.getTime() + HORAS_PRIORIDAD * 60 * 60 * 1000)
}

export interface PrealertaPrioridad {
  status: string
  created_at?: Date | string | null
  priority_until?: Date | string | null
}

/** ¿Sigue vigente la ventana exclusiva del autor? */
export function prioridadVigente(pre: PrealertaPrioridad, ahora = new Date()): boolean {
  const fin = pre.priority_until
    ? new Date(pre.priority_until)
    : new Date(new Date(pre.created_at ?? ahora).getTime() + HORAS_PRIORIDAD * 60 * 60 * 1000)
  return fin.getTime() > ahora.getTime()
}

/** Pasa al mercado los borradores cuya ventana de 24 h ya venció. */
export async function liberarDraftsVencidos(db: Kysely<any>): Promise<void> {
  await db
    .updateTable('pre_alert')
    .set({
      status: 'pending',
      price_credits: GAS.prealerta_mercado,
      price_rule: PRECIO_MERCADO_REGLA,
      priority_until: null,
      updated_at: new Date() as any,
    })
    .where('status', '=', 'draft')
    .where(
      sql<boolean>`COALESCE(priority_until, created_at + interval '24 hours') <= now()`,
    )
    .execute()
}

/** Libera inmediatamente al mercado una prealerta del autor. */
export async function liberarPrealerta(
  db: Kysely<any>,
  preAlertId: number,
): Promise<boolean> {
  const fila = await db
    .updateTable('pre_alert')
    .set({
      status: 'pending',
      price_credits: GAS.prealerta_mercado,
      price_rule: PRECIO_MERCADO_REGLA,
      priority_until: null,
      updated_at: new Date() as any,
    })
    .where('id', '=', preAlertId)
    .where('status', '=', 'draft')
    .returning('id')
    .executeTakeFirst()
  return Boolean(fila)
}
