// lib/buyPreAlert.ts
//
// Compra de una prealerta con créditos (VISION.md §5, R-#72): ya no hay
// transferencia USDT ni gas. El backend cobra los créditos de la billetera
// compradora, guarda `price_credits`/`price_rule` y responde 402 cuando no alcanza.
// La compra en USDT de 1 USDT queda como legado en el API (requiere `tx_hash`).

import { avisarCreditos } from '@/lib/creditosEventos'
import { debugLog, logger } from '@/lib/debug'

const tS = {
  en: {
    verifying: 'Charging credits…',
    success: 'Pre-alert purchased! You have 7 days to convert it.',
    error: 'Purchase failed',
    insufficientCredits: 'Not enough credits for this operation.',
    needsPassport: 'Verify your identity on learn.tg to buy pre-alerts.',
    otherWallet: 'The session belongs to another wallet. Sign in with the buying wallet.',
    network: 'Network error',
  },
  es: {
    verifying: 'Cobrando créditos…',
    success: '¡Pre-alerta comprada! Tienes 7 días para convertirla.',
    error: 'Compra fallida',
    insufficientCredits: 'No te quedan créditos para esta operación.',
    needsPassport: 'Verifica tu identidad en learn.tg para comprar prealertas.',
    otherWallet: 'La sesión es de otra billetera. Entra con la billetera que compra.',
    network: 'Error de red',
  },
}

export interface BuyPreAlertResult {
  priceCredits: number
  saldo: number
}

/**
 * Compra (reserva) una prealerta cobrando sus créditos. Necesita la billetera
 * compradora, no el proveedor EIP-1193: el cobro es un asiento en el libro mayor.
 */
export async function buyPreAlert(
  preAlertId: number,
  effectiveAddress: `0x${string}`,
  locale: string = 'en',
): Promise<BuyPreAlertResult> {
  const t = (k: keyof typeof tS.en) => (tS[locale as keyof typeof tS]?.[k] || tS.en[k]) as string

  logger.info(`[buyPreAlert #${preAlertId}] ${t('verifying')}`, 'buyPreAlert')

  let res: Response
  try {
    res = await fetch(`/api/pre-alerts/${preAlertId}/buy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buyer_wallet: effectiveAddress }),
    })
  } catch (e) {
    debugLog(`buyPreAlert #${preAlertId} network error`, { error: String(e) })
    throw new Error(t('network'))
  }

  const body = await res.json().catch(() => ({}) as Record<string, unknown>)

  if (res.status === 402) {
    debugLog(`buyPreAlert #${preAlertId} sin créditos`, body)
    throw new Error(t('insufficientCredits'))
  }
  const codigo = String((body as { code?: unknown }).code ?? '')
  if (res.status === 403 && codigo.startsWith('missing_claim:')) {
    debugLog(`buyPreAlert #${preAlertId} falta un reclamo`, body)
    throw new Error(t('needsPassport'))
  }
  if (res.status === 403 && codigo === 'wallet_ajena') {
    debugLog(`buyPreAlert #${preAlertId} sesión de otra billetera`, body)
    throw new Error(t('otherWallet'))
  }
  if (!res.ok) {
    debugLog(`buyPreAlert #${preAlertId} FAILED`, { status: res.status, body })
    throw new Error(String((body as any).error || t('error')))
  }

  avisarCreditos()
  const priceCredits = Number((body as any).price_credits ?? 0)
  const saldo = Number((body as any).saldo ?? 0)
  logger.info(
    `[buyPreAlert #${preAlertId}] ${t('success')} — ${priceCredits} créditos, saldo ${saldo}`,
    'buyPreAlert',
  )
  return { priceCredits, saldo }
}
