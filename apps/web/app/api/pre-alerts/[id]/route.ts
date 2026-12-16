import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'
import { newKyselyPostgresql } from '@/.config/kysely.config'
import { liberarDraftsVencidos } from '@/lib/prealerts'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const preAlertId = parseInt(id)
    if (isNaN(preAlertId)) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })
    }

    const url = new URL(req.url)
    const wallet = url.searchParams.get('wallet')?.toLowerCase()

    const db = newKyselyPostgresql()
    await liberarDraftsVencidos(db)

    const preAlert = await db
      .selectFrom('pre_alert')
      .selectAll()
      .where('id', '=', preAlertId)
      .executeTakeFirst()

    if (!preAlert) {
      return NextResponse.json({ error: 'Pre-alert not found' }, { status: 404 })
    }

    const jsonData = preAlert.json_data as Record<string, unknown> | null

    // Un borrador sin pagar es privado: sólo lo ve quien lo propuso.
    const isPublisher =
      Boolean(wallet) && preAlert.publisher_wallet?.toLowerCase() === wallet
    if (preAlert.status === 'draft' && !isPublisher) {
      return NextResponse.json({ error: 'Pre-alert not found' }, { status: 404 })
    }

    // Pre-purchase view (wallet not buyer, or no wallet provided)
    const isBuyer = wallet && preAlert.buyer_wallet?.toLowerCase() === wallet

    if (!isBuyer) {
      // Antes de pagar sólo se ven la fecha y la ubicación (VISION.md §5, R-#72):
      // ni el título, ni el resumen, ni las fuentes — son parte del caso propuesto.
      return NextResponse.json({
        id: preAlert.id,
        status: preAlert.status,
        fecha: jsonData?.fecha,
        departamento: jsonData?.departamento,
        municipio: jsonData?.municipio,
        price_credits: preAlert.price_credits,
        price_rule: (preAlert as any).price_rule ?? null,
        priority_until: (preAlert as any).priority_until ?? null,
        can_purchase: preAlert.status === 'pending' || preAlert.status === 'draft',
      })
    }

    // Post-purchase view (citizen is buyer)
    return NextResponse.json({
      id: preAlert.id,
      json_data: jsonData,
      status: preAlert.status,
      bought_at: preAlert.bought_at,
      conversion_deadline: preAlert.conversion_deadline,
      citizen_notes: preAlert.citizen_notes,
      score: preAlert.score,
      feedback: preAlert.feedback,
      // Qué se cobró y con qué regla (auditoría de R-#72).
      price_credits: preAlert.price_credits,
      price_rule: (preAlert as any).price_rule,
      priority_until: (preAlert as any).priority_until ?? null,
    })
  } catch (error) {
    console.error('GET /api/pre-alerts/[id] error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    )
  }
}
