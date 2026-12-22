import { NextRequest, NextResponse } from 'next/server'
import {
  countUnreadNotifications,
  listNotifications,
  operatorRecipient,
} from '@pasosdejesus/m/notifications'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { hayOperadoresConfigurados, isOperatorWallet } from '@/lib/operator'
import { leerSesion } from '@/lib/sesion'

/**
 * `GET /api/notifications` — lista las notificaciones internas para el operador
 * (por ahora apelaciones de propuestas `sin_caso`).
 *
 * Autoriza con `x-credits-secret: $SIVEL3_CREDITS_SECRET` o con la sesión de sitio
 * (`sivel3_sesion`, SIWE) de una billetera de `OPERATOR_WALLETS`. No requiere
 * cabeceras de firma especiales.
 */
export async function GET(req: NextRequest) {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  const autorizadoPorSecreto =
    Boolean(secreto) && req.headers.get('x-credits-secret') === secreto

  if (!autorizadoPorSecreto) {
    const sesion = leerSesion(req)
    if (sesion) {
      if (!isOperatorWallet(sesion.wallet)) {
        return NextResponse.json(
          { error: 'La billetera no está autorizada como operador', code: 'no_operador' },
          { status: 403, headers: { 'Cache-Control': 'no-store' } },
        )
      }
    } else if (!secreto && !hayOperadoresConfigurados()) {
      return NextResponse.json(
        { error: 'Las notificaciones no están configuradas', code: 'notificaciones_no_configurado' },
        { status: 503 },
      )
    } else {
      return NextResponse.json({ error: 'No autorizado', code: 'sin_permiso' }, { status: 401 })
    }
  }

  const url = new URL(req.url)
  const limitParam = Number(url.searchParams.get('limit') || 50)
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : 50
  const unreadOnly = url.searchParams.get('unread') === '1'

  try {
    const db = newKyselyPostgresql()
    const recipient = operatorRecipient()
    const [notifications, unread] = await Promise.all([
      listNotifications(db, { recipient, limit, unreadOnly }),
      countUnreadNotifications(db, recipient),
    ])
    return NextResponse.json(
      { notifications, unread },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/notifications error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
