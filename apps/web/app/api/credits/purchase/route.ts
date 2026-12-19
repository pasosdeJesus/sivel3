import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { compraDeCreditosHabilitada } from '@/lib/compraCreditos'
import { acreditar } from '@/lib/creditos'
import {
  procesarColaFondoVictima,
  procesarDiezmosPendientes,
  registrarDiezmoCompra,
} from '@/lib/fondos'
import { registrarParticipacionRegionalCompra } from '@/lib/fondosRegionales'
import { identidadEnLearnTg } from '@/lib/learnTgPartner'
import { BANDAS_CORTES_VERSION, precioCredito100, reglaCompra, GAS_VERSION } from '@/lib/precios'
import { compraHabilitadaPara, cuerpoCompraBloqueada } from '@/lib/purchaseGate'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { creditosConPrecio, multiplicadorTier, precioConTier, tierDeWallet } from '@/lib/tiers'
import { verificarTransferenciaUSDT } from '@/lib/usdtTransfer'

/**
 * `POST /api/credits/purchase` — compra de créditos con USDT (R-#22 P2, R-#17).
 *
 * Cuerpo `{wallet, txHash}`. El pago va a la tesorería del proyecto
 * (`CREDITS_TREASURY_ADDRESS`); sin esa variable el endpoint responde `503` en vez de
 * inventar un destino. La verificación es en cadena y el libro mayor es idempotente por
 * `tx_hash`: reintentar la misma transacción no acredita dos veces.
 *
 * El precio del crédito depende de la **banda de ingreso** que publica learn.tg
 * (learn.tg R-#312/R-#313, VISION.md §5): el servidor consulta `/api/verify` con su llave
 * de socio y no recibe la banda del cliente. Solo compran billeteras verificadas en
 * learn.tg; sin verificación se responde `403 missing_claim:passport_consistent` antes de
 * verificar el pago. Si learn.tg no entrega una banda válida o la versión de cortes no es
 * la conocida, se falla cerrado con `503 banda_no_disponible`. El asiento guarda la regla
 * y `gas_version`.
 */
export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'credits-purchase', limit: 20, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const tesoreria = process.env.CREDITS_TREASURY_ADDRESS
  if (!tesoreria) {
    return NextResponse.json(
      {
        error: 'La compra de créditos no está configurada (CREDITS_TREASURY_ADDRESS)',
        code: 'tesoreria_no_configurada',
      },
      { status: 503 },
    )
  }

  let cuerpo: { wallet?: unknown; txHash?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }

  const wallet = typeof cuerpo.wallet === 'string' ? cuerpo.wallet.toLowerCase() : ''
  const txHash = typeof cuerpo.txHash === 'string' ? cuerpo.txHash.trim() : ''
  if (!/^0x[0-9a-f]{40}$/.test(wallet) || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
    return NextResponse.json(
      { error: 'Faltan la billetera o el hash de la transacción', code: 'datos_invalidos' },
      { status: 400 },
    )
  }

  const habilitada =
    compraDeCreditosHabilitada(wallet) || compraHabilitadaPara(wallet)
  if (!habilitada) {
    // Compra oculta (decisión 2026-12-14): sólo billeteras de prueba en TEST_BUY_CREDITS
    // (o en la lista blanca opcional SIVEL3_PURCHASE_WALLETS).
    if (process.env.SIVEL3_PURCHASE_WALLETS !== undefined) {
      return NextResponse.json(cuerpoCompraBloqueada(), { status: 403 })
    }
    return NextResponse.json(
      { error: 'La compra de créditos no está disponible.', code: 'compra_no_disponible' },
      { status: 404 },
    )
  }

  // Solo billeteras verificadas en learn.tg con banda de ingreso válida pueden comprar.
  // La banda la resuelve el servidor con su llave de socio, no el cliente. Sin verificación
  // no hay compra; si learn.tg no entrega banda o cambió la versión de cortes, se falla
  // cerrado antes de verificar el pago en cadena.
  const identidad = await identidadEnLearnTg(wallet)
  if (!identidad.verificado) {
    return NextResponse.json(
      {
        error: 'Verifica tu identidad en learn.tg para comprar créditos',
        code: 'missing_claim:passport_consistent',
      },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  const banda = identidad.banda
  const bandCutsVersion = identidad.bandCutsVersion
  if (!banda || bandCutsVersion !== BANDAS_CORTES_VERSION) {
    return NextResponse.json(
      {
        error: 'learn.tg no publicó una banda de ingreso válida para esta billetera',
        code: 'banda_no_disponible',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const db = newKyselyPostgresql()
  // El nivel profesional (R-#88) lo asigna el servidor; un cliente que declare
  // rol o país en el cuerpo es ignorado.
  const tier = await tierDeWallet(db, wallet)
  const precioBase = precioCredito100(banda, bandCutsVersion, identidad.promedioBanda)
  const precio100 = precioConTier(precioBase, tier)

  const pago = await verificarTransferenciaUSDT(txHash, {
    hacia: tesoreria,
    desde: wallet,
    minimoUSDT: 0.01,
  })
  if (!pago.ok) {
    return NextResponse.json(
      { error: 'No se encontró un pago USDT válido', code: pago.motivo ?? 'pago_invalido' },
      { status: 422 },
    )
  }

  const creditos = creditosConPrecio(pago.monto ?? 0, precio100)
  if (creditos <= 0) {
    return NextResponse.json({ error: 'El pago no alcanza un crédito', code: 'pago_minimo' }, { status: 422 })
  }
  const regla = reglaCompra(banda, bandCutsVersion, tier)

  try {
    const resultado = await acreditar(db, {
      wallet,
      creditos,
      motivo: 'compra',
      referencia: txHash.toLowerCase(),
      regla,
      gasVersion: GAS_VERSION,
      montoUSDT: pago.monto ?? 0,
    })

    // Diezmo unificado (R-#18/R-#19, VISION.md §5): 10% a la billetera de
    // iglesias de learn.tg y 10% al Fondo de Restauración. Nunca bloquea la
    // compra: los pendientes quedan auditados en `tithe_transfer`.
    try {
      await registrarDiezmoCompra(db, {
        txHash: txHash.toLowerCase(),
        montoUSDT: pago.monto ?? 0,
      })
      await procesarDiezmosPendientes(db)
      await procesarColaFondoVictima(db)
    } catch (fondoError) {
      console.error('POST /api/credits/purchase diezmo/fondo error:', fondoError)
    }

    // Participación del 30 % de la compra a los fondos regionales (R-#78,
    // VISION.md §5), idempotente por transacción y no bloqueante.
    try {
      await registrarParticipacionRegionalCompra(db, {
        txHash: txHash.toLowerCase(),
        montoUSDT: pago.monto ?? 0,
      })
    } catch (shareError) {
      console.error('POST /api/credits/purchase participación regional error:', shareError)
    }

    return NextResponse.json(
      {
        wallet,
        creditos,
        regla,
        gniBand: banda,
        bandCutsVersion,
        tier,
        multiplicador: multiplicadorTier(tier),
        precio_100_usdt: precio100,
        duplicada: resultado.duplicada,
        saldo: resultado.saldo,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('POST /api/credits/purchase error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
