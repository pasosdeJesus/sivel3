import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { VENTANA_FIRMA_S, isDocumenterWallet, nonceNuevo } from '@/lib/documenter'
import { estadoPagoVictima, otorgarFondoVictima } from '@/lib/fondos'
import { identidadEnLearnTg } from '@/lib/learnTgPartner'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import {
  acreditarVictima,
  estadoVictima,
  revocarVictima,
  walletValida,
} from '@/lib/victimas'

interface CuerpoAcreditacion {
  wallet?: unknown
  person_id?: unknown
  documenter_wallet?: unknown
  timestamp?: unknown
  nonce?: unknown
  signature?: unknown
}

type Accion = 'acreditacion' | 'revocacion'

type AuthResultado =
  | { ok: true; via: 'operator' | 'documenter'; actor: string }
  | { ok: false; status: number; error: string; code: string }

function headerOperador(req: NextRequest): boolean {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  return Boolean(secreto) && req.headers.get('x-credits-secret') === secreto
}

function actorOperador(): string {
  return (process.env.NEXT_PUBLIC_ADDRESS || 'operator').trim().toLowerCase()
}

async function autenticarDocumenter(
  req: NextRequest,
  body: CuerpoAcreditacion,
  accion: Accion,
  wallet: string,
  personId: number | null,
): Promise<AuthResultado> {
  if (headerOperador(req)) {
    return { ok: true, via: 'operator', actor: actorOperador() }
  }

  if (!walletValida(body.documenter_wallet)) {
    return { ok: false, status: 401, error: 'Falta la firma del documentador o del operador', code: 'sin_permiso' }
  }
  const documenter = body.documenter_wallet.trim().toLowerCase()
  const timestamp = Number(body.timestamp || 0)
  const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : ''
  const signature = typeof body.signature === 'string' ? body.signature.trim() : ''

  if (!timestamp || !signature || nonce.length < 8) {
    return { ok: false, status: 401, error: 'Falta la firma del documentador', code: 'sin_firma' }
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > VENTANA_FIRMA_S) {
    return { ok: false, status: 401, error: 'Firma vencida', code: 'firma_vencida' }
  }

  const mensaje = `${accion}:victima:${wallet.toLowerCase()}:${personId ?? 0}:${nonce}:${timestamp}`
  let valida = false
  try {
    valida = await verifyMessage({
      address: documenter as `0x${string}`,
      message: mensaje,
      signature: signature as `0x${string}`,
    })
  } catch {
    valida = false
  }
  if (!valida) {
    return { ok: false, status: 401, error: 'Firma inválida', code: 'firma_invalida' }
  }
  if (!isDocumenterWallet(documenter)) {
    return { ok: false, status: 403, error: 'DOCUMENTER_ROLE required', code: 'no_documenter' }
  }
  if (!nonceNuevo(nonce)) {
    return { ok: false, status: 401, error: 'La acción ya se envió', code: 'nonce_repetido' }
  }
  return { ok: true, via: 'documenter', actor: documenter }
}

function leerPersonId(valor: unknown): number | null | 'invalido' {
  if (valor === undefined || valor === null || valor === '') return null
  const numero = Number(valor)
  if (!Number.isInteger(numero) || numero <= 0) return 'invalido'
  return numero
}

async function leerJson(req: NextRequest): Promise<CuerpoAcreditacion | null> {
  try {
    return (await req.json()) as CuerpoAcreditacion
  } catch {
    return null
  }
}

export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'victim-accreditation-get', limit: 120, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const wallet = new URL(req.url).searchParams.get('wallet') || ''
  if (!walletValida(wallet)) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }

  try {
    const db = newKyselyPostgresql()
    const estado = await estadoVictima(db, wallet)
    let fondo = null
    try {
      fondo = await estadoPagoVictima(db, wallet)
    } catch (fondoError) {
      console.error('GET /api/victims/accreditation fondo error:', fondoError)
    }
    return NextResponse.json(
      fondo ? { ...estado, fondo_victima: fondo } : estado,
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/victims/accreditation error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'victim-accreditation-post', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const body = await leerJson(req)
  if (!body) {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }
  if (!walletValida(body.wallet)) {
    return NextResponse.json({ error: 'Billetera inválida', code: 'datos_invalidos' }, { status: 400 })
  }
  const personId = leerPersonId(body.person_id)
  if (personId === 'invalido' || personId === null) {
    return NextResponse.json(
      { error: 'person_id es obligatorio para acreditar a la víctima', code: 'person_id_requerido' },
      { status: 400 },
    )
  }
  const wallet = body.wallet.trim().toLowerCase()

  try {
    const auth = await autenticarDocumenter(req, body, 'acreditacion', wallet, personId)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status })
    }
    const identidad = await identidadEnLearnTg(wallet)
    if (!identidad.verificado) {
      return NextResponse.json(
        {
          error: 'Verifica tu identidad en learn.tg antes de acreditar a la víctima',
          code: 'missing_claim:passport_consistent',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    const db = newKyselyPostgresql()
    const estado = await acreditarVictima(db, {
      wallet,
      person_id: personId,
      accredited_by: auth.actor,
      accredited_via: auth.via,
    })
    let fondo = null
    try {
      fondo = await otorgarFondoVictima(db, wallet)
    } catch (fondoError) {
      console.error('POST /api/victims/accreditation fondo error:', fondoError)
    }
    return NextResponse.json(
      fondo ? { ...estado, fondo_victima: fondo } : estado,
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/victims/accreditation error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'victim-accreditation-delete', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const body = await leerJson(req)
  if (!body) {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }
  if (!walletValida(body.wallet)) {
    return NextResponse.json({ error: 'Billetera inválida', code: 'datos_invalidos' }, { status: 400 })
  }
  const wallet = body.wallet.trim().toLowerCase()

  try {
    const auth = await autenticarDocumenter(req, body, 'revocacion', wallet, null)
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status })
    }
    const revocada = await revocarVictima(newKyselyPostgresql(), wallet, auth.actor)
    if (!revocada) {
      return NextResponse.json(
        { error: 'La billetera no está acreditada como víctima', code: 'no_acreditada' },
        { status: 404 },
      )
    }
    return NextResponse.json({ wallet, accredited: false }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('DELETE /api/victims/accreditation error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
