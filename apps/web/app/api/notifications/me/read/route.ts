import { NextRequest, NextResponse } from 'next/server'
import {
  markAllNotificationsRead,
  markNotificationsRead,
  walletRecipient,
} from '@pasosdejesus/m/notifications'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { leerSesion } from '@/lib/sesion'

/**
 * `POST /api/notifications/me/read` — marca como leídas las notificaciones de la
 * billetera de la sesión. Acepta `{ id }` o `{ ids: number[] }` para marcar
 * algunas; sin cuerpo marca todas.
 */
export async function POST(req: NextRequest) {
  const sesion = leerSesion(req)
  if (!sesion) {
    return NextResponse.json(
      { error: 'Inicia sesión para actualizar tus notificaciones', code: 'sin_sesion' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  let ids: number[] | undefined
  try {
    const cuerpo = (await req.json()) as { id?: unknown; ids?: unknown }
    if (Array.isArray(cuerpo?.ids)) {
      ids = cuerpo.ids.filter((id): id is number => Number.isInteger(id))
    } else if (Number.isInteger(cuerpo?.id)) {
      ids = [cuerpo.id as number]
    }
  } catch {
    // Sin cuerpo JSON: marca todas.
  }

  try {
    const db = newKyselyPostgresql()
    const recipient = walletRecipient(sesion.wallet)
    const actualizadas =
      ids && ids.length > 0
        ? await markNotificationsRead(db, { recipient, ids })
        : await markAllNotificationsRead(db, recipient)
    return NextResponse.json(
      { success: true, actualizadas },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/notifications/me/read error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
