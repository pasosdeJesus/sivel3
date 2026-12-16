import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { consumirLlamadaApi } from '@/lib/creditos'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

const MAX_FILAS = 1000

function apiKeyDe(req: NextRequest): string {
  const auth = req.headers.get('authorization') || ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (req.headers.get('x-api-key') || '').trim()
}

/**
 * `GET /api/v1/cases?limit=&offset=` — listado paginado para acceso automatizado
 * (R-#17, R-#72). Requiere una clave comprada en `/api/credits/api-pack`; cada
 * llamada descuenta una llamada del paquete. Máximo 1.000 filas por petición.
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'api-v1-cases', limit: 300, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const apiKey = apiKeyDe(req)
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Falta la clave de API (Authorization: Bearer o x-api-key)', code: 'api_key_requerida' },
      { status: 401 },
    )
  }

  const url = new URL(req.url)
  const limitParam = Number(url.searchParams.get('limit') || 100)
  const offsetParam = Number(url.searchParams.get('offset') || 0)
  if (!Number.isInteger(limitParam) || limitParam < 1 || limitParam > MAX_FILAS) {
    return NextResponse.json(
      { error: 'limit debe ser un entero entre 1 y 1000', code: 'limite_invalido' },
      { status: 400 },
    )
  }
  if (!Number.isInteger(offsetParam) || offsetParam < 0) {
    return NextResponse.json({ error: 'offset inválido', code: 'offset_invalido' }, { status: 400 })
  }

  try {
    const db = newKyselyPostgresql()
    const consumo = await consumirLlamadaApi(db, apiKey)
    if (!consumo.ok) {
      return NextResponse.json(
        { error: 'Clave de API inválida o sin llamadas disponibles', code: 'sin_llamadas_api' },
        { status: 402 },
      )
    }

    const filas = await db
      .selectFrom('sivel2_gen_caso as c')
      .leftJoin('msip_ubicacion as u', 'u.id', 'c.ubicacion_id')
      .leftJoin('msip_departamento as d', 'd.id', 'u.departamento_id')
      .leftJoin('msip_municipio as m', 'm.id', 'u.municipio_id')
      .select([
        'c.id as id',
        'c.titulo as titulo',
        'c.fecha as fecha',
        'd.nombre as departamento',
        'm.nombre as municipio',
      ])
      .orderBy('c.id', 'asc')
      .limit(limitParam)
      .offset(offsetParam)
      .execute()

    return NextResponse.json(
      {
        formato: 'sivel3-cases',
        version: 1,
        licencia: 'CC BY',
        limit: limitParam,
        offset: offsetParam,
        next_offset: filas.length === limitParam ? offsetParam + limitParam : null,
        calls_remaining: consumo.remaining,
        casos: filas,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/v1/cases error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
