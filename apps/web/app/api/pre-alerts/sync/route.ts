import { verifyMessage } from 'viem'
import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'
import { newKyselyPostgresql } from '@/.config/kysely.config'
import { liberarBorradoresVencidos } from '@/lib/ventanaPrealerta'
import { GAS } from '@/lib/precios'
import {
  PRECIO_AUTOR_REGLA,
  PRECIO_MERCADO_REGLA,
  fechaFinPrioridad,
  liberarDraftsVencidos,
} from '@/lib/prealerts'
import type { JsonValue } from '@/db/db.d.ts'

const AGENT_WALLET_ADDRESS =
  (process.env.AGENT_WALLET_ADDRESS || '').toLowerCase()
const SIGNATURE_WINDOW_MS = 5 * 60 * 1000 // ±5 minutes

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get('X-Agent-Signature')
    const timestamp = req.headers.get('X-Agent-Timestamp')

    if (!signature) {
      return NextResponse.json(
        { error: 'Missing X-Agent-Signature header' },
        { status: 401 },
      )
    }
    if (!timestamp) {
      return NextResponse.json(
        { error: 'Missing X-Agent-Timestamp header' },
        { status: 401 },
      )
    }

    // Verify timestamp is within window
    const ts = new Date(timestamp).getTime()
    if (Math.abs(Date.now() - ts) > SIGNATURE_WINDOW_MS) {
      return NextResponse.json(
        { error: 'Timestamp outside allowed window (±5 minutes)' },
        { status: 401 },
      )
    }

    const body = (await req.json()) as {
      event_hash: string
      json_data: Record<string, unknown>
      publisher_wallet: string
      citizen_wallet?: string
      source_urls: string[]
      source_summary?: string
    }

    if (!body.event_hash || !body.json_data || !body.publisher_wallet) {
      return NextResponse.json(
        { error: 'Missing required fields: event_hash, json_data, publisher_wallet' },
        { status: 400 },
      )
    }

    if (!body.source_urls || body.source_urls.length === 0) {
      return NextResponse.json(
        { error: 'source_urls must be non-empty' },
        { status: 400 },
      )
    }

    // Basic json_data validation (full schema validation with ajv pending)
    if (!body.json_data.hechos || !body.json_data.titulo) {
      return NextResponse.json(
        { error: 'json_data must include at least "hechos" and "titulo"' },
        { status: 400 },
      )
    }

    // Verify signature
    const message = `${body.event_hash}:${timestamp}`
    let valid: boolean
    try {
      valid = await verifyMessage({
        message,
        signature: signature as `0x${string}`,
        address: AGENT_WALLET_ADDRESS as `0x${string}`,
      })
    } catch {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    if (!valid) {
      console.warn('[pre-alerts/sync] Signature verification failed')
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 },
      )
    }

    // La billetera del ciudadano que propone es la dueña del borrador (y la
    // única que podrá pagarlo). Sin `citizen_wallet` la prealerta es automática
    // del agente y entra directo al mercado.
    if (body.citizen_wallet && !/^0x[0-9a-fA-F]{40}$/.test(body.citizen_wallet)) {
      return NextResponse.json(
        { error: 'citizen_wallet no es una dirección válida', code: 'billetera_invalida' },
        { status: 400 },
      )
    }
    const publicador = (body.citizen_wallet || body.publisher_wallet).toLowerCase()

    // Check for duplicate
    const db = newKyselyPostgresql()
    const existing = await db
      .selectFrom('pre_alert')
      .select('id')
      .where('event_hash', '=', body.event_hash)
      .executeTakeFirst()

    if (existing) {
      return NextResponse.json(
        {
          error: 'Duplicate event_hash',
          pre_alert_id: existing.id,
        },
        { status: 409 },
      )
    }

    // Dos caminos por el mismo canal firmado por el agente:
    //  - sin `citizen_wallet` es una prealerta automática: nace `pending` y entra
    //    al mercado (R-#46: visible a toda billetera; se compra con 60 créditos o la
    //    toma un documentador cuando lleva 30 días sin comprador);
    //  - con `citizen_wallet` es una propuesta de ciudadano: nace `draft`,
    //    invisible hasta que su dueño la adquiera por 20 créditos dentro de 24 h
    //    (o pase al mercado por 60), con cuota de 5 al día por billetera.
    const esBorrador = Boolean(body.citizen_wallet)
    const estado = esBorrador ? 'draft' : 'pending'
    const BORRADORES_POR_DIA = 5
    if (esBorrador) {
      const delDia = await db
        .selectFrom('pre_alert')
        .select(sql<string>`count(*)`.as('total'))
        .where('publisher_wallet', '=', publicador)
        .where('origin', '=', 'citizen')
        .where(sql<boolean>`created_at >= current_date`)
        .executeTakeFirst()
      if (Number(delDia?.total ?? 0) >= BORRADORES_POR_DIA) {
        return NextResponse.json(
          {
            error: `Máximo ${BORRADORES_POR_DIA} borradores por día`,
            code: 'cuota_borradores',
          },
          { status: 429, headers: { 'Retry-After': '3600' } },
        )
      }
    }

    // Los borradores cuya ventana de 24 h venció pasan al mercado (ya no se borran).
    await liberarDraftsVencidos(db)
    await liberarBorradoresVencidos(db)

    // Insert (json_data and source_urls stored as jsonb.
    // PostgresDialect + pg driver requires JSON columns as strings,
    // not raw JS objects. See sivel3agent generate-and-send.ts for the
    // agent side that sends this payload.)
    const result = await db
      .insertInto('pre_alert')
      .values({
        event_hash: body.event_hash,
        json_data: JSON.stringify(body.json_data) as unknown as JsonValue,
        status: estado,
        origin: esBorrador ? 'citizen' : 'agent',
        publisher_wallet: publicador,
        source_urls: JSON.stringify(body.source_urls) as unknown as JsonValue,
        source_summary: body.source_summary || null,
        exclusive_until: esBorrador
          ? (fechaFinPrioridad() as unknown as string)
          : null,
        price_credits: esBorrador ? GAS.prealerta_autor : GAS.prealerta_mercado,
        price_rule: esBorrador ? PRECIO_AUTOR_REGLA : PRECIO_MERCADO_REGLA,
        priority_until: (esBorrador ? fechaFinPrioridad() : null) as any,
      } as any)
      .returning('id')
      .executeTakeFirst()

    if (!result) {
      return NextResponse.json(
        { error: 'Failed to insert pre_alert' },
        { status: 500 },
      )
    }

    return NextResponse.json(
      {
        success: true,
        pre_alert_id: result.id,
        status: estado,
        event_hash: body.event_hash,
      },
      { status: 201 },
    )
  } catch (error) {
    console.error('POST /api/pre-alerts/sync error:', error)
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    )
  }
}
