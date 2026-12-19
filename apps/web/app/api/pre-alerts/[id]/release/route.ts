import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { VENTANA_FIRMA_S, nonceNuevo } from '@/lib/documenter'
import { GAS } from '@/lib/precios'
import {
  PRECIO_MERCADO_REGLA,
  liberarDraftsVencidos,
  liberarPrealerta,
} from '@/lib/prealerts'

/**
 * `POST /api/pre-alerts/:id/release` — el autor libera antes de 24 h su borrador
 * para que pase al mercado general (50 créditos). Firma EIP-191
 * `liberar:{id}:{timestamp}:{nonce}` con la billetera del autor.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const preAlertId = Number(id)
    if (!Number.isInteger(preAlertId) || preAlertId <= 0) {
      return NextResponse.json({ error: 'Invalid ID', code: 'datos_invalidos' }, { status: 400 })
    }

    const wallet = (req.headers.get('x-buyer-address') || '').toLowerCase()
    const firma = req.headers.get('x-buyer-signature') || ''
    const timestamp = Number(req.headers.get('x-buyer-timestamp') || 0)
    const nonce = req.headers.get('x-buyer-nonce') || ''
    if (!/^0x[0-9a-f]{40}$/.test(wallet) || !firma || !timestamp || nonce.length < 8) {
      return NextResponse.json({ error: 'Falta la firma del autor', code: 'sin_firma' }, { status: 401 })
    }
    if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > VENTANA_FIRMA_S) {
      return NextResponse.json({ error: 'Firma vencida', code: 'firma_vencida' }, { status: 401 })
    }

    let valida = false
    try {
      valida = await verifyMessage({
        address: wallet as `0x${string}`,
        message: `liberar:${preAlertId}:${timestamp}:${nonce}`,
        signature: firma as `0x${string}`,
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

    const db = newKyselyPostgresql()
    await liberarDraftsVencidos(db)
    const preAlert = await db
      .selectFrom('pre_alert')
      .select(['id', 'status', 'publisher_wallet'])
      .where('id', '=', preAlertId)
      .executeTakeFirst()
    if (!preAlert) {
      return NextResponse.json({ error: 'Pre-alert not found' }, { status: 404 })
    }
    if (preAlert.status !== 'draft') {
      return NextResponse.json(
        { error: `La prealerta no está en borrador (estado: ${preAlert.status})`, code: 'no_disponible' },
        { status: 409 },
      )
    }
    if ((preAlert.publisher_wallet || '').toLowerCase() !== wallet) {
      return NextResponse.json({ error: 'Sólo el autor puede liberar el borrador', code: 'no_autor' }, { status: 403 })
    }

    const liberada = await liberarPrealerta(db, preAlertId)
    if (!liberada) {
      return NextResponse.json(
        { error: 'La prealerta cambió de estado; recarga antes de liberarla', code: 'no_disponible' },
        { status: 409 },
      )
    }

    return NextResponse.json(
      {
        success: true,
        pre_alert_id: preAlertId,
        status: 'pending',
        price_credits: GAS.prealerta_mercado,
        price_rule: PRECIO_MERCADO_REGLA,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/pre-alerts/[id]/release error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
