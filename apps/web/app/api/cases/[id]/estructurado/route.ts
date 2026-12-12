import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cobrarOperacion, respuestaSinCreditos } from '@/lib/cobros'
import { casoEstructurado } from '@/lib/exportacion'
import { GAS } from '@/lib/precios'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

const BILLETERA = /^0x[0-9a-f]{40}$/

/**
 * `GET /api/cases/:id/estructurado?wallet=0x…` — caso estructurado (10 créditos).
 *
 * Es el producto "caso estructurado" de `VISION.md` §5: el caso con víctimas, actos con su
 * categoría, presuntos responsables, contextos y fuentes. Los **nombres de las víctimas no
 * salen** (PRINCIPLES.md §2). Se cobra una sola vez por caso (`caso:<id>`).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const limitado = checkRateLimit(req, { scope: 'caso-estructurado', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const { id } = await params
  const casoId = Number(id)
  if (!Number.isInteger(casoId) || casoId <= 0) {
    return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
  }

  const wallet = (new URL(req.url).searchParams.get('wallet') || '').toLowerCase()
  if (!BILLETERA.test(wallet)) {
    return NextResponse.json(
      { error: 'wallet required', code: 'datos_invalidos' },
      { status: 400 },
    )
  }

  const db = newKyselyPostgresql()
  const caso = await casoEstructurado(db, casoId)
  if (!caso) {
    return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
  }

  const cobro = await cobrarOperacion(db, {
    wallet,
    creditos: GAS.caso,
    motivo: 'detalle',
    referencia: `caso:${casoId}`,
    regla: 'caso:estructurado',
  })
  if (!cobro.ok) {
    return NextResponse.json(respuestaSinCreditos('creditos_insuficientes', GAS.caso, cobro.saldo), {
      status: 402,
    })
  }

  return NextResponse.json(
    { caso, cuota: { creditos: GAS.caso, saldo: cobro.saldo, regla: cobro.regla } },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
