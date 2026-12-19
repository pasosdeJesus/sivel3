import { createHash } from 'node:crypto'
import { sql } from 'kysely'
import { NextRequest, NextResponse } from 'next/server'
import { createPublicClient, http, parseAbi, verifyMessage } from 'viem'
import { celo, celoSepolia } from 'viem/chains'
import { newKyselyPostgresql } from '@/.config/kysely.config'
import { PREALERT_MARKET_ADDRESS, USDT_ADDRESS } from '@/lib/contractAddresses'
import { cobrarOperacion } from '@/lib/cobros'
import { saldoDe } from '@/lib/creditos'
import { VENTANA_FIRMA_S, nonceNuevo } from '@/lib/documenter'
import { precioPrealerta } from '@/lib/precios'
import { exigirRequisito } from '@/lib/requisitos'
import { leerSesion } from '@/lib/sesion'
import { liberarBorradoresVencidos } from '@/lib/ventanaPrealerta'
import { liberarDraftsVencidos, prioridadVigente } from '@/lib/prealerts'

const network = (process.env.NEXT_PUBLIC_NETWORK === 'celo' ? 'celo' : 'celoSepolia') as 'celo' | 'celoSepolia'
const viemChain = network === 'celo' ? celo : celoSepolia
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL!

const ERC20_ABI = parseAbi([
  'event Transfer(address indexed from, address indexed to, uint256 value)',
])

/**
 * Compra en USDT de 1 USDT fijo: **legado**, característica por eliminarse en las
 * fuentes. VISION.md §5 y R-#72 pasan la compra de prealertas a créditos con precio
 * variable; esta verificación sigue aceptando un `tx_hash` para no romper clientes
 * anteriores y la reserva queda marcada con `price_rule = 'prealerta:legacy_usdt'`.
 */
async function verifyPreAlertPurchase(
  txHash: string,
  expectedBuyer: string,
  expectedAmount: bigint,
): Promise<{ valid: boolean; preAlertId: number | null }> {
  try {
    const client = createPublicClient({ chain: viemChain, transport: http(RPC_URL) })
    const tx = await client.getTransaction({ hash: txHash as `0x${string}` })
    if (!tx) {
      console.warn(`[verifyPreAlert] Transaction not found on-chain: ${txHash}`)
      return { valid: false, preAlertId: null }
    }
    const receipt = await client.getTransactionReceipt({ hash: txHash as `0x${string}` })
    if (!receipt) {
      console.warn(`[verifyPreAlert] Receipt not found (tx not confirmed): ${txHash}`)
      return { valid: false, preAlertId: null }
    }

    // Extract preAlertId from calldata (last 32 bytes)
    const input = tx.input
    if (input.length < 136) {
      console.warn(`[verifyPreAlert] Calldata too short: ${input.length} bytes`)
      return { valid: false, preAlertId: null }
    }
    const preAlertIdHex = '0x' + input.slice(-64)
    const preAlertId = Number(BigInt(preAlertIdHex))

    // Find the Transfer event TO the PreAlertMarket contract (a transaction may carry other Transfer events, e.g. fee abstraction)
    const usdtAddress = USDT_ADDRESS.toLowerCase()
    const contractAddr = PREALERT_MARKET_ADDRESS.toLowerCase()
    const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
    const transferLog = receipt.logs.find(
      l => {
        if (l.address.toLowerCase() !== usdtAddress) return false
        if (l.topics[0] !== transferTopic) return false
        if (l.topics.length < 3) return false
        const to = `0x${l.topics[2]!.slice(26)}`.toLowerCase()
        return to === contractAddr
      },
    )
    if (!transferLog || transferLog.topics.length < 3) {
      console.warn(`[verifyPreAlert] USDT Transfer event not found in receipt logs`)
      return { valid: false, preAlertId: null }
    }

    const from = `0x${transferLog.topics[1]!.slice(26)}`.toLowerCase()
    const to = `0x${transferLog.topics[2]!.slice(26)}`.toLowerCase()
    const value = BigInt(transferLog.data)

    const valid =
      from === expectedBuyer.toLowerCase() &&
      to === contractAddr &&
      value === expectedAmount

    if (!valid) {
      console.warn(
        `[verifyPreAlert] Transfer mismatch: from=${from} (expected=${expectedBuyer.toLowerCase()}), to=${to} (expected=${contractAddr}), value=${value} (expected=${expectedAmount})`,
      )
    }

    return { valid, preAlertId: valid ? preAlertId : null }
  } catch (err) {
    console.error(`[verifyPreAlert] Exception:`, err)
    return { valid: false, preAlertId: null }
  }
}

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
    if (!body.tx_hash) {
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

    // El pago: créditos (VISION.md §5) o, como legado por eliminarse, un `tx_hash` de 1 USDT.
    let txHash: string | null = null
    let priceCredits = 0
    let priceRule: string

    if (body.tx_hash) {
      console.log(
        `[buy API #${preAlertId}] Legacy on-chain USDT purchase — tx ${body.tx_hash}`,
      )
      const price = 1_000_000n // 1 USDT (6 decimals)
      const verification = await verifyPreAlertPurchase(body.tx_hash, wallet, price)
      if (!verification.valid || verification.preAlertId !== preAlertId) {
        console.error(
          `[buy API #${preAlertId}] On-chain verification FAILED. valid=${verification.valid}, preAlertId=${verification.preAlertId}, expectedId=${preAlertId}`,
        )
        return NextResponse.json(
          {
            error:
              'On-chain verification failed — transfer does not match expected pre-alert purchase. The transaction may not be confirmed yet.',
            code: 'pago_invalido',
          },
          { status: 400 },
        )
      }

      // Un mismo pago no puede reservar dos prealertas.
      const pagoUsado = await db
        .selectFrom('pre_alert')
        .select('id')
        .where('tx_hash', '=', body.tx_hash)
        .executeTakeFirst()
      if (pagoUsado) {
        return NextResponse.json(
          { error: 'Ese pago ya se usó en otra prealerta', code: 'tx_repetida' },
          { status: 409 },
        )
      }

      txHash = body.tx_hash
      priceRule = 'prealerta:legacy_usdt'
    } else {
      const precio = precioPrealerta({ ambito: esAutorPrioritario ? 'autor' : 'mercado' })
      priceCredits = precio.creditos
      priceRule = precio.regla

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
