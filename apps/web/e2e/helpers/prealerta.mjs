// Buyer-signed conversion for the pre-alert e2e specs (R-#22).
// The backend verifies `convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce}` against the
// buyer wallet, so the spec must hash the exact body it sends.
import { createHash } from 'node:crypto'

// Signed credit purchase (R-#72): `comprar:{id}:{sha256(cuerpo)}:{ts}:{nonce}`.
export async function comprarFirmado(base, preAlertId, account) {
  const cuerpo = JSON.stringify({ buyer_wallet: account.address })
  const hash = createHash('sha256').update(cuerpo).digest('hex')
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = `e2e${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`
  const mensaje = `comprar:${preAlertId}:${hash}:${timestamp}:${nonce}`
  const signature = await account.signMessage({ message: mensaje })

  const res = await fetch(`${base}/api/pre-alerts/${preAlertId}/buy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-buyer-address': account.address,
      'x-buyer-signature': signature,
      'x-buyer-timestamp': String(timestamp),
      'x-buyer-nonce': nonce,
    },
    body: cuerpo,
    signal: AbortSignal.timeout(30000),
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* not JSON */
  }
  return { status: res.status, json }
}

export async function convertirFirmado(base, preAlertId, account, citizenNotes = 'e2e') {
  const cuerpo = JSON.stringify({
    pre_alert_id: preAlertId,
    buyer_wallet: account.address,
    citizen_notes: citizenNotes,
  })
  const hash = createHash('sha256').update(cuerpo).digest('hex')
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = `e2e${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`
  const mensaje = `convertir:${preAlertId}:${hash}:${timestamp}:${nonce}`
  const signature = await account.signMessage({ message: mensaje })

  const res = await fetch(`${base}/api/pre-alerts/convert`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-buyer-address': account.address,
      'x-buyer-signature': signature,
      'x-buyer-timestamp': String(timestamp),
      'x-buyer-nonce': nonce,
    },
    body: cuerpo,
    signal: AbortSignal.timeout(30000),
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* not JSON */
  }
  return { status: res.status, json }
}

export async function convertirSinFirma(base, preAlertId, buyerWallet) {
  const res = await fetch(`${base}/api/pre-alerts/convert`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pre_alert_id: preAlertId, buyer_wallet: buyerWallet }),
    signal: AbortSignal.timeout(30000),
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* not JSON */
  }
  return { status: res.status, json }
}
