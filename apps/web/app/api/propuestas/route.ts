import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'
import { MemoryNonceStore, verifyAction } from '@pasosdejesus/m/auth/action'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cobrarOperacion } from '@/lib/cobros'
import {
  CREDITO_PROPUESTA_ANALISIS,
  acreditar,
} from '@/lib/creditos'
import { GAS } from '@/lib/precios'
import { cifrarNota, estadoNotasCifradas } from '@/lib/notasCiudadanas'
import { PRECIO_AUTOR_REGLA, fechaFinPrioridad } from '@/lib/prealerts'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import {
  AgenteNoConfigurado,
  agenteConfigurado,
  codigoDeError,
  llamarAgente,
  sha256Hex,
} from '@/lib/sivel3agent'

/**
 * `POST /api/propuestas` — propuesta de ciudadano (R-#72): un URL de noticia o
 * notas propias se cobran 50 créditos por el análisis automático con el agente
 * (si el agente falla o el caso ya está duplicado se devuelven; si resulta `sin_caso`
 * no se devuelven) y se convierten en un **borrador** de prealerta que sólo ve su autor,
 * con 24 h de prioridad para adquirirlo por 0 créditos y convertirlo por 10 más.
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

/** Nonces de las propuestas (una acción firmada no se puede reenviar). */
const nonces = new MemoryNonceStore()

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
  const verificacion = await verifyAction({
    prefix: 'propuesta',
    body: cuerpo,
    address: wallet,
    signature: firma,
    timestamp,
    nonce,
    nonces,
  })
  if (!verificacion.ok) {
    const motivos = {
      signature_expired: ['firma_vencida', 'La firma venció; vuelve a intentar'],
      nonce_reused: ['nonce_repetido', 'La acción ya se envió'],
      signature_invalid: ['firma_invalida', 'La firma no corresponde a la billetera'],
    } as const
    const [code, mensaje] = motivos[verificacion.reason]
    return errorJson(401, code, mensaje)
  }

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
  if (texto) {
    const estadoNotas = estadoNotasCifradas()
    if (!estadoNotas.ok) {
      console.error('[propuestas] notas no disponibles:', estadoNotas.motivo, estadoNotas.detalle)
      return NextResponse.json(
        {
          error: 'El resguardo cifrado de notas no está configurado',
          code: 'notas_no_configuradas',
          motivo: estadoNotas.motivo,
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }
  }

  const db = newKyselyPostgresql()

  const delDia = await db
    .selectFrom('pre_alert')
    .select(sql<string>`count(*)`.as('total'))
    .where('publisher_wallet', '=', wallet)
    .where('origin', '=', 'citizen')
    .where(sql<boolean>`created_at >= current_date`)
    .executeTakeFirst()
  if (Number(delDia?.total ?? 0) >= BORRADORES_POR_DIA) {
    return errorJson(429, 'cuota_borradores', `Máximo ${BORRADORES_POR_DIA} propuestas por día`)
  }

  // El análisis tiene costo desde el envío (R-#72): se cobra antes de llamar al
  // modelo. Si el agente falla se devuelve; si el modelo dice `sin_caso` no se
  // devuelve (el cómputo ya se hizo) y se ofrece apelación al operador.
  const referenciaAnalisis = `propuesta:analisis:${wallet}:${timestamp}:${nonce}`
  const cobro = await cobrarOperacion(db, {
    wallet,
    creditos: CREDITO_PROPUESTA_ANALISIS,
    motivo: 'propuesta_analisis',
    referencia: referenciaAnalisis,
    regla: `propuesta:analisis:${CREDITO_PROPUESTA_ANALISIS}`,
  })
  if (!cobro.ok) {
    return NextResponse.json(
      {
        error: `Necesitas ${CREDITO_PROPUESTA_ANALISIS} créditos para el análisis automático`,
        code: 'creditos_insuficientes',
        creditos: CREDITO_PROPUESTA_ANALISIS,
        saldo: cobro.saldo,
      },
      { status: 402, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  async function reembolsarAnalisis(): Promise<void> {
    try {
      await acreditar(db, {
        wallet,
        creditos: CREDITO_PROPUESTA_ANALISIS,
        motivo: 'devolucion',
        referencia: `propuesta:devolucion:${wallet}:${timestamp}:${nonce}`,
        regla: 'propuesta:devolucion',
      })
    } catch (error) {
      console.error('[propuestas] no se pudo devolver el análisis:', error)
    }
  }

  function respuestaSinCaso(mensaje: string): NextResponse {
    return NextResponse.json(
      {
        error: mensaje,
        code: 'sin_caso',
        no_reembolsable: true,
        creditos: CREDITO_PROPUESTA_ANALISIS,
        apelacion: '/api/propuestas/apelacion',
      },
      { status: 422, headers: { 'Cache-Control': 'no-store' } },
    )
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
      if (ingesta.status !== 200 && ingesta.status !== 202) {
        await reembolsarAnalisis()
        return errorAgente(ingesta.status, ingesta.body)
      }
      const cuerpoIngesta = leerJson(ingesta.body)
      ingestaId = Number(cuerpoIngesta?.ingesta_id) || null
      if (!ingestaId) {
        await reembolsarAnalisis()
        return errorJson(502, 'agente_error', 'El asistente no devolvió la ingesta')
      }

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
        if (sondeo.status !== 200) {
          await reembolsarAnalisis()
          return errorAgente(sondeo.status, sondeo.body)
        }
        dto = leerJson(sondeo.body)
        estado = dto?.estado
        espera = Number(sondeo.headers['retry-after'] || 2)
      }
      if (estado !== 'listo') {
        await reembolsarAnalisis()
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
    if (extraccion.status !== 200) {
      if (extraccion.status === 422) {
        const code = codigoDeError(extraccion.status, extraccion.body)
        if (code === 'sin_caso' || code === 'error') {
          return respuestaSinCaso('El texto no describe un caso de violencia política que se pueda documentar')
        }
      }
      await reembolsarAnalisis()
      return errorAgente(extraccion.status, extraccion.body)
    }

    const resultado = leerJson(extraccion.body)
    const relatos = Array.isArray(resultado?.relatos) ? resultado.relatos : []
    if (relatos.length === 0) {
      return respuestaSinCaso('El texto no describe un caso de violencia política que se pueda documentar')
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
      await reembolsarAnalisis()
      return NextResponse.json(
        { error: 'Ese caso ya tiene una prealerta', code: 'duplicada', pre_alert_id: existente.id },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const prioridadHasta = fechaFinPrioridad()
    const notaCifrada = texto ? cifrarNota(texto) : null
    const insertada = await db.transaction().execute(async (trx) => {
      const fila = await trx
        .insertInto('pre_alert')
        .values({
          event_hash: eventHash,
          json_data: JSON.stringify(jsonData) as any,
          status: 'draft',
          origin: 'citizen',
          publisher_wallet: wallet,
          source_urls: JSON.stringify(url ? [url] : []) as any,
          source_summary: url ? 'Propuesta del ciudadano (URL)' : 'Propuesta del ciudadano (notas)',
          price_credits: GAS.prealerta_autor,
          price_rule: PRECIO_AUTOR_REGLA,
          priority_until: prioridadHasta as any,
          exclusive_until: prioridadHasta as any,
        } as any)
        .returning(['id', 'status'])
        .executeTakeFirst()
      if (fila && notaCifrada) {
        await trx
          .insertInto('pre_alert_note')
          .values({
            pre_alert_id: fila.id,
            kind: 'proposal',
            ciphertext: notaCifrada.ciphertext,
            iv: notaCifrada.iv,
            auth_tag: notaCifrada.auth_tag,
            key_version: notaCifrada.key_version,
          })
          .execute()
      }
      return fila
    })

    if (!insertada) {
      await reembolsarAnalisis()
      return errorJson(500, 'error_guardado', 'No se pudo guardar la propuesta')
    }

    return NextResponse.json(
      {
        pre_alert_id: insertada.id,
        status: insertada.status,
        event_hash: eventHash,
        price_credits: GAS.prealerta_autor,
        price_rule: PRECIO_AUTOR_REGLA,
        priority_until: prioridadHasta.toISOString(),
        analysis_cost: CREDITO_PROPUESTA_ANALISIS,
        saldo: cobro.saldo,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    if (error instanceof AgenteNoConfigurado) {
      await reembolsarAnalisis()
      return errorJson(503, 'agente_no_configurado', 'El asistente no está configurado en este sitio')
    }
    const esTiempo = error instanceof Error && /timeout|abort/i.test(error.message)
    console.error('[propuestas] fallo:', error instanceof Error ? error.message.slice(0, 160) : 'desconocido')
    await reembolsarAnalisis()
    return errorJson(esTiempo ? 504 : 502, esTiempo ? 'agente_tiempo' : 'agente_caido', 'El asistente no respondió')
  }
}
