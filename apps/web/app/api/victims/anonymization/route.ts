import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { VENTANA_FIRMA_S, nonceNuevo } from '@/lib/documenter'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import {
  estadoAnonimizacionVictima,
  estadoVictima,
  revocarAnonimizacionVictima,
  solicitarAnonimizacionVictima,
  walletValida,
} from '@/lib/victimas'

interface CuerpoAnonimizacion {
  wallet?: unknown
  person_id?: unknown
  permanente?: unknown
  hasta?: unknown
  timestamp?: unknown
  nonce?: unknown
  signature?: unknown
}

function headerOperador(req: NextRequest): boolean {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  return Boolean(secreto) && req.headers.get('x-credits-secret') === secreto
}

function actorOperador(): string {
  return (process.env.NEXT_PUBLIC_ADDRESS || 'operator').trim().toLowerCase()
}

async function leerJson(req: NextRequest): Promise<CuerpoAnonimizacion | null> {
  try {
    return (await req.json()) as CuerpoAnonimizacion
  } catch {
    return null
  }
}

/**
 * `POST /api/victims/anonymization` — la víctima acreditada (firma EIP-191) o el
 * operador (`x-credits-secret`) pide anonimizar su nombre en las vistas públicas
 * de forma permanente o temporal (R-#74). No guarda nombres ni datos personales.
 */
export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'victim-anonymization-post', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const body = await leerJson(req)
  if (!body) {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }

  try {
    const db = newKyselyPostgresql()
    const permanente = body.permanente === true
    const hasta = typeof body.hasta === 'string' && body.hasta.trim() ? body.hasta.trim() : null
    if (!permanente && !hasta) {
      return NextResponse.json(
        { error: 'Indica permanente o una fecha hasta', code: 'datos_invalidos' },
        { status: 400 },
      )
    }

    let personId: number
    let walletActor: string
    let rol: 'operator' | 'victim'

    if (headerOperador(req)) {
      personId = Number(body.person_id)
      if (!Number.isInteger(personId) || personId <= 0) {
        return NextResponse.json({ error: 'person_id requerido', code: 'datos_invalidos' }, { status: 400 })
      }
      walletActor = actorOperador()
      rol = 'operator'
    } else {
      if (!walletValida(body.wallet)) {
        return NextResponse.json({ error: 'Billetera inválida', code: 'datos_invalidos' }, { status: 400 })
      }
      const wallet = body.wallet.trim().toLowerCase()
      const estado = await estadoVictima(db, wallet)
      if (!estado.accredited || estado.person_id === null) {
        return NextResponse.json(
          { error: 'La billetera no está acreditada como víctima', code: 'no_acreditada' },
          { status: 403 },
        )
      }
      const solicitado = body.person_id === undefined ? estado.person_id : Number(body.person_id)
      if (!Number.isInteger(solicitado) || solicitado <= 0) {
        return NextResponse.json({ error: 'person_id inválido', code: 'datos_invalidos' }, { status: 400 })
      }
      if (solicitado !== estado.person_id) {
        return NextResponse.json(
          { error: 'La persona no corresponde a la acreditación', code: 'person_id_ajeno' },
          { status: 403 },
        )
      }
      const timestamp = Number(body.timestamp || 0)
      const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : ''
      const signature = typeof body.signature === 'string' ? body.signature.trim() : ''
      if (!timestamp || !signature || nonce.length < 8) {
        return NextResponse.json({ error: 'Falta la firma de la víctima', code: 'sin_firma' }, { status: 401 })
      }
      if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > VENTANA_FIRMA_S) {
        return NextResponse.json({ error: 'Firma vencida', code: 'firma_vencida' }, { status: 401 })
      }
      const mensaje = `anonimizar:victima:${wallet}:${solicitado}:${permanente ? 'permanente' : 'temporal'}:${hasta ?? ''}:${nonce}:${timestamp}`
      let valida = false
      try {
        valida = await verifyMessage({
          address: wallet as `0x${string}`,
          message: mensaje,
          signature: signature as `0x${string}`,
        })
      } catch {
        valida = false
      }
      if (!valida) {
        return NextResponse.json({ error: 'Firma inválida', code: 'firma_invalida' }, { status: 401 })
      }
      if (!nonceNuevo(nonce)) {
        return NextResponse.json({ error: 'La acción ya se envió', code: 'nonce_repetido' }, { status: 401 })
      }
      personId = solicitado
      walletActor = wallet
      rol = 'victim'
    }

    const estado = await solicitarAnonimizacionVictima(db, {
      person_id: personId,
      permanente,
      hasta,
      requested_by_wallet: walletActor,
      requested_by_role: rol,
    })
    return NextResponse.json(estado, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('POST /api/victims/anonymization error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/** `GET /api/victims/anonymization?person_id=…` — estado mínimo de la preferencia. */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'victim-anonymization-get', limit: 120, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)
  const personId = Number(new URL(req.url).searchParams.get('person_id') || 0)
  if (!Number.isInteger(personId) || personId <= 0) {
    return NextResponse.json({ error: 'person_id inválido', code: 'datos_invalidos' }, { status: 400 })
  }
  try {
    const estado = await estadoAnonimizacionVictima(newKyselyPostgresql(), personId)
    return NextResponse.json({ person_id: estado.person_id, activa: estado.activa, permanente: estado.permanente, hasta: estado.hasta }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('GET /api/victims/anonymization error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/** `DELETE /api/victims/anonymization` — el operador revoca la anonimización. */
export async function DELETE(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'victim-anonymization-delete', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)
  if (!headerOperador(req)) {
    return NextResponse.json({ error: 'No autorizado', code: 'sin_permiso' }, { status: 401 })
  }
  const body = await leerJson(req)
  const personId = Number(body?.person_id)
  if (!body || !Number.isInteger(personId) || personId <= 0) {
    return NextResponse.json({ error: 'person_id inválido', code: 'datos_invalidos' }, { status: 400 })
  }
  try {
    const revocada = await revocarAnonimizacionVictima(newKyselyPostgresql(), personId, actorOperador())
    if (!revocada) {
      return NextResponse.json({ error: 'No hay anonimización activa', code: 'no_encontrada' }, { status: 404 })
    }
    return NextResponse.json({ person_id: personId, activa: false }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('DELETE /api/victims/anonymization error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
