import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { periodoIngresosValido, procesarTopeMensual } from '@/lib/topeIngresos'

/**
 * `POST /api/credits/cap/process` — calcula y ejecuta (idempotentemente) el tope
 * mensual de ingresos y el reparto del excedente (R-#75). Cuerpo opcional
 * `{ period: 'YYYY-MM' }`; por omisión el mes UTC actual. Requiere
 * `x-credits-secret: $SIVEL3_CREDITS_SECRET`.
 */
export async function POST(req: NextRequest) {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  if (!secreto) {
    return NextResponse.json(
      { error: 'El tope no está configurado', code: 'tope_no_configurado' },
      { status: 503 },
    )
  }
  if (req.headers.get('x-credits-secret') !== secreto) {
    return NextResponse.json({ error: 'No autorizado', code: 'sin_permiso' }, { status: 401 })
  }

  let periodo = new Date().toISOString().slice(0, 7)
  try {
    const cuerpo = await req.json().catch(() => ({}))
    if (cuerpo && typeof cuerpo.period === 'string' && cuerpo.period.trim()) {
      periodo = cuerpo.period.trim()
    }
  } catch {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }
  if (!periodoIngresosValido(periodo)) {
    return NextResponse.json({ error: 'Periodo inválido', code: 'periodo_invalido' }, { status: 400 })
  }

  try {
    const resumen = await procesarTopeMensual(newKyselyPostgresql(), periodo)
    return NextResponse.json(resumen, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('POST /api/credits/cap/process error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
