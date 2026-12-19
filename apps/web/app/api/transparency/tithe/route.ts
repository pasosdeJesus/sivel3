import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { diezmosPublicos } from '@/lib/fondos'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

/**
 * `GET /api/transparency/tithe` — lector público del diezmo (R-#19): obligaciones
 * y transferencias de `tithe_transfer` con monto, destino, estado y hashes. No
 * expone datos personales ni detalles internos de configuración.
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'transparency-tithe', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const limitParam = Number(new URL(req.url).searchParams.get('limit') || 100)
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 100

  try {
    const transferencias = await diezmosPublicos(newKyselyPostgresql(), limit)
    return NextResponse.json(
      {
        porcentajes: { church: 10, restoration: 10 },
        limit,
        transferencias,
      },
      { headers: { 'Cache-Control': 'public, max-age=60' } },
    )
  } catch (error) {
    console.error('GET /api/transparency/tithe error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
