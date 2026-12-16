import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { CREDITO_EXPORTACION, cuotaMensual, gastar } from '@/lib/creditos'
import { cargarCasoEstructurado, serializarCasoJson, serializarCasoXrlat } from '@/lib/casoEstructurado'
import { GAS_VERSION } from '@/lib/precios'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { idempotencyKeyDe, walletDeRequest } from '@/lib/walletRequest'

/**
 * `GET /api/cases/:id/export?format=json|xrlat` — exporta el caso estructurado
 * (50 créditos, R-#17 y R-#72). Requiere billetera; gastar créditos libres no exige
 * lista blanca y no es gratuito para víctimas (R-#74).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const limitado = checkRateLimit(req, { scope: 'case-export', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const { id } = await params
  const casoId = Number(id)
  if (!Number.isInteger(casoId) || casoId <= 0) {
    return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
  }

  const url = new URL(req.url)
  const formato = (url.searchParams.get('format') || url.searchParams.get('formato') || 'json').toLowerCase()
  if (formato !== 'json' && formato !== 'xrlat') {
    return NextResponse.json(
      { error: 'format debe ser json o xrlat', code: 'formato_invalido' },
      { status: 400 },
    )
  }

  const wallet = walletDeRequest(req)
  if (!wallet) {
    return NextResponse.json(
      {
        error: 'Necesitas una billetera para exportar el caso',
        code: 'billetera_requerida',
        creditos: CREDITO_EXPORTACION,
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

    await cuotaMensual(db, wallet)
    const consumo = await gastar(db, {
      wallet,
      creditos: CREDITO_EXPORTACION,
      motivo: 'exportacion',
      referencia: `export:${casoId}:${formato}:${idempotencyKeyDe(req) || randomUUID()}`,
      regla: `exportacion:${formato}`,
      gasVersion: GAS_VERSION,
    })
    if (!consumo.ok) {
      return NextResponse.json(
        {
          error: 'No te quedan créditos para exportar esta operación',
          code: 'creditos_insuficientes',
          creditos: CREDITO_EXPORTACION,
          saldo: consumo.saldo,
          comprar_creditos: '/api/credits/purchase',
        },
        { status: 402 },
      )
    }

    const contenido = formato === 'json' ? serializarCasoJson(caso) : serializarCasoXrlat(caso)
    return new NextResponse(contenido, {
      status: 200,
      headers: {
        'Content-Type': formato === 'json' ? 'application/json; charset=utf-8' : 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="caso-${casoId}.${formato === 'json' ? 'json' : 'xml'}"`,
        'Cache-Control': 'no-store',
        'X-Credito-Costo': String(CREDITO_EXPORTACION),
        'X-Credito-Saldo': String(consumo.saldo),
      },
    })
  } catch (error) {
    console.error('GET /api/cases/[id]/export error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
