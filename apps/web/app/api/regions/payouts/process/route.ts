import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import {
  procesarParticipacionesRegionalesPendientes,
  procesarPagosRegionalesPendientes,
} from '@/lib/fondosRegionales'

/**
 * `POST /api/regions/payouts/process` — reintenta recompensas ciudadanas y
 * compensaciones de documentadores pendientes de los fondos regionales (R-#78).
 * Requiere `x-credits-secret: $SIVEL3_CREDITS_SECRET`.
 */
export async function POST(req: NextRequest) {
  const secreto = process.env.SIVEL3_CREDITS_SECRET
  if (!secreto) {
    return NextResponse.json(
      { error: 'Los pagos regionales no están configurados', code: 'pagos_regionales_no_configurados' },
      { status: 503 },
    )
  }
  if (req.headers.get('x-credits-secret') !== secreto) {
    return NextResponse.json({ error: 'No autorizado', code: 'sin_permiso' }, { status: 401 })
  }

  try {
    const db = newKyselyPostgresql()
    const resultado = await procesarPagosRegionalesPendientes(db)
    const participaciones = await procesarParticipacionesRegionalesPendientes(db)
    return NextResponse.json({ ...resultado, participaciones }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('POST /api/regions/payouts/process error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
