import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { procesarColaFondoVictima } from '@/lib/fondos'

/**
 * `POST /api/victims/fund/process` — reintenta la fila de espera del Fondo de
 * Restauración (R-#18/R-#74). Requiere `x-credits-secret: $SIVEL3_CREDITS_SECRET`.
 */
export async function POST(req: NextRequest) {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  if (!secreto) {
    return NextResponse.json(
      { error: 'El fondo de restauración no está configurado', code: 'fondo_no_configurado' },
      { status: 503 },
    )
  }
  if (req.headers.get('x-credits-secret') !== secreto) {
    return NextResponse.json({ error: 'No autorizado', code: 'sin_permiso' }, { status: 401 })
  }

  try {
    const resultado = await procesarColaFondoVictima(newKyselyPostgresql())
    return NextResponse.json(resultado, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('POST /api/victims/fund/process error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
