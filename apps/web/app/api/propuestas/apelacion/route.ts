import { NextRequest, NextResponse } from 'next/server'
import { MemoryNonceStore, verifyAction } from '@pasosdejesus/m/auth/action'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { crearNotificacion } from '@/lib/notifications'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

const MAX_TEXTO = 12000
const nonces = new MemoryNonceStore()

function errorJson(status: number, code: string, mensaje: string): NextResponse {
  return NextResponse.json({ error: mensaje, code }, { status, headers: { 'Cache-Control': 'no-store' } })
}

/**
 * `POST /api/propuestas/apelacion` — el ciudadano pide al operador que revise una
 * propuesta que terminó en `sin_caso` (R-#72). Firma EIP-191
 * `apelacion:{sha256(cuerpo)}:{timestamp}:{nonce}` con su billetera y crea una
 * notificación interna para el operador con el URL o las notas aportadas.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const limitado = checkRateLimit(req, { scope: 'propuestas-apelacion', limit: 10, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const cuerpo = await req.text()
  const wallet = (req.headers.get('x-citizen-address') || '').toLowerCase()
  const firma = req.headers.get('x-citizen-signature') || ''
  const timestamp = Number(req.headers.get('x-citizen-timestamp') || 0)
  const nonce = req.headers.get('x-citizen-nonce') || ''
  if (!/^0x[0-9a-f]{40}$/.test(wallet) || !firma || !timestamp || nonce.length < 8) {
    return errorJson(401, 'sin_firma', 'Falta la firma de la billetera')
  }

  const verificacion = await verifyAction({
    prefix: 'apelacion',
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

  let datos: { url?: unknown; texto?: unknown }
  try {
    datos = JSON.parse(cuerpo)
  } catch {
    return errorJson(400, 'json_invalido', 'El cuerpo no es JSON')
  }
  const url = typeof datos?.url === 'string' ? datos.url.trim() : ''
  const texto = typeof datos?.texto === 'string' ? datos.texto.trim() : ''
  if (!url && !texto) {
    return errorJson(400, 'datos_invalidos', 'Envía el URL o las notas de la propuesta')
  }
  if (url && !/^https?:\/\/\S+$/i.test(url)) {
    return errorJson(422, 'url_invalida', 'El URL debe empezar por http:// o https://')
  }
  if (texto.length > MAX_TEXTO) {
    return errorJson(422, 'texto_largo', `Las notas superan ${MAX_TEXTO} caracteres`)
  }

  try {
    const db = newKyselyPostgresql()
    const notificacion = await crearNotificacion(db, {
      kind: 'propuesta_apelacion',
      recipient: 'operator',
      wallet,
      title: 'Apelación de propuesta sin caso',
      body: url ? `URL: ${url}` : `Notas (${texto.length} caracteres)`,
      payload: { wallet, url: url || null, texto: texto || null },
      reference: `apelacion:${wallet}:${timestamp}:${nonce}`,
    })
    if (!notificacion) {
      return errorJson(500, 'error_guardado', 'No se pudo crear la notificación')
    }
    return NextResponse.json(
      {
        ok: true,
        notification_id: notificacion.id,
        mensaje: 'La apelación fue enviada al operador',
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/propuestas/apelacion error:', error)
    return errorJson(500, 'error_guardado', 'No se pudo crear la notificación')
  }
}
