// Buyer-signed conversion for the pre-alert e2e specs (R-#22, R-#93).
// The backend verifies `convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce}` against the
// buyer wallet, so the spec must hash the exact body it sends. Since R-#93 the
// conversion only reserves and points to the case editor; the case is created
// (and the conversion charged) by `POST /api/casos` with a SIWE session cookie.
import { createHash } from 'node:crypto'
import { buildSiweMessage } from '@pasosdejesus/m/auth/siwe'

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

/** Inicia una sesión SIWE por API y devuelve la cookie `sivel3_sesion=...`. */
export async function iniciarSesionSiwe(base, account) {
  const resNonce = await fetch(`${base}/api/session?nonce=1`, {
    signal: AbortSignal.timeout(20000),
  })
  const nonceJson = await resNonce.json().catch(() => ({}))
  if (!resNonce.ok || !nonceJson?.nonce) {
    throw new Error(`GET /api/session?nonce=1 → ${resNonce.status} ${JSON.stringify(nonceJson)}`)
  }
  const message = buildSiweMessage({
    domain: nonceJson.domain,
    address: account.address,
    uri: new URL(base).origin,
    chainId: nonceJson.chainId,
    nonce: nonceJson.nonce,
    issuedAt: new Date().toISOString(),
  })
  const signature = await account.signMessage({ message })
  const res = await fetch(`${base}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, signature }),
    signal: AbortSignal.timeout(20000),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(`POST /api/session → ${res.status} ${JSON.stringify(json)}`)
  }
  const cookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean)
  const cookie = cookies
    .map((c) => c.split(';')[0])
    .find((c) => c.startsWith('sivel3_sesion='))
  if (!cookie) throw new Error('POST /api/session no entregó sivel3_sesion')
  return { cookie, sesion: json }
}

/** Crea el caso de una prealerta con la cookie de sesión (`POST /api/casos`). */
export async function crearCasoConSesion(base, prealertaId, cookie, caso = {}) {
  const fecha = new Date().toISOString().slice(0, 10)
  const res = await fetch(`${base}/api/casos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      prealertaId,
      caso: { fecha, memo: `Caso e2e de prealerta #${prealertaId}`, ...caso },
    }),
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
