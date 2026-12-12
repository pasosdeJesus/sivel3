import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { saldoDe } from '@/lib/creditos'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

const BILLETERA = /^0x[0-9a-f]{40}$/

/**
 * `GET /api/credits/history?wallet=0x…&limit=20` — últimos asientos del libro mayor de la
 * billetera, con la regla y la versión de la tabla de precios (`gas_version`) que se aplicó
 * a cada cobro (VISION.md §5, R-#72).
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'credits-history', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const url = new URL(req.url)
  const wallet = (url.searchParams.get('wallet') || '').toLowerCase()
  if (!BILLETERA.test(wallet)) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }
  const pedido = Number(url.searchParams.get('limit') || 20)
  const limit = Math.min(100, Math.max(1, Number.isFinite(pedido) ? Math.floor(pedido) : 20))

  try {
    const db = newKyselyPostgresql()
    const asientos = await db
      .selectFrom('credit_ledger')
      .select(['id', 'delta', 'reason', 'reference', 'gas_version', 'rule', 'created_at'])
      .where('wallet', '=', wallet)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .execute()

    return NextResponse.json(
      {
        wallet,
        credits: await saldoDe(db, wallet),
        asientos: asientos.map((a: any) => ({
          id: Number(a.id),
          delta: Number(a.delta),
          motivo: a.reason,
          referencia: a.reference,
          gas_version: a.gas_version ?? null,
          regla: a.rule ?? null,
          fecha: a.created_at ?? null,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/credits/history error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
