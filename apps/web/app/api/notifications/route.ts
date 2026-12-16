import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { listarNotificaciones } from '@/lib/notifications'

/**
 * `GET /api/notifications` — lista las notificaciones internas para el operador
 * (por ahora apelaciones de propuestas `sin_caso`). Requiere
 * `x-credits-secret: $SIVEL3_CREDITS_SECRET`.
 */
export async function GET(req: NextRequest) {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  if (!secreto) {
    return NextResponse.json(
      { error: 'Las notificaciones no están configuradas', code: 'notificaciones_no_configurado' },
      { status: 503 },
    )
  }
  if (req.headers.get('x-credits-secret') !== secreto) {
    return NextResponse.json({ error: 'No autorizado', code: 'sin_permiso' }, { status: 401 })
  }

  const url = new URL(req.url)
  const limitParam = Number(url.searchParams.get('limit') || 50)
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : 50
  const unreadOnly = url.searchParams.get('unread') === '1'

  try {
    const notifications = await listarNotificaciones(newKyselyPostgresql(), {
      recipient: 'operator',
      limit,
      unreadOnly,
    })
    return NextResponse.json(
      { notifications },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/notifications error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
