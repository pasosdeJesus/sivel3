import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'
import { newKyselyPostgresql } from '@/.config/kysely.config'
import { saldoDe } from '@/lib/creditos'
import { isDocumenterWallet } from '@/lib/documenter'
import { pagarCompensacionDocumenter, pagarRecompensaCiudadana, regionDePrealerta } from '@/lib/fondosRegionales'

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

    // Recompensa en USDT del fondo regional o, si no hay saldo/llave, su
    // equivalente en créditos (VISION.md §3.1/§4/§5, R-#78). La referencia
    // idempotente evita pagar dos veces al reintentar el mismo puntaje.
    const regionId = await regionDePrealerta(db, preAlert)

    // Una alerta de documentador (R-#20) no tiene comprador: se revisa y se
    // compensa al documentador como prealerta (6 USDT), sin recompensa ciudadana.
    if (preAlert.origin === 'documenter') {
      const compensacion = await pagarCompensacionDocumenter(db, {
        preAlertId,
        documenterWallet: body.documenter_wallet,
        score: body.score,
        origen: 'prealerta',
        regionId,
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
        citizen_reward: '0 créditos',
        citizen_reward_credits: 0,
        note: 'Alerta de documentador: sin recompensa de ciudadano',
        documenter_compensation_usdt: compensacion.amount_usdt,
        documenter_compensation_credits: compensacion.credits,
        documenter_compensation_status: compensacion.estado,
      })
    }

    const citizenWallet = preAlert.buyer_wallet
    if (!citizenWallet) {
      return NextResponse.json(
        { error: 'Pre-alert has no buyer_wallet' },
        { status: 400 },
      )
    }

    const recompensa = await pagarRecompensaCiudadana(db, {
      preAlertId,
      score: body.score,
      wallet: citizenWallet,
      regionId,
    })
    const compensacion = await pagarCompensacionDocumenter(db, {
      preAlertId,
      documenterWallet: body.documenter_wallet,
      score: body.score,
      origen: 'alerta',
      regionId,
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

    const pagoEnUsdt = recompensa.estado === 'pagado'
    const citizenRewardCredits = pagoEnUsdt ? 0 : recompensa.credits
    return NextResponse.json({
      success: true,
      pre_alert_id: preAlertId,
      status: 'paid',
      score: body.score,
      citizen_reward: pagoEnUsdt
        ? `${recompensa.amount_usdt} USDT`
        : `${citizenRewardCredits} créditos`,
      citizen_reward_credits: citizenRewardCredits,
      citizen_reward_usdt: pagoEnUsdt ? recompensa.amount_usdt : 0,
      citizen_reward_tx: recompensa.tx_hash,
      citizen_reward_status: recompensa.estado,
      recompensa_duplicada: recompensa.duplicado,
      documenter_compensation_usdt: compensacion.amount_usdt,
      documenter_compensation_credits: compensacion.credits,
      documenter_compensation_status: compensacion.estado,
      saldo: await saldoDe(db, citizenWallet),
    })
  } catch (error) {
    console.error('POST /api/pre-alerts/[id]/score error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    )
  }
}
