import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { asignarTier, revocarTier, tierDeWallet, tierValido } from '@/lib/tiers'

function autorizado(req: NextRequest): boolean {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  return Boolean(secreto) && req.headers.get('x-credits-secret') === secreto
}

/**
 * `GET /api/credits/tier?wallet=0x…` — nivel profesional vigente de una billetera.
 * `POST` (operador con `x-credits-secret`): `{ wallet, tier }` asigna el nivel
 * verificado; `{ wallet, revoke: true }` lo vuelve a `standard` (R-#88).
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'credits-tier-get', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)
  const wallet = (new URL(req.url).searchParams.get('wallet') || '').trim().toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }
  try {
    const tier = await tierDeWallet(newKyselyPostgresql(), wallet)
    return NextResponse.json({ wallet, tier }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('GET /api/credits/tier error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'credits-tier-post', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)
  if (!process.env.SIVEL3_CREDITS_SECRET) {
    return NextResponse.json({ error: 'Niveles no configurados', code: 'tier_no_configurado' }, { status: 503 })
  }
  if (!autorizado(req)) {
    return NextResponse.json({ error: 'No autorizado', code: 'sin_permiso' }, { status: 401 })
  }
  let body: { wallet?: unknown; tier?: unknown; revoke?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }
  const wallet = typeof body.wallet === 'string' ? body.wallet.trim().toLowerCase() : ''
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) {
    return NextResponse.json({ error: 'wallet inválida', code: 'datos_invalidos' }, { status: 400 })
  }

  try {
    const db = newKyselyPostgresql()
    if (body.revoke === true) {
      const revocado = await revocarTier(db, wallet)
      return NextResponse.json({ wallet, tier: 'standard', revocado }, { headers: { 'Cache-Control': 'no-store' } })
    }
    const tier = tierValido(body.tier)
    if (!tier) {
      return NextResponse.json({ error: 'tier inválido', code: 'datos_invalidos' }, { status: 400 })
    }
    const actor = (process.env.NEXT_PUBLIC_ADDRESS || 'operator').trim().toLowerCase()
    await asignarTier(db, wallet, tier, actor)
    return NextResponse.json({ wallet, tier }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('POST /api/credits/tier error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
