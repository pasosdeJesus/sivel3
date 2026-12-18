import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { descifrarNota, estadoNotasCifradas } from '@/lib/notasCiudadanas'
import { autorizarDocumentador, mensajeLeerNota } from '@/lib/prealertaFirma'

/**
 * `GET /api/operator/citizen-notes/:preAlertId` — lectura interna de las notas
 * cifradas de una propuesta ciudadana.
 *
 * Autoriza al operador (`x-credits-secret`) o a un documentador con firma
 * EIP-191 (`nota:{id}:{timestamp}:{nonce}`, cabeceras `X-Documenter-*`), que
 * necesita leer las notas para calificar la alerta. La respuesta descifrada no
 * se cachea ni se registra en logs.
 */
function error(status: number, code: string, mensaje: string): NextResponse {
  return NextResponse.json({ error: mensaje, code }, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function autorizar(req: NextRequest, id: number): Promise<NextResponse | null> {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  if (secreto && req.headers.get('x-credits-secret') === secreto) return null

  const tieneFirmaDocumentador = Boolean(
    req.headers.get('x-documenter-address') || req.headers.get('x-documenter-signature'),
  )
  if (tieneFirmaDocumentador) {
    const timestamp = Number(req.headers.get('x-documenter-timestamp') || 0)
    const nonce = req.headers.get('x-documenter-nonce') || ''
    const firma = await autorizarDocumentador(req, mensajeLeerNota(id, timestamp, nonce))
    return firma.ok ? null : firma.respuesta
  }

  if (!secreto) return error(503, 'operador_no_configurado', 'El acceso de operador no está configurado')
  return error(401, 'sin_permiso', 'No autorizado')
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ preAlertId: string }> },
) {
  const { preAlertId } = await params
  const id = Number(preAlertId)
  if (!Number.isInteger(id) || id <= 0) {
    return error(400, 'datos_invalidos', 'Prealerta inválida')
  }

  const denegado = await autorizar(req, id)
  if (denegado) return denegado

  const estadoNotas = estadoNotasCifradas()
  if (!estadoNotas.ok) {
    console.error('[operator/citizen-notes] notas no disponibles:', estadoNotas.motivo, estadoNotas.detalle)
    return NextResponse.json(
      {
        error: 'El resguardo cifrado de notas no está configurado',
        code: 'notas_no_configuradas',
        motivo: estadoNotas.motivo,
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    const db = newKyselyPostgresql()
    const fila = await db
      .selectFrom('pre_alert_note')
      .select(['pre_alert_id', 'kind', 'ciphertext', 'iv', 'auth_tag', 'key_version', 'created_at', 'updated_at'])
      .where('pre_alert_id', '=', id)
      .where('kind', '=', 'proposal')
      .executeTakeFirst()
    if (!fila) {
      return error(404, 'no_existe', 'Nota no encontrada')
    }
    const notas = descifrarNota(fila)
    return NextResponse.json(
      {
        pre_alert_id: fila.pre_alert_id,
        kind: fila.kind,
        notes: notas,
        created_at: fila.created_at,
        updated_at: fila.updated_at,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (errorInterno) {
    console.error('GET /api/operator/citizen-notes error:', errorInterno)

    return error(500, 'error_interno', 'No se pudo descifrar la nota')
  }
}
