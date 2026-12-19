import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { periodoIngresosValido, resumenTopeMensual } from '@/lib/topeIngresos'

/**
 * `GET /api/transparency/income-cap?period=YYYY-MM` — lectura pública del tope
 * mensual de ingresos y del reparto del excedente (R-#75), sin datos personales.
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'transparency-income-cap', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const url = new URL(req.url)
  const periodo = (url.searchParams.get('period') || new Date().toISOString().slice(0, 7)).trim()
  if (!periodoIngresosValido(periodo)) {
    return NextResponse.json({ error: 'Periodo inválido', code: 'periodo_invalido' }, { status: 400 })
  }
  try {
    const resumen = await resumenTopeMensual(newKyselyPostgresql(), periodo)
    if (!resumen) {
      return NextResponse.json({ error: 'Periodo no calculado', code: 'no_calculado' }, { status: 404 })
    }
    return NextResponse.json(resumen, { headers: { 'Cache-Control': 'public, max-age=60' } })
  } catch (error) {
    console.error('GET /api/transparency/income-cap error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
