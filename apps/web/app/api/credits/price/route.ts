import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { identidadEnLearnTg } from '@/lib/learnTgPartner'
import { BANDAS_CORTES_VERSION, precioCredito100, reglaCompra } from '@/lib/precios'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { multiplicadorTier, precioConTier, tierDeWallet } from '@/lib/tiers'

/**
 * `GET /api/credits/price?wallet=0x…` — precio vigente por 100 créditos para una
 * billetera verificada (R-#88): banda de ingreso, nivel profesional verificado y
 * multiplicador. Sin verificación no hay precio de compra (la compra está cerrada).
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'credits-price', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const wallet = (new URL(req.url).searchParams.get('wallet') || '').trim().toLowerCase()
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }

  const identidad = await identidadEnLearnTg(wallet)
  if (!identidad.verificado) {
    return NextResponse.json(
      { error: 'La billetera no está verificada en learn.tg', code: 'missing_claim:passport_consistent' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  if (!identidad.banda || identidad.bandCutsVersion !== BANDAS_CORTES_VERSION) {
    return NextResponse.json(
      { error: 'learn.tg no publicó una banda de ingreso válida', code: 'banda_no_disponible' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    const tier = await tierDeWallet(newKyselyPostgresql(), wallet)
    const precioBase = precioCredito100(
      identidad.banda,
      identidad.bandCutsVersion,
      identidad.promedioBanda,
    )
    const precio100 = precioConTier(precioBase, tier)
    return NextResponse.json(
      {
        wallet,
        gniBand: identidad.banda,
        bandCutsVersion: identidad.bandCutsVersion,
        tier,
        multiplicador: multiplicadorTier(tier),
        precio_100_usdt: precio100,
        regla: reglaCompra(identidad.banda, identidad.bandCutsVersion, tier),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/credits/price error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
