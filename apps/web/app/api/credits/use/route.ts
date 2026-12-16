import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cuotaMensual, gastar, saldoDe, type MotivoCredito } from '@/lib/creditos'
import { GAS, GAS_VERSION } from '@/lib/precios'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

const MOTIVO_POR_OPERACION: Record<string, MotivoCredito> = {
  ficha: 'detalle',
  detalle: 'detalle',
  caso: 'caso',
  exportacion: 'exportacion',
  dia_consulta: 'dia_consulta',
  api_por_mil_llamadas: 'api',
  propuesta_analisis: 'propuesta_analisis',
  prealerta_autor: 'prealerta',
  prealerta_mercado: 'prealerta',
  revision_humana: 'revision_humana',
}

/**
 * `POST /api/credits/use` — cobra una operación de la tabla de gas (R-#17, R-#72).
 * El monto se toma de `GAS` en el servidor, nunca del cliente; cada débito guarda
 * `regla` y `gas_version`. Gastar créditos gratuitos o ganados no requiere lista
 * blanca; las víctimas no tienen exención en esta operación (R-#74).
 */
export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'credits-use', limit: 120, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  let body: { wallet?: unknown; operation?: unknown; reference?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }

  const wallet = typeof body.wallet === 'string' ? body.wallet.trim().toLowerCase() : ''
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) {
    return NextResponse.json({ error: 'Billetera inválida', code: 'datos_invalidos' }, { status: 400 })
  }
  const operacion = typeof body.operation === 'string' ? body.operation : ''
  if (!(operacion in GAS) || !(operacion in MOTIVO_POR_OPERACION)) {
    return NextResponse.json(
      { error: 'Operación de créditos inválida', code: 'operacion_invalida' },
      { status: 400 },
    )
  }
  const creditos = GAS[operacion as keyof typeof GAS]
  const motivo = MOTIVO_POR_OPERACION[operacion]
  const clave =
    typeof body.reference === 'string' && body.reference.trim()
      ? body.reference.trim().slice(0, 50)
      : randomUUID()
  const referencia = `uso:${operacion}:${wallet}:${clave}`

  try {
    const db = newKyselyPostgresql()
    if (creditos === 0) {
      return NextResponse.json(
        {
          ok: true,
          operation: operacion,
          creditos: 0,
          regla: `gas:${operacion}`,
          saldo: await saldoDe(db, wallet),
          exento: true,
        },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    await cuotaMensual(db, wallet)
    const consumo = await gastar(db, {
      wallet,
      creditos,
      motivo,
      referencia,
      regla: `gas:${operacion}`,
      gasVersion: GAS_VERSION,
    })
    if (!consumo.ok) {
      return NextResponse.json(
        {
          error: 'No te quedan créditos para esta operación',
          code: 'creditos_insuficientes',
          creditos,
          saldo: consumo.saldo,
          comprar_creditos: '/api/credits/purchase',
        },
        { status: 402 },
      )
    }
    return NextResponse.json(
      {
        ok: true,
        operation: operacion,
        creditos,
        regla: `gas:${operacion}`,
        gas_version: GAS_VERSION,
        saldo: consumo.saldo,
        duplicada: consumo.motivo === 'duplicada',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/credits/use error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
