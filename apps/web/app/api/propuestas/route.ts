import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { PREALERT_MARKET_ADDRESS } from '@/lib/contractAddresses'
import { VENTANA_FIRMA_S, nonceNuevo } from '@/lib/documenter'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import {
  AgenteNoConfigurado,
  agenteConfigurado,
  codigoDeError,
  llamarAgente,
  sha256Hex,
} from '@/lib/sivel3agent'

/**
 * `POST /api/propuestas` — propuesta de ciudadano (R-#20/R-#22): un URL de
 * noticia o notas propias se convierten en un **borrador** de prealerta que sólo
 * ve su autor hasta que pague 1 USDT en el mapa.
 *
 * El ciudadano firma `propuesta:{sha256(cuerpo)}:{timestamp}:{nonce}` con su
 * billetera (cabeceras `X-Citizen-*`); el sitio verifica la firma, pide el texto y
 * el caso al agente por el canal de servicio (el navegador nunca habla con el
 * agente) y guarda el borrador con `publisher_wallet` = ciudadano. Las notas no
 * se persisten en el agente (`origen: "notas"`).
 *
 * Cuotas: 5 propuestas por billetera y día (contra el abuso de borradores) y un
 * límite por IP; el agente aplica además sus cuotas de ingesta y extracción por
 * usuario (`X-Sivel3-User` = billetera).
 */

const BORRADORES_POR_DIA = 5
const MAX_TEXTO = 12000
const MAX_ESPERA_INGESTA_MS = 90000

interface CuerpoPropuesta {
  url?: unknown
  texto?: unknown
}

function errorJson(status: number, code: string, mensaje: string): NextResponse {
  return NextResponse.json({ error: mensaje, code }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function dormir(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function leerJson(cuerpo: string): Record<string, any> | null {
  try {
    const datos = JSON.parse(cuerpo)
    return datos && typeof datos === 'object' ? datos : null
  } catch {
    return null
  }
}

/** Error del agente traducido a la respuesta del sitio. */
function errorAgente(status: number, cuerpo: string): NextResponse {
  if (status === 429) {
    return errorJson(429, 'cuota', 'El asistente alcanzó su cuota; reintenta más tarde')
  }
  if (status === 422) {
    const code = codigoDeError(status, cuerpo)
    return errorJson(422, code === 'error' ? 'sin_caso' : code, 'No se pudo extraer un caso del texto')
  }
  if (status === 401 || status === 403) {
    return errorJson(502, 'agente_no_autorizado', 'El sitio no pudo autenticarse con el agente')
  }
  if (status === 503) return errorJson(503, 'agente_ocupado', 'El motor no respondió; reintenta en unos segundos')
  if (status === 504) return errorJson(504, 'agente_tiempo', 'El motor tardó demasiado; reintenta')
  if (status >= 500) return errorJson(502, 'agente_caido', 'El asistente no respondió')
  return errorJson(502, 'agente_error', 'El asistente devolvió un error inesperado')
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const limitado = checkRateLimit(req, { scope: 'propuestas', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  if (!agenteConfigurado()) {
    return errorJson(503, 'agente_no_configurado', 'El asistente no está configurado en este sitio')
  }

  const cuerpo = await req.text()
  const wallet = (req.headers.get('x-citizen-address') || '').toLowerCase()
  const firma = req.headers.get('x-citizen-signature') || ''
  const timestamp = Number(req.headers.get('x-citizen-timestamp') || 0)
  const nonce = req.headers.get('x-citizen-nonce') || ''

  if (!/^0x[0-9a-f]{40}$/.test(wallet) || !firma || !timestamp || nonce.length < 8) {
    return errorJson(401, 'sin_firma', 'Falta la firma de la billetera que propone')
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > VENTANA_FIRMA_S) {
    return errorJson(401, 'firma_vencida', 'La firma venció; vuelve a intentar')
  }
  const mensaje = `propuesta:${sha256Hex(cuerpo)}:${timestamp}:${nonce}`
  let valida = false
  try {
    valida = await verifyMessage({
      address: wallet as `0x${string}`,
      message: mensaje,
      signature: firma as `0x${string}`,
    })
  } catch {
    valida = false
  }
  if (!valida) return errorJson(401, 'firma_invalida', 'La firma no corresponde a la billetera')
  // El nonce se reserva sólo si la firma es válida: una firma falsa no debe
  // quemar el nonce de una petición legítima.
  if (!nonceNuevo(nonce)) return errorJson(401, 'nonce_repetido', 'La acción ya se envió')

  const datos = leerJson(cuerpo)
  if (!datos) return errorJson(400, 'json_invalido', 'El cuerpo no es JSON')
  const propuesta = datos as CuerpoPropuesta
  const url = typeof propuesta.url === 'string' ? propuesta.url.trim() : ''
  const texto = typeof propuesta.texto === 'string' ? propuesta.texto.trim() : ''
  if (Boolean(url) === Boolean(texto)) {
    return errorJson(400, 'datos_invalidos', 'Envía un URL de noticia o notas, no ambas cosas')
  }
  if (url && !/^https?:\/\/\S+$/i.test(url)) {
    return errorJson(422, 'url_invalida', 'El URL debe empezar por http:// o https://')
  }
  if (texto && texto.length < 150) {
    return errorJson(422, 'texto_corto', 'Las notas necesitan al menos 150 caracteres')
  }
  if (texto.length > MAX_TEXTO) {
    return errorJson(422, 'texto_largo', `Las notas superan ${MAX_TEXTO} caracteres`)
  }

  const db = newKyselyPostgresql()

  const delDia = await db
    .selectFrom('pre_alert')
    .select(sql<string>`count(*)`.as('total'))
    .where('publisher_wallet', '=', wallet)
    .where('status', '=', 'draft')
    .where(sql<boolean>`created_at >= current_date`)
    .executeTakeFirst()
  if (Number(delDia?.total ?? 0) >= BORRADORES_POR_DIA) {
    return errorJson(429, 'cuota_borradores', `Máximo ${BORRADORES_POR_DIA} propuestas por día`)
  }

  let ingestaId: number | null = null
  let sourceId: number | null = null

  try {
    if (url) {
      const ingesta = await llamarAgente({
        metodo: 'POST',
        ruta: '/api/revision/ingesta',
        cuerpo: JSON.stringify({ url }),
        usuario: wallet,
      })
      if (ingesta.status !== 200 && ingesta.status !== 202) return errorAgente(ingesta.status, ingesta.body)
      const cuerpoIngesta = leerJson(ingesta.body)
      ingestaId = Number(cuerpoIngesta?.ingesta_id) || null
      if (!ingestaId) return errorJson(502, 'agente_error', 'El asistente no devolvió la ingesta')

      let estado = cuerpoIngesta?.estado
      let dto = cuerpoIngesta
      let espera = 2
      const limite = Date.now() + MAX_ESPERA_INGESTA_MS
      while (!['listo', 'sin_texto', 'error'].includes(estado) && Date.now() < limite) {
        await dormir(Math.min(5, Math.max(1, espera)) * 1000)
        const sondeo = await llamarAgente({
          metodo: 'GET',
          ruta: `/api/revision/ingesta/${ingestaId}`,
          usuario: wallet,
        })
        if (sondeo.status !== 200) return errorAgente(sondeo.status, sondeo.body)
        dto = leerJson(sondeo.body)
        estado = dto?.estado
        espera = Number(sondeo.headers['retry-after'] || 2)
      }
      if (estado !== 'listo') {
        return errorJson(
          422,
          'sin_texto',
          'No se pudo obtener el texto de esa noticia; prueba con otro URL o pega las notas',
        )
      }
      sourceId = Number(dto?.source_id) || null
    }

    const extraccion = await llamarAgente({
      metodo: 'POST',
      ruta: '/api/revision/extraer',
      cuerpo: JSON.stringify(
        url
          ? { ingesta_id: ingestaId, fuente: { source_id: sourceId }, origen: 'noticia' }
          : { texto, origen: 'notas' },
      ),
      usuario: wallet,
    })
    if (extraccion.status !== 200) return errorAgente(extraccion.status, extraccion.body)

    const resultado = leerJson(extraccion.body)
    const relatos = Array.isArray(resultado?.relatos) ? resultado.relatos : []
    if (relatos.length === 0) {
      return errorJson(
        422,
        'sin_caso',
        'El texto no describe un caso de violencia política que se pueda documentar',
      )
    }

    const relato = (relatos[0] || {}) as Record<string, unknown>
    const titulo = String(relato.titulo || 'Prealerta propuesta por un ciudadano')
    const jsonData = {
      ...relato,
      titulo,
      fecha: String(relato.fecha || ''),
      departamento: String(relato.departamento || ''),
      municipio: String(relato.municipio || ''),
      relatos,
      origen: 'propuesta_ciudadana',
    }
    const eventHash = `0x${sha256Hex(JSON.stringify({ titulo, relatos }))}`

    const existente = await db
      .selectFrom('pre_alert')
      .select('id')
      .where('event_hash', '=', eventHash)
      .executeTakeFirst()
    if (existente) {
      return NextResponse.json(
        { error: 'Ese caso ya tiene una prealerta', code: 'duplicada', pre_alert_id: existente.id },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const insertada = await db
      .insertInto('pre_alert')
      .values({
        event_hash: eventHash,
        json_data: JSON.stringify(jsonData) as any,
        status: 'draft',
        publisher_wallet: wallet,
        source_urls: JSON.stringify(url ? [url] : []) as any,
        source_summary: url ? 'Propuesta del ciudadano (URL)' : 'Propuesta del ciudadano (notas)',
      })
      .returning(['id', 'status'])
      .executeTakeFirst()

    if (!insertada) return errorJson(500, 'error_guardado', 'No se pudo guardar la propuesta')

    return NextResponse.json(
      {
        pre_alert_id: insertada.id,
        status: insertada.status,
        event_hash: eventHash,
        payment: {
          contract: PREALERT_MARKET_ADDRESS,
          amount: '1000000',
          currency: 'USDT',
        },
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    if (error instanceof AgenteNoConfigurado) {
      return errorJson(503, 'agente_no_configurado', 'El asistente no está configurado en este sitio')
    }
    const esTiempo = error instanceof Error && /timeout|abort/i.test(error.message)
    console.error('[propuestas] fallo:', error instanceof Error ? error.message.slice(0, 160) : 'desconocido')
    return errorJson(esTiempo ? 504 : 502, esTiempo ? 'agente_tiempo' : 'agente_caido', 'El asistente no respondió')
  }
}
