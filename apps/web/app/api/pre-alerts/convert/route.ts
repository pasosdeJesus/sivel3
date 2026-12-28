import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { VENTANA_FIRMA_S, nonceNuevo } from '@/lib/documenter'

// `POST /api/pre-alerts/convert` valida la compra y prepara la conversión, pero
// ya no crea la alerta sin caso (R-#93): exige pasar por el editor de casos.
// El comprador firma `convertir:{id}:{sha256(cuerpo)}:{timestamp}:{nonce}`; el
// caso, el cobro de la conversión y el cambio a `converted` ocurren al guardar
// en `POST /api/casos`, dentro de una sola transacción.
export async function POST(req: NextRequest) {
  try {
    const cuerpo = await req.text()

    let body: {
      pre_alert_id?: number
      buyer_wallet?: string
      citizen_notes?: string
    }
    try {
      body = JSON.parse(cuerpo)
    } catch {
      return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
    }

    if (!body.pre_alert_id || !body.buyer_wallet) {
      return NextResponse.json(
        { error: 'pre_alert_id and buyer_wallet are required' },
        { status: 400 },
      )
    }

    const wallet = (req.headers.get('x-buyer-address') || '').toLowerCase()
    const firma = req.headers.get('x-buyer-signature') || ''
    const timestamp = Number(req.headers.get('x-buyer-timestamp') || 0)
    const nonce = req.headers.get('x-buyer-nonce') || ''

    if (!wallet || !firma || !timestamp || nonce.length < 8) {
      return NextResponse.json(
        { error: 'Falta la firma del comprador', code: 'sin_firma' },
        { status: 401 },
      )
    }
    if (wallet !== body.buyer_wallet.toLowerCase()) {
      return NextResponse.json(
        { error: 'La firma no corresponde a buyer_wallet', code: 'billetera_distinta' },
        { status: 401 },
      )
    }
    if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > VENTANA_FIRMA_S) {
      return NextResponse.json({ error: 'Firma vencida', code: 'firma_vencida' }, { status: 401 })
    }
    if (!nonceNuevo(nonce)) {
      return NextResponse.json(
        { error: 'La acción ya se envió', code: 'nonce_repetido' },
        { status: 401 },
      )
    }

    const hashCuerpo = createHash('sha256').update(cuerpo).digest('hex')
    const mensaje = `convertir:${body.pre_alert_id}:${hashCuerpo}:${timestamp}:${nonce}`
    let valida = false
    try {
      valida = await verifyMessage({
        address: wallet as `0x${string}`,
        message: mensaje,
        signature: firma as `0x${string}`,
      })
    } catch {
      valida = false
    }
    if (!valida) {
      return NextResponse.json(
        { error: 'Firma inválida', code: 'firma_invalida' },
        { status: 401 },
      )
    }

    const db = newKyselyPostgresql()

    const preAlert = await db
      .selectFrom('pre_alert')
      .selectAll()
      .where('id', '=', body.pre_alert_id)
      .executeTakeFirst()

    if (!preAlert) {
      return NextResponse.json({ error: 'Pre-alert not found' }, { status: 404 })
    }

    if (preAlert.status !== 'reserved') {
      return NextResponse.json(
        { error: `Pre-alert must be reserved to convert (status: ${preAlert.status})` },
        { status: 409 },
      )
    }

    if (preAlert.buyer_wallet?.toLowerCase() !== wallet) {
      return NextResponse.json(
        { error: 'buyer_wallet does not match the pre-alert owner' },
        { status: 403 },
      )
    }

    if (preAlert.conversion_deadline && new Date(preAlert.conversion_deadline as unknown as string) < new Date()) {
      return NextResponse.json(
        { error: 'Conversion deadline has expired' },
        { status: 410 },
      )
    }

    // Guarda las notas ciudadanas y devuelve la ruta del editor; el estado sigue
    // `reserved` hasta que el caso se guarde con `POST /api/casos`.
    const notas =
      typeof body.citizen_notes === 'string'
        ? body.citizen_notes.slice(0, 5000)
        : undefined
    if (notas !== undefined) {
      await db
        .updateTable('pre_alert')
        .set({
          citizen_notes: notas,
          updated_at: new Date() as unknown as string,
        })
        .where('id', '=', body.pre_alert_id)
        .where('status', '=', 'reserved')
        .execute()
    }

    return NextResponse.json(
      {
        success: true,
        requires_editor: true,
        pre_alert_id: body.pre_alert_id,
        status: preAlert.status,
        editor_url: `/casos/nuevo?prealerta=${body.pre_alert_id}`,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/pre-alerts/convert error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    )
  }
}
