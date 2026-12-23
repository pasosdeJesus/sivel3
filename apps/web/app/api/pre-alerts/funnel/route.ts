import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { hayOperadoresConfigurados, isOperatorWallet } from '@/lib/operator'
import { construirEmbudoPrealertas } from '@/lib/prealertasFunnel'
import { leerSesion } from '@/lib/sesion'

/**
 * `GET /api/pre-alerts/funnel` — embudo de prealertas para el administrador
 * (operador). Sólo acepta la sesión de sitio (`sivel3_sesion`, SIWE) de una
 * billetera en `OPERATOR_WALLETS`; no usa `x-credits-secret` ni cabeceras
 * firmadas especiales.
 */
export async function GET(req: NextRequest) {
  const sesion = leerSesion(req)
  if (sesion) {
    if (!isOperatorWallet(sesion.wallet)) {
      return NextResponse.json(
        { error: 'La billetera no está autorizada como operador', code: 'no_operador' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      )
    }
  } else if (!hayOperadoresConfigurados()) {
    return NextResponse.json(
      { error: 'El panel de administración no está configurado', code: 'operador_no_configurado' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  } else {
    return NextResponse.json(
      { error: 'No autorizado', code: 'sin_permiso' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    const db = newKyselyPostgresql()
    const filas = await db
      .selectFrom('pre_alert')
      .select(['status', sql<number>`count(*)`.as('total')])
      .groupBy('status')
      .execute()

    return NextResponse.json(construirEmbudoPrealertas(filas as any), {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('GET /api/pre-alerts/funnel error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
