import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cobrarOperacion } from '@/lib/cobros'
import { VENTANA_FIRMA_S, nonceNuevo } from '@/lib/documenter'
import { precioConvertirPrealerta } from '@/lib/precios'
import { PRECIO_AUTOR_REGLA } from '@/lib/prealerts'

// `POST /api/pre-alerts/convert` cierra la compra: el comprador firma
// `convertir:{id}:{sha256(cuerpo)}:{timestamp}:{nonce}` y la prealerta pasa de
// `reserved` a `converted`. La firma evita que quien conozca la billetera del
// comprador pueda mover su prealerta.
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

    const origen = preAlert.price_rule === PRECIO_AUTOR_REGLA ? 'borrador' : 'mercado'
    const precio = precioConvertirPrealerta(origen)
    if (precio.creditos > 0) {
      const cobro = await cobrarOperacion(db, {
        wallet,
        creditos: precio.creditos,
        motivo: 'prealerta',
        referencia: `prealerta:convertir:${body.pre_alert_id}`,
        regla: precio.regla,
      })
      if (!cobro.ok) {
        return NextResponse.json(
          {
            error: `Necesitas ${precio.creditos} créditos para convertir esta prealerta en alerta`,
            code: 'creditos_insuficientes',
            creditos: precio.creditos,
            saldo: cobro.saldo,
          },
          { status: 402 },
        )
      }
    }

    // TODO: Store enriched_json in alert/case system when available
    // For now, update status to converted
    await db
      .updateTable('pre_alert')
      .set({
        status: 'converted',
        citizen_notes: body.citizen_notes?.slice(0, 5000) || null,
        converted_at: new Date() as unknown as string,
        updated_at: new Date() as unknown as string,
      })
      .where('id', '=', body.pre_alert_id)
      .execute()

    return NextResponse.json({
      success: true,
      alert_id: body.pre_alert_id,
      status: 'converted',
      conversion_cost: precio.creditos,
      conversion_rule: precio.regla,
    })
  } catch (error) {
    console.error('POST /api/pre-alerts/convert error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    )
  }
}
