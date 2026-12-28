import { NextRequest, NextResponse } from 'next/server'
import { sql } from 'kysely'
import { verifyMessage } from 'viem'
import { newKyselyPostgresql } from '@/.config/kysely.config'
import { diasParaTomar, isDocumenterWallet } from '@/lib/documenter'

// Un documentador toma una prealerta del mercado sin pagarla, pero sólo después
// de que haya pasado el plazo sin comprador (30 días por defecto). El ciudadano
// tiene prioridad mientras el plazo corre; al vencer, la prealerta no se pierde:
// el documentador la documenta y nace como alerta en revisión (`converted`,
// `origin='documenter'`), igual que las creadas desde el asistente (R-#20).
const SIGNATURE_WINDOW = 300 // 5 minutos anti-repetición

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const preAlertId = parseInt(id)
    if (isNaN(preAlertId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const body = (await req.json()) as {
      documenter_wallet?: string
      timestamp?: number
      signature?: string
    }

    if (!body.documenter_wallet || !body.timestamp || !body.signature) {
      return NextResponse.json(
        {
          error:
            'documenter_wallet, timestamp and signature are required (EIP-191 of tomar:id:timestamp)',
          code: 'sin_firma',
        },
        { status: 401 },
      )
    }

    const now = Math.floor(Date.now() / 1000)
    if (Math.abs(now - body.timestamp) > SIGNATURE_WINDOW) {
      return NextResponse.json({ error: 'Signature expired', code: 'firma_vencida' }, { status: 401 })
    }

    const message = `tomar:${preAlertId}:${body.timestamp}`
    let valida: boolean
    try {
      valida = await verifyMessage({
        address: body.documenter_wallet as `0x${string}`,
        message,
        signature: body.signature as `0x${string}`,
      })
    } catch {
      valida = false
    }
    if (!valida) {
      return NextResponse.json(
        { error: 'Signature does not match documenter_wallet', code: 'firma_invalida' },
        { status: 401 },
      )
    }

    const wallet = body.documenter_wallet.toLowerCase()
    if (!isDocumenterWallet(wallet)) {
      return NextResponse.json(
        { error: 'DOCUMENTER_ROLE required', code: 'no_documenter' },
        { status: 403 },
      )
    }

    const db = newKyselyPostgresql()
    const dias = diasParaTomar()

    const preAlert = await db
      .selectFrom('pre_alert')
      .select(['id', 'status', 'created_at'])
      .where('id', '=', preAlertId)
      .executeTakeFirst()

    if (!preAlert) {
      return NextResponse.json({ error: 'Pre-alert not found' }, { status: 404 })
    }

    if (preAlert.status !== 'pending') {
      return NextResponse.json(
        {
          error: `La prealerta no está en el mercado (estado: ${preAlert.status})`,
          code: 'no_disponible',
        },
        { status: 409 },
      )
    }

    const creada = preAlert.created_at ? new Date(preAlert.created_at).getTime() : Date.now()
    const disponibleEn = new Date(creada + dias * 24 * 60 * 60 * 1000)
    if (Date.now() < disponibleEn.getTime()) {
      return NextResponse.json(
        {
          error: `La prealerta lleva menos de ${dias} días en el mercado`,
          code: 'aun_en_mercado',
          available_at: disponibleEn.toISOString(),
        },
        { status: 409 },
      )
    }

    // Actualización condicional: dos documentadores no pueden tomarla a la vez
    // ni se toma una que se compró entre la lectura y la escritura.
    const tomada = await db
      .updateTable('pre_alert')
      .set({
        status: 'converted',
        origin: 'documenter',
        publisher_wallet: wallet,
        converted_at: new Date() as unknown as string,
        updated_at: new Date() as unknown as string,
      })
      .where('id', '=', preAlertId)
      .where('status', '=', 'pending')
      .where(
        sql<boolean>`created_at <= now() - (${dias} * interval '1 day')`,
      )
      .returning(['id', 'status'])
      .executeTakeFirst()

    if (!tomada) {
      return NextResponse.json(
        {
          error: 'La prealerta cambió de estado; recarga antes de tomarla',
          code: 'no_disponible',
        },
        { status: 409 },
      )
    }

    return NextResponse.json(
      {
        success: true,
        pre_alert_id: tomada.id,
        status: tomada.status,
        origin: 'documenter',
        taken_by: wallet,
        editor_url: `/casos/nuevo?prealerta=${tomada.id}`,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/pre-alerts/[id]/take error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
