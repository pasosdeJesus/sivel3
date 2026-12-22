import { NextRequest, NextResponse } from 'next/server'
import {
  countUnreadNotifications,
  listNotifications,
  walletRecipient,
} from '@pasosdejesus/m/notifications'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { sincronizarNotificacionesCredito } from '@/lib/notificacionesCredito'
import { leerSesion } from '@/lib/sesion'

/**
 * `GET /api/notifications/me` — notificaciones de la billetera de la sesión
 * (`sivel3_sesion`): cuota mensual, bono de bienvenida y futuros avisos. También
 * repara avisos faltantes desde el libro mayor de créditos.
 */
export async function GET(req: NextRequest) {
  const sesion = leerSesion(req)
  if (!sesion) {
    return NextResponse.json(
      { error: 'Inicia sesión para ver tus notificaciones', code: 'sin_sesion' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const url = new URL(req.url)
  const limitParam = Number(url.searchParams.get('limit') || 50)
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : 50
  const offsetParam = Number(url.searchParams.get('offset') || 0)
  const offset = Number.isFinite(offsetParam) && offsetParam > 0 ? Math.floor(offsetParam) : 0
  const unreadOnly = url.searchParams.get('unread') === '1'

  try {
    const db = newKyselyPostgresql()
    await sincronizarNotificacionesCredito(db, sesion.wallet)
    const recipient = walletRecipient(sesion.wallet)
    const [notifications, unread] = await Promise.all([
      listNotifications(db, { recipient, limit, offset, unreadOnly }),
      countUnreadNotifications(db, recipient),
    ])
    return NextResponse.json(
      { notifications, unread },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/notifications/me error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
