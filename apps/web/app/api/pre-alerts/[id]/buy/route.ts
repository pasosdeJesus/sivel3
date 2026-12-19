import { createHash } from 'node:crypto'
import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'
import { verifyMessage } from 'viem'
import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cobrarOperacion } from '@/lib/cobros'
import { saldoDe } from '@/lib/creditos'
import { VENTANA_FIRMA_S, nonceNuevo } from '@/lib/documenter'
import { precioPrealerta } from '@/lib/precios'
import { exigirRequisito } from '@/lib/requisitos'
import { leerSesion } from '@/lib/sesion'
import { liberarBorradoresVencidos } from '@/lib/ventanaPrealerta'
import { liberarDraftsVencidos, prioridadVigente } from '@/lib/prealerts'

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

    const texto = await req.text()
    let body: {
      buyer_wallet?: string
      tx_hash?: string
    }
    try {
      body = JSON.parse(texto)
    } catch {
      return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
    }

    if (!body.buyer_wallet) {
      return NextResponse.json(
        { error: 'buyer_wallet is required' },
        { status: 400 },
      )
    }

    const wallet = body.buyer_wallet.toLowerCase()

    // Matriz de requisitos (https://gitlab.com/pasosdeJesus/m/-/work_items/78 §2.5): comprar
    // exige billetera y pasaporte consistente. Con sesión se aplica el token; sin sesión se
    // consulta el canal viejo y, si no alcanza, se degrada como hoy: no cambia quién compra.
    const sesion = leerSesion(req)
    if (sesion && sesion.wallet !== wallet) {
      return NextResponse.json(
        {
          error: 'The session belongs to another wallet',
          code: 'wallet_ajena',
        },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    const guardia = await exigirRequisito(req, 'prealerta:comprar', { wallet, sesion })
    if (!guardia.ok) return guardia.respuesta

    // La compra con créditos exige una firma EIP-191 del comprador (R-#72): el
    // borrador sólo se reserva con créditos firmados por quien paga.
    const firmante = (req.headers.get('x-buyer-address') || '').toLowerCase()
    const firma = req.headers.get('x-buyer-signature') || ''
    const timestamp = Number(req.headers.get('x-buyer-timestamp') || 0)
    const nonce = req.headers.get('x-buyer-nonce') || ''
    if (!firmante || !firma || !timestamp || nonce.length < 8) {
      return NextResponse.json(
        { error: 'Falta la firma del comprador', code: 'sin_firma' },
        { status: 401 },
      )
    }
    if (firmante !== wallet) {
      return NextResponse.json(
        { error: 'La firma no corresponde a buyer_wallet', code: 'billetera_distinta' },
        { status: 401 },
      )
    }
    if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > VENTANA_FIRMA_S) {
      return NextResponse.json({ error: 'Firma vencida', code: 'firma_vencida' }, { status: 401 })
    }
    const hashCuerpo = createHash('sha256').update(texto).digest('hex')
    const mensaje = `comprar:${preAlertId}:${hashCuerpo}:${timestamp}:${nonce}`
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
      return NextResponse.json({ error: 'Firma inválida', code: 'firma_invalida' }, { status: 401 })
    }
    if (!nonceNuevo(nonce)) {
      return NextResponse.json(
        { error: 'La acción ya se envió', code: 'nonce_repetido' },
        { status: 401 },
      )
    }
    const db = newKyselyPostgresql()
    await liberarDraftsVencidos(db)

    // La ventana exclusiva de la propuesta es de 24 h; al vencer, la compra cualquiera.
    await liberarBorradoresVencidos(db)

    const preAlert = await db
      .selectFrom('pre_alert')
      .select([
        'id',
        'status',
        'publisher_wallet',
        'created_at',
        sql<Date | null>`priority_until`.as('priority_until'),
      ])
      .where('id', '=', preAlertId)
      .executeTakeFirst()

    if (!preAlert) {
      console.warn(`[buy API #${preAlertId}] Pre-alert not found in DB`)
      return NextResponse.json({ error: 'Pre-alert not found' }, { status: 404 })
    }

    if (preAlert.status !== 'pending' && preAlert.status !== 'draft') {
      console.warn(
        `[buy API #${preAlertId}] Not available — status: ${preAlert.status}`,
      )
      return NextResponse.json(
        { error: `Pre-alert is not available for purchase (status: ${preAlert.status})` },
        { status: 409 },
      )
    }

    // Un borrador pertenece a quien lo propuso: sólo esa billetera puede comprarlo
    // primero. Mientras el agente no envíe la billetera del ciudadano, el publicador
    // es la billetera del agente y el borrador queda abierto al primero que pague.
    const agente = (process.env.AGENT_WALLET_ADDRESS || '').toLowerCase()
    const publicador = (preAlert.publisher_wallet || '').toLowerCase()
    if (
      preAlert.status === 'draft' &&
      publicador &&
      publicador !== agente &&
      publicador !== wallet
    ) {
      return NextResponse.json(
        { error: 'Ese borrador pertenece a otra billetera', code: 'borrador_ajeno' },
        { status: 403 },
      )
    }

    const esAutorPrioritario =
      preAlert.status === 'draft' && publicador === wallet && prioridadVigente(preAlert)

    if (body.tx_hash) {
      return NextResponse.json(
        {
          error: 'La compra de prealertas con USDT quedó retirada; se paga con créditos',
          code: 'legado_eliminado',
        },
        { status: 410 },
      )
    }

    const precio = precioPrealerta({ ambito: esAutorPrioritario ? 'autor' : 'mercado' })
    const priceCredits = precio.creditos
    const priceRule = precio.regla
    const txHash: string | null = null

    // La cuota gratuita se acredita antes de cobrar: una billetera nueva puede
    // comprar su primera prealerta sin pasar por la compra de créditos.
    if (priceCredits > 0) {
      const cobro = await cobrarOperacion(db, {
        wallet,
        creditos: priceCredits,
        motivo: 'prealerta',
        referencia: `prealerta:${preAlertId}`,
        regla: priceRule,
      })
      if (!cobro.ok) {
        return NextResponse.json(
          {
            error: 'No te quedan créditos para comprar esta prealerta',
            code: 'creditos_insuficientes',
            creditos: priceCredits,
            saldo: cobro.saldo,
          },
          { status: 402 },
        )
      }
    }

    const conversionDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    await db
      .updateTable('pre_alert')
      .set({
        status: 'reserved',
        buyer_wallet: wallet,
        bought_at: new Date() as unknown as string,
        conversion_deadline: conversionDeadline as unknown as string,
        tx_hash: txHash,
        price_credits: priceCredits,
        price_rule: priceRule,
        priority_until: null,
        updated_at: new Date() as unknown as string,
      } as any)
      .where('id', '=', preAlertId)
      .execute()

    return NextResponse.json({
      success: true,
      tx_hash: txHash,
      status: 'reserved',
      price_credits: priceCredits,
      price_rule: priceRule,
      saldo: await saldoDe(db, wallet),
      expires_at: conversionDeadline.toISOString(),
    })
  } catch (error) {
    console.error('POST /api/pre-alerts/[id]/buy error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    )
  }
}
