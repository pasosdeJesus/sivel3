import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import {
  CREDITO_DIA_CONSULTA,
  expiraPaseDia,
  otorgarPaseDia,
} from '@/lib/creditos'
import { cobrarOperacionEnTransaccion } from '@/lib/cobros'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { walletDeRequest } from '@/lib/walletRequest'

/**
 * Día de consulta (300 créditos, R-#72): 24 h sin contar por caso en el detalle
 * de casos. GET informa el estado; POST compra/renueva el pase.
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'day-pass-get', limit: 120, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const wallet = walletDeRequest(req)
  if (!wallet) {
    return NextResponse.json({ error: 'wallet required', code: 'datos_invalidos' }, { status: 400 })
  }
  try {
    const db = newKyselyPostgresql()
    const expira = await expiraPaseDia(db, wallet)
    const activo = Boolean(expira && expira.getTime() > Date.now())
    return NextResponse.json(
      {
        wallet,
        active: activo,
        expires_at: activo ? expira?.toISOString() : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/credits/day-pass error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'day-pass-post', limit: 30, windowMs: 60_000 })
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
    const clave =
      typeof body.reference === 'string' && body.reference.trim()
        ? body.reference.trim().slice(0, 60)
        : randomUUID()
    const referencia = `dia_consulta:${wallet}:${clave}`
    return await db.transaction().execute(async (trx) => {
      const cobro = await cobrarOperacionEnTransaccion(trx, {
        wallet,
        creditos: CREDITO_DIA_CONSULTA,
        motivo: 'dia_consulta',
        referencia,
        regla: 'dia_consulta:24h',
      })
      if (!cobro.ok) {
        return NextResponse.json(
          {
            error: 'No te quedan créditos para el día de consulta',
            code: 'creditos_insuficientes',
            creditos: CREDITO_DIA_CONSULTA,
            saldo: cobro.saldo,
            comprar_creditos: '/api/credits/purchase',
          },
          { status: 402 },
        )
      }

      if (cobro.duplicada) {
        const expira = await expiraPaseDia(trx, wallet)
        const activo = Boolean(expira && expira.getTime() > Date.now())
        return NextResponse.json(
          {
            wallet,
            active: activo,
            expires_at: activo ? expira?.toISOString() : null,
            creditos: CREDITO_DIA_CONSULTA,
            saldo: cobro.saldo,
            duplicada: true,
          },
          { headers: { 'Cache-Control': 'no-store' } },
        )
      }

      const pase = await otorgarPaseDia(trx, wallet)
      return NextResponse.json(
        {
          wallet,
          active: true,
          expires_at: pase.expires_at.toISOString(),
          creditos: CREDITO_DIA_CONSULTA,
          saldo: cobro.saldo,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    })
  } catch (error) {
    console.error('POST /api/credits/day-pass error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
