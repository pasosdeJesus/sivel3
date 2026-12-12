import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cobrarOperacion, respuestaSinCreditos } from '@/lib/cobros'
import { aJson, aXrlat, casoEstructurado } from '@/lib/exportacion'
import { GAS } from '@/lib/precios'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

const BILLETERA = /^0x[0-9a-f]{40}$/
const FORMATOS = ['json', 'xrlat'] as const
type Formato = (typeof FORMATOS)[number]

/**
 * `GET /api/cases/:id/exportar?formato=json|xrlat&wallet=0x…` — exportación (50 créditos).
 *
 * Devuelve el caso estructurado serializado: JSON con las claves de
 * `doc/relato.schema.json` (equivalente al DTD `relatos-099.dtd`) o el XML de ese DTD
 * (XRLAT). Los casos son CC BY, así que el archivo se puede copiar; el archivo de prensa
 * del CINEP es otra cosa. Se cobra una vez por caso y formato (`exportacion:<id>:<formato>`).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const limitado = checkRateLimit(req, { scope: 'caso-exportar', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const { id } = await params
  const casoId = Number(id)
  if (!Number.isInteger(casoId) || casoId <= 0) {
    return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
  }

  const url = new URL(req.url)
  const formato = (url.searchParams.get('formato') || 'json').toLowerCase() as Formato
  if (!FORMATOS.includes(formato)) {
    return NextResponse.json(
      { error: 'formato debe ser json o xrlat', code: 'formato_invalido' },
      { status: 400 },
    )
  }

  const wallet = (url.searchParams.get('wallet') || '').toLowerCase()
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
    creditos: GAS.exportacion,
    motivo: 'exportacion',
    referencia: `exportacion:${casoId}:${formato}`,
    regla: `exportacion:${formato}`,
  })
  if (!cobro.ok) {
    return NextResponse.json(
      respuestaSinCreditos('creditos_insuficientes', GAS.exportacion, cobro.saldo),
      { status: 402 },
    )
  }

  const nombre = `caso-${casoId}.${formato === 'json' ? 'json' : 'xml'}`
  const cuerpo = formato === 'json' ? aJson(caso) : aXrlat(caso)
  return new NextResponse(cuerpo, {
    status: 200,
    headers: {
      'Content-Type': formato === 'json' ? 'application/json; charset=utf-8' : 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Cache-Control': 'no-store',
      'X-Credito-Saldo': String(cobro.saldo),
      'X-Credito-Regla': cobro.regla,
    },
  })
}
