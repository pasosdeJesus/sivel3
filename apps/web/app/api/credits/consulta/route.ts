import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cobrarOperacion, respuestaSinCreditos } from '@/lib/cobros'
import { activarConsulta, consultaDe, HORAS_CONSULTA } from '@/lib/consulta'
import { GAS } from '@/lib/precios'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

const BILLETERA = /^0x[0-9a-f]{40}$/

function billeteraDe(req: NextRequest): string {
  return (new URL(req.url).searchParams.get('wallet') || '').toLowerCase()
}

/**
 * `GET /api/credits/consulta?wallet=0x…` — estado del pase de consulta del día.
 * No cobra: sólo informa si está activo y cuándo caduca.
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'consulta-estado', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const wallet = billeteraDe(req)
  if (!BILLETERA.test(wallet)) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }

  try {
    const estado = await consultaDe(newKyselyPostgresql(), wallet)
    return NextResponse.json(
      {
        wallet,
        activa: estado.activa,
        expires_at: estado.expires_at?.toISOString() ?? null,
        costo_creditos: GAS.dia_consulta,
        horas: HORAS_CONSULTA,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/credits/consulta error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * `POST /api/credits/consulta` — compra el día de consulta (300 créditos): 24 h en las que
 * el detalle de casos no consume cuota ni créditos (VISION.md §5). Caduca solo.
 */
export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'consulta-compra', limit: 10, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  let cuerpo: { wallet?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }

  const wallet = typeof cuerpo.wallet === 'string' ? cuerpo.wallet.toLowerCase() : ''
  if (!BILLETERA.test(wallet)) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }

  const db = newKyselyPostgresql()
  const dia = new Date().toISOString().slice(0, 10)
  const cobro = await cobrarOperacion(db, {
    wallet,
    creditos: GAS.dia_consulta,
    motivo: 'consulta',
    referencia: `consulta:${dia}:${wallet}`,
    regla: 'consulta:dia',
  })
  if (!cobro.ok) {
    return NextResponse.json(
      respuestaSinCreditos('creditos_insuficientes', GAS.dia_consulta, cobro.saldo),
      { status: 402 },
    )
  }

  const expira = await activarConsulta(db, wallet)
  return NextResponse.json(
    {
      wallet,
      activa: true,
      expires_at: expira.toISOString(),
      horas: HORAS_CONSULTA,
      coste_creditos: GAS.dia_consulta,
      saldo: cobro.saldo,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
