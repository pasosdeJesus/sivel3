import type { Kysely } from 'kysely'

// Notificaciones internas mínimas (R-#40/R-#72): por ahora las apelaciones de
// propuestas `sin_caso` crean una notificación para el operador. No guardan
// datos personales de víctimas.

export interface NotificacionInput {
  kind: string
  recipient?: string
  wallet?: string | null
  title: string
  body?: string | null
  payload?: Record<string, unknown>
  reference?: string | null
}

export async function crearNotificacion(
  db: Kysely<any>,
  input: NotificacionInput,
): Promise<{ id: number; kind: string } | undefined> {
  const fila = await db
    .insertInto('notifications')
    .values({
      kind: input.kind,
      recipient: input.recipient ?? 'operator',
      wallet: input.wallet?.toLowerCase() ?? null,
      title: input.title,
      body: input.body ?? null,
      payload: JSON.stringify(input.payload ?? {}) as any,
      reference: input.reference ?? null,
    })
    .returning(['id', 'kind'])
    .executeTakeFirst()
  return fila
}

export async function listarNotificaciones(
  db: Kysely<any>,
  opciones: { recipient?: string; limit?: number; unreadOnly?: boolean } = {},
): Promise<any[]> {
  const recipient = opciones.recipient ?? 'operator'
  const limit = Math.min(Math.max(opciones.limit ?? 50, 1), 200)
  let query = db
    .selectFrom('notifications')
    .select([
      'id',
      'kind',
      'recipient',
      'wallet',
      'title',
      'body',
      'payload',
      'reference',
      'read_at',
      'created_at',
    ])
    .where('recipient', '=', recipient)
  if (opciones.unreadOnly) query = query.where('read_at', 'is', null)
  return query.orderBy('created_at', 'desc').limit(limit).execute()
}
