import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import {
  CREDITOS_API_PACK,
  LLAMADAS_API_PACK,
  crearApiKey,
  cuotaMensual,
  gastar,
  llamadasApiDe,
} from '@/lib/creditos'
import { GAS_VERSION } from '@/lib/precios'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { walletDeRequest } from '@/lib/walletRequest'

/**
 * Paquete de API (R-#17, R-#72): 500 créditos dan 1.000 llamadas y una clave de
 * API por billetera. Cada llamada a `/api/v1/cases` descuenta una.
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'api-pack-get', limit: 120, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const wallet = walletDeRequest(req)
  if (!wallet) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }
  try {
    const db = newKyselyPostgresql()
    return NextResponse.json(
      {
        wallet,
        calls_remaining: await llamadasApiDe(db, wallet),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/credits/api-pack error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'api-pack-post', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  let body: { wallet?: unknown; reference?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }
  const wallet = typeof body.wallet === 'string' ? body.wallet.trim().toLowerCase() : ''
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) {
    return NextResponse.json({ error: 'Billetera inválida', code: 'datos_invalidos' }, { status: 400 })
  }

  try {
    const db = newKyselyPostgresql()
    const refClave =
      typeof body.reference === 'string' && body.reference.trim()
        ? body.reference.trim().slice(0, 60)
        : randomUUID()
    const referencia = `api:${wallet}:${refClave}`
    await cuotaMensual(db, wallet)
    const consumo = await gastar(db, {
      wallet,
      creditos: CREDITOS_API_PACK,
      motivo: 'api',
      referencia,
      regla: 'api:1000_llamadas',
      gasVersion: GAS_VERSION,
    })
    if (!consumo.ok) {
      return NextResponse.json(
        {
          error: 'No te quedan créditos para el paquete de API',
          code: 'creditos_insuficientes',
          creditos: CREDITOS_API_PACK,
          saldo: consumo.saldo,
          comprar_creditos: '/api/credits/purchase',
        },
        { status: 402 },
      )
    }

    const clave = await crearApiKey(db, wallet, LLAMADAS_API_PACK)
    return NextResponse.json(
      {
        wallet,
        api_key: clave.api_key,
        calls_remaining: clave.calls_remaining,
        creditos: CREDITOS_API_PACK,
        saldo: consumo.saldo,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/credits/api-pack error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
