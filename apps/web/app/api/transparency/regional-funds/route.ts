import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { pagosRegionalesPublicos } from '@/lib/fondosRegionales'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

/**
 * `GET /api/transparency/regional-funds` — lectura pública de los pagos hechos
 * con los fondos regionales (R-#78): monto, créditos equivalentes, puntaje,
 * estado y hash de transferencia, sin datos personales.
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'transparency-regional-funds', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const limitParam = Number(new URL(req.url).searchParams.get('limit') || 100)
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 100
  try {
    const pagos = await pagosRegionalesPublicos(newKyselyPostgresql(), limit)
    return NextResponse.json({ limit, pagos }, { headers: { 'Cache-Control': 'public, max-age=60' } })
  } catch (error) {
    console.error('GET /api/transparency/regional-funds error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
