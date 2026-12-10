import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'
import { newKyselyPostgresql } from '@/.config/kysely.config'
import { acreditar, saldoDe } from '@/lib/creditos'
import { isDocumenterWallet } from '@/lib/documenter'
import { recompensaCreditos } from '@/lib/precios'

const SIGNATURE_WINDOW = 300 // 5 minutes anti-replay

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
      score?: number
      feedback?: string
      documenter_wallet?: string
      timestamp?: number
      signature?: string
    }

    if (body.score == null || !body.documenter_wallet) {
      return NextResponse.json(
        { error: 'score and documenter_wallet are required' },
        { status: 400 },
      )
    }

    if (!body.feedback) {
      return NextResponse.json(
        { error: 'feedback is required' },
        { status: 400 },
      )
    }

    if (!body.timestamp || !body.signature) {
      return NextResponse.json(
        { error: 'timestamp and signature are required (EIP-191 of score:id:score:timestamp)' },
        { status: 401 },
      )
    }

    // Anti-replay: 5 minute window
    const now = Math.floor(Date.now() / 1000)
    if (Math.abs(now - body.timestamp) > SIGNATURE_WINDOW) {
      return NextResponse.json(
        { error: 'Signature expired' },
        { status: 401 },
      )
    }

    // Verify EIP-191 signature: documenter signed "score:{id}:{score}:{timestamp}"
    const message = `score:${preAlertId}:${body.score}:${body.timestamp}`
    let recovered: boolean
    try {
      recovered = await verifyMessage({
        address: body.documenter_wallet as `0x${string}`,
        message,
        signature: body.signature as `0x${string}`,
      })
    } catch {
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 },
      )
    }

    if (!recovered) {
      return NextResponse.json(
        { error: 'Signature does not match documenter_wallet' },
        { status: 401 },
      )
    }

    if (![0, 2, 3, 4, 5].includes(body.score)) {
      return NextResponse.json(
        { error: 'score must be 0 (reject) or 2-5' },
        { status: 400 },
      )
    }

    if (!isDocumenterWallet(body.documenter_wallet)) {
      return NextResponse.json(
        { error: 'DOCUMENTER_ROLE required' },
        { status: 403 },
      )
    }

    const db = newKyselyPostgresql()

    const preAlert = await db
      .selectFrom('pre_alert')
      .selectAll()
      .where('id', '=', preAlertId)
      .executeTakeFirst()

    if (!preAlert) {
      return NextResponse.json({ error: 'Pre-alert not found' }, { status: 404 })
    }

    if (preAlert.status !== 'converted') {
      return NextResponse.json(
        { error: `Pre-alert must be converted to score (status: ${preAlert.status})` },
        { status: 409 },
      )
    }

    if (body.score === 0) {
      // Rejection — no reward
      await db
        .updateTable('pre_alert')
        .set({
          status: 'rejected',
          score: 0,
          feedback: body.feedback,
          scored_by: body.documenter_wallet.toLowerCase(),
          scored_at: new Date() as unknown as string,
          updated_at: new Date() as unknown as string,
        })
        .where('id', '=', preAlertId)
        .execute()

      return NextResponse.json({
        success: true,
        pre_alert_id: preAlertId,
        status: 'rejected',
        score: 0,
        citizen_reward: '0 créditos',
        citizen_reward_credits: 0,
      })
    }

    if (preAlert.publisher_wallet?.toLowerCase() === body.documenter_wallet.toLowerCase()) {
      return NextResponse.json(
        { error: 'No puedes revisar tu propia prealerta', code: 'no_auto_revision' },
        { status: 403 },
      )
    }

    // Una alerta de documentador (R-#20) no tiene comprador: se revisa y se paga
    // desde el fondo de documentadores, no con créditos de recompensa.
    if (preAlert.origin === 'documenter') {
      await db
        .updateTable('pre_alert')
        .set({
          status: 'paid',
          score: body.score,
          feedback: body.feedback,
          scored_by: body.documenter_wallet.toLowerCase(),
          scored_at: new Date() as unknown as string,
          updated_at: new Date() as unknown as string,
        })
        .where('id', '=', preAlertId)
        .execute()

      return NextResponse.json({
        success: true,
        pre_alert_id: preAlertId,
        status: 'paid',
        score: body.score,
        citizen_reward: '0 créditos',
        citizen_reward_credits: 0,
        note: 'Alerta de documentador: sin recompensa de ciudadano',
      })
    }

    const citizenWallet = preAlert.buyer_wallet
    if (!citizenWallet) {
      return NextResponse.json(
        { error: 'Pre-alert has no buyer_wallet' },
        { status: 400 },
      )
    }

    // Recompensa en créditos: score × 100 (VISION.md §5, R-#72). No hay pago en
    // cadena ni toca RegionalDonationV2/RewardEscrow; la `referencia` hace que un
    // reintento del mismo puntaje no acredite dos veces.
    const creditos = recompensaCreditos(body.score)
    const recompensa = await acreditar(db, {
      wallet: citizenWallet,
      creditos,
      motivo: 'recompensa',
      referencia: `recompensa:prealerta:${preAlertId}`,
      regla: `recompensa:score:${body.score}`,
    })

    await db
      .updateTable('pre_alert')
      .set({
        status: 'paid',
        score: body.score,
        feedback: body.feedback,
        scored_by: body.documenter_wallet.toLowerCase(),
        scored_at: new Date() as unknown as string,
        updated_at: new Date() as unknown as string,
      })
      .where('id', '=', preAlertId)
      .execute()

    return NextResponse.json({
      success: true,
      pre_alert_id: preAlertId,
      status: 'paid',
      score: body.score,
      citizen_reward: `${creditos} créditos`,
      citizen_reward_credits: creditos,
      recompensa_duplicada: recompensa.duplicada,
      saldo: recompensa.duplicada ? await saldoDe(db, citizenWallet) : recompensa.saldo,
    })
  } catch (error) {
    console.error('POST /api/pre-alerts/[id]/score error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    )
  }
}
