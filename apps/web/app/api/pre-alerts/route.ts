import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'
import { MemoryNonceStore, sha256Hex, verifyAction } from '@pasosdejesus/m/auth/action'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { diasParaTomar, isDocumenterWallet } from '@/lib/documenter'
import { liberarBorradoresVencidos } from '@/lib/ventanaPrealerta'
import { liberarDraftsVencidos } from '@/lib/prealerts'

/** Nonces de las acciones firmadas por el documentador. */
const nonces = new MemoryNonceStore()

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'))
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20')))
    const departamento = url.searchParams.get('departamento')
    const municipio = url.searchParams.get('municipio')
    const wallet = url.searchParams.get('wallet')
    const buyer = url.searchParams.get('buyer')
    const takeable = url.searchParams.has('takeable')

    const offset = (page - 1) * limit

    const db = newKyselyPostgresql()
    await liberarDraftsVencidos(db)

    // Un borrador cuya ventana exclusiva venció ya está en el mercado (R-#72).
    await liberarBorradoresVencidos(db)

    let baseQuery = db
      .selectFrom('pre_alert')

    // takeable=1&wallet=addr → panel del documentador: prealertas `pending` cuyo
    // plazo de mercado venció y puede tomar sin pagarlas (R-#46, toma del
    // documentador). El ciudadano tiene prioridad mientras corre el plazo.
    // buyer=wallet → map: show pending (market) + user's reserved + own drafts
    // wallet=addr → dashboard: show buyer's alerts + the drafts they proposed
    if (takeable) {
      if (!wallet || !isDocumenterWallet(wallet)) {
        return NextResponse.json(
          { error: 'DOCUMENTER_ROLE required', code: 'no_documenter' },
          { status: 403 },
        )
      }
      const dias = diasParaTomar()
      baseQuery = baseQuery
        .where('status', '=', 'pending')
        .where(sql<boolean>`created_at <= now() - (${dias} * interval '1 day')`)
    } else if (buyer) {
      baseQuery = baseQuery.where((eb) =>
        eb.or([
          eb('status', '=', 'pending'),
          eb('buyer_wallet', 'ilike', buyer),
          eb.and([eb('status', '=', 'draft'), eb('publisher_wallet', 'ilike', buyer)]),
        ]),
      )
    } else if (wallet) {
      baseQuery = baseQuery.where((eb) =>
        eb.or([
          eb('buyer_wallet', 'ilike', wallet),
          eb.and([eb('status', '=', 'draft'), eb('publisher_wallet', 'ilike', wallet)]),
        ]),
      )
    } else {
      baseQuery = baseQuery.where('status', '=', 'pending')
    }

    if (departamento) {
      baseQuery = baseQuery.where(sql`json_data->>'departamento'`, '=', departamento)
    }
    if (municipio) {
      baseQuery = baseQuery.where(sql`json_data->>'municipio'`, '=', municipio)
    }

    const countResult = await baseQuery
      .select(sql<number>`count(*)`.as('total'))
      .executeTakeFirst()
    const total = Number(countResult?.total || 0)

    const preAlerts = await baseQuery
      .select([
        'id',
        'status',
        'buyer_wallet',
        'bought_at',
        'conversion_deadline',
        'score',
        'feedback',
        'citizen_notes',
        'source_urls',
        'source_summary',
        'created_at',
        'price_credits',
        'price_rule',
        sql<string>`priority_until`.as('priority_until'),
        'origin',
        sql<string>`json_data->>'titulo'`.as('titulo'),
        sql<string>`json_data->>'fecha'`.as('fecha'),
        sql<string>`json_data->>'departamento'`.as('departamento'),
        sql<string>`json_data->>'municipio'`.as('municipio'),
      ])
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute()

    // Antes de pagar sólo se ven la fecha y la ubicación (VISION.md §5, R-#72).
    // El título, las notas y el resumen del caso propuesto quedan para quien ya la
    // compró, para su tablero (`wallet=`) y para el documentador que la toma.
    const espectador = (buyer || wallet || '').toLowerCase()
    const preAlertsVisibles = espectador
      ? preAlerts.map((fila) => {
          const esComprador = fila.buyer_wallet?.toLowerCase() === espectador
          if (esComprador) return fila
          const { titulo, citizen_notes, source_summary, source_urls, ...resto } = fila
          return resto
        })
      : preAlerts.map((fila) => {
          const { titulo, citizen_notes, source_summary, source_urls, ...resto } = fila
          return resto
        })

    return NextResponse.json({
      pre_alerts: preAlertsVisibles,
      total,
      page,
      limit,
    })
  } catch (error) {
    console.error('GET /api/pre-alerts error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    )
  }
}

/**
 * `POST /api/pre-alerts` — borrador de prealerta creado por un documentador
 * desde el asistente de documentación (R-#20).
 *
 * El documentador firma `prealerta:{sha256(cuerpo)}:{timestamp}:{nonce}` con su
 * billetera; el cuerpo lleva los relatos propuestos por el modelo. La prealerta
 * nace como alerta en revisión (`converted`, `origin='documenter'`), fuera del
 * mercado, con el documentador como publisher y deduplicada por `event_hash`:
 * el mismo caso no se publica dos veces.
 */
export async function POST(req: NextRequest) {
  try {
    const cuerpo = await req.text()
    const wallet = (req.headers.get('x-documenter-address') || '').toLowerCase()
    const firma = req.headers.get('x-documenter-signature') || ''
    const timestamp = Number(req.headers.get('x-documenter-timestamp') || 0)
    const nonce = req.headers.get('x-documenter-nonce') || ''

    if (!wallet || !firma || !timestamp || nonce.length < 8) {
      return NextResponse.json({ error: 'Falta la firma del documentador', code: 'sin_firma' }, { status: 401 })
    }
    if (!isDocumenterWallet(wallet)) {
      return NextResponse.json(
        { error: 'DOCUMENTER_ROLE required', code: 'no_documenter' },
        { status: 403 },
      )
    }

    const verificacion = await verifyAction({
      prefix: 'prealerta',
      body: cuerpo,
      address: wallet,
      signature: firma,
      timestamp,
      nonce,
      nonces,
    })
    if (!verificacion.ok) {
      const motivos = {
        signature_expired: ['firma_vencida', 'Firma vencida'],
        nonce_reused: ['nonce_repetido', 'La acción ya se envió'],
        signature_invalid: ['firma_invalida', 'Firma inválida'],
      } as const
      const [code, mensaje] = motivos[verificacion.reason]
      return NextResponse.json({ error: mensaje, code }, { status: 401 })
    }

    let datos: any
    try {
      datos = JSON.parse(cuerpo)
    } catch {
      return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
    }

    const relatosBrutos = datos?.relatos
    const relatos = Array.isArray(relatosBrutos) ? relatosBrutos : relatosBrutos ? [relatosBrutos] : []
    if (relatos.length === 0) {
      return NextResponse.json(
        { error: 'Faltan los relatos del caso', code: 'sin_caso' },
        { status: 422 },
      )
    }

    const relato = (relatos[0] || {}) as Record<string, unknown>
    const titulo = String(datos?.titulo || relato.titulo || 'Prealerta del documentador')
    const jsonData = {
      ...relato,
      titulo,
      fecha: String(relato.fecha || ''),
      departamento: String(relato.departamento || ''),
      municipio: String(relato.municipio || ''),
      relatos,
      origen: 'asistente_documentador',
    }
    const fuente = datos?.fuente || {}
    const sourceUrls = Array.isArray(datos?.source_urls)
      ? datos.source_urls
      : fuente.url
        ? [String(fuente.url)]
        : []
    const sourceSummary =
      typeof datos?.source_summary === 'string' ? datos.source_summary : (relato.source_summary as string | undefined) ?? null

    const eventHash = `0x${sha256Hex(JSON.stringify({ titulo, relatos }))}`

    const db = newKyselyPostgresql()
    const inserted = await db
      .insertInto('pre_alert')
      .values({
        event_hash: eventHash,
        json_data: jsonData as any,
        // Una prealerta de documentador no pasa por el mercado: nace como alerta
        // en revisión (`converted`) y su pago sale del fondo de documentadores.
        status: 'converted',
        origin: 'documenter',
        publisher_wallet: wallet,
        source_urls: sourceUrls as any,
        source_summary: sourceSummary,
        converted_at: new Date() as any,
        created_at: new Date() as any,
        updated_at: new Date() as any,
      })
      .onConflict((oc) => oc.column('event_hash').doNothing())
      .returning(['id', 'status'])
      .executeTakeFirst()

    if (!inserted) {
      return NextResponse.json(
        { error: 'Ese caso ya tiene una prealerta', code: 'duplicada' },
        { status: 409 },
      )
    }

    return NextResponse.json(
      { id: inserted.id, status: inserted.status },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/pre-alerts error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
