import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { respuestaSinCreditos } from '@/lib/cobros'
import { consumirCambioDeFiltro } from '@/lib/filtros'
import { checkRateLimit, clientIp, rateLimitResponse } from '@/lib/rateLimit'
import { leerSesion } from '@/lib/sesion'

/**
 * `POST /api/cases/filtro` — cobra/cuenta un cambio de filtro del mapa (VISION.md §5, R-#17).
 *
 * La llama el cliente una vez por filtro **aplicado** (botón «Filtrar», no al teclear ni al
 * desplazar). Sin billetera: 5 por día y por IP (`402 cuota_filtro` con `requiere_billetera`).
 * Con billetera: `GAS.filtro` créditos (`402 creditos_insuficientes`). Si la tabla de cuota
 * no responde, se deja pasar (falla abierto, como la cuota de detalle).
 */
export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'cases-filtro', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const wallet = leerSesion(req)?.wallet ?? null
  const ip = clientIp(req)

  try {
    const db = newKyselyPostgresql()
    const resultado = await consumirCambioDeFiltro(db, { wallet, ip })

    if (!resultado.permitido) {
      if (resultado.code === 'cuota_filtro') {
        return NextResponse.json(
          {
            error:
              'Se agotaron los cambios de filtro gratis de hoy. Conecta tu billetera para seguir filtrando.',
            code: 'cuota_filtro',
            requiere_billetera: true,
          },
          { status: 402, headers: { 'Cache-Control': 'no-store' } },
        )
      }
      return NextResponse.json(
        respuestaSinCreditos(
          'creditos_insuficientes',
          resultado.creditos ?? 0,
          resultado.saldo ?? 0,
        ),
        { status: 402, headers: { 'Cache-Control': 'no-store' } },
      )
    }

    return NextResponse.json(
      {
        permitido: true,
        restantes: resultado.restantes ?? null,
        saldo: resultado.saldo ?? null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/cases/filtro error:', error)
    return NextResponse.json(
      { permitido: true, degradado: true },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
