import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { CREDITO_CASO } from '@/lib/creditos'
import { cobrarOperacion } from '@/lib/cobros'
import { cargarCasoEstructurado } from '@/lib/casoEstructurado'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { idempotencyKeyDe, walletDeRequest } from '@/lib/walletRequest'

/**
 * `GET /api/cases/:id/structured` — caso estructurado (10 créditos, VISION.md §5).
 * Incluye víctimas, víctimas colectivas, actos con presunto responsable, contexto y
 * observaciones. Requiere billetera; gastar créditos libres no exige lista blanca y no
 * es gratuito para víctimas (su acceso gratuito es el detalle de los casos donde figure su person_id, R-#74).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const limitado = checkRateLimit(req, { scope: 'case-structured', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const { id } = await params
  const casoId = Number(id)
  if (!Number.isInteger(casoId) || casoId <= 0) {
    return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
  }
  const wallet = walletDeRequest(req)
  if (!wallet) {
    return NextResponse.json(
      {
        error: 'Necesitas una billetera para ver el caso estructurado',
        code: 'billetera_requerida',
        creditos: CREDITO_CASO,
      },
      { status: 402 },
    )
  }

  try {
    const db = newKyselyPostgresql()
    const caso = await cargarCasoEstructurado(db, casoId)
    if (!caso) {
      return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
    }

    const cobro = await cobrarOperacion(db, {
      wallet,
      creditos: CREDITO_CASO,
      motivo: 'caso',
      referencia: `caso:${casoId}:${idempotencyKeyDe(req) || randomUUID()}`,
      regla: 'caso:base',
    })
    if (!cobro.ok) {
      return NextResponse.json(
        {
          error: 'No te quedan créditos para ver el caso estructurado',
          code: 'creditos_insuficientes',
          creditos: CREDITO_CASO,
          saldo: cobro.saldo,
          comprar_creditos: '/api/credits/purchase',
        },
        { status: 402 },
      )
    }
    return NextResponse.json(
      { caso, costo_creditos: CREDITO_CASO, regla: 'caso:base', saldo: cobro.saldo },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/cases/[id]/structured error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
