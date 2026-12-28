// Pre-alert lifecycle spec: pending → reserved → converted → rejected, over the
// API only (buying with credits, no on-chain tx, no DB rows created here).
//
// It is self-contained: it picks a `pending` pre-alert (env `PENDING_PREALERT_ID`
// or the newest from `/api/pre-alerts`), reserves it with the signed credit
// purchase (`comprar:{id}:{sha256(cuerpo)}:{ts}:{nonce}`), calls the signed
// conversion (which only reserves and points to the editor), creates the case
// through `POST /api/casos` with a SIWE session (that charges the conversion and
// moves the pre-alert to `converted`), and scores it 0 as the documenter (the
// wallet must be listed in the server's `DOCUMENTER_WALLETS`; score 0 does not
// move funds).
//
// It CONSUMES one pending pre-alert and 50 credits (plus conversion) per
// run (ends `rejected`); re-run it with a fresh pre-alert, or seed one with
// `node scripts/e2e/seed-pre-alerts.mjs`.
//
//   SITE_URL=http://localhost:4000 bin/m test:e2e prealert-lifecycle
import { fail, initTestEnv, ok, resetFailures, summary } from '@pasosdejesus/m/e2e'
import { siteBase } from '../helpers/site.mjs'
import {
  comprarFirmado,
  convertirFirmado,
  crearCasoConSesion,
  iniciarSesionSiwe,
} from '../helpers/prealerta.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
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

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* not JSON */
  }
  return { status: res.status, json }
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const base = siteBase()
  const env = await initTestEnv()
  const buyer = env.account.address
  console.log(`Pre-alert lifecycle — ${base}\n wallet: ${buyer}\n`)

  // 1. Pick a pending pre-alert.
  let id = process.env.PENDING_PREALERT_ID ? parseInt(process.env.PENDING_PREALERT_ID, 10) : null
  if (id) {
    ok(`using PENDING_PREALERT_ID=${id}`)
  } else {
    const list = await getJson(`${base}/api/pre-alerts?limit=1`)
    if (list.status !== 200) {
      fail(`GET /api/pre-alerts → ${list.status} (cannot pick a pending pre-alert)`)
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const first = list.json?.pre_alerts?.[0]
    if (first?.id) {
      id = first.id
      ok(`picked pending pre-alert #${id}`)
    }
  }
  if (!id) {
    fail('no pending pre-alert to run the lifecycle on (market empty?)')
    process.exit(summary(t0) > 0 ? 1 : 0)
  }

  // 2. Without tx_hash and signature there is no free reservation.
  const sinPago = await postJson(`${base}/api/pre-alerts/${id}/buy`, { buyer_wallet: buyer })
  if (sinPago.status === 401 && sinPago.json?.code === 'sin_firma') {
    ok(`#${id} is not reserved without a buyer signature (401 sin_firma)`)
  } else if (sinPago.status === 403 && /claim/.test(String(sinPago.json?.code || ''))) {
    ok(`#${id} requires learn.tg verification before signature (403 ${sinPago.json.code}); skipping positive lifecycle in this wallet`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  } else {
    fail(`reserve without signature: expected 401 sin_firma or 403 claim, got ${sinPago.status} ${JSON.stringify(sinPago.json)}`)
  }

  // 3. Reserve with credits (signed by the buyer; needs balance, free monthly
  // credits cover a market pre-alert of 50 plus 20 to convert).
  const buy = await comprarFirmado(base, id, env.account)
  if (buy.status === 200 && buy.json?.status === 'reserved') {
    ok(`#${id} reserved (${buy.json.price_credits} créditos, ${buy.json.price_rule})`)
  } else if (buy.status === 402 && buy.json?.code === 'creditos_insuficientes') {
    ok(`#${id} not reserved for lack of credits (402 creditos_insuficientes)`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  } else if (buy.status === 403 && /claim/.test(String(buy.json?.code || ''))) {
    ok(`#${id} requires learn.tg verification (403 ${buy.json.code}); skipping rest of lifecycle in this wallet`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  } else {
    fail(`reserve: expected 200 {status:"reserved"}, got ${buy.status} ${JSON.stringify(buy.json)}`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  }

  // 4. Conversion request signed by the buyer: reserves and points to the editor.
  const conv = await convertirFirmado(base, id, env.account, 'e2e lifecycle')
  if (
    conv.status === 200 &&
    conv.json?.status === 'reserved' &&
    conv.json?.requires_editor === true &&
    conv.json?.editor_url === `/casos/nuevo?prealerta=${id}`
  ) {
    ok(`#${id} ready for the editor (status reserved)`)
  } else {
    fail(
      `convert: expected 200 {status:"reserved", requires_editor:true}, got ${conv.status} ${JSON.stringify(conv.json)}`,
    )
  }

  // 4b. Create the case with a SIWE session: charges the conversion and turns
  // the pre-alert into a `converted` alert.
  let sesion
  try {
    sesion = await iniciarSesionSiwe(base, env.account)
  } catch (error) {
    fail(`sesión SIWE: ${error?.message || error}`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  }
  const caso = await crearCasoConSesion(base, id, sesion.cookie)
  if (
    caso.status === 201 &&
    caso.json?.ok === true &&
    Number.isInteger(caso.json?.casoId) &&
    caso.json?.prealerta?.status === 'converted'
  ) {
    ok(`#${id} converted into case #${caso.json.casoId}`)
  } else {
    fail(
      `POST /api/casos: expected 201 {prealerta.status:"converted"}, got ${caso.status} ${JSON.stringify(caso.json)}`,
    )
    process.exit(summary(t0) > 0 ? 1 : 0)
  }

  // 5. Score 0 (rejection) as documenter (needs DOCUMENTER_WALLETS on the server).
  const ts = Math.floor(Date.now() / 1000)
  const signature = await env.account.signMessage({ message: `score:${id}:0:${ts}` })
  const sc = await postJson(`${base}/api/pre-alerts/${id}/score`, {
    score: 0,
    feedback: 'e2e lifecycle rejection',
    documenter_wallet: buyer,
    timestamp: ts,
    signature,
  })
  if (sc.status === 200 && sc.json?.status === 'rejected') ok(`#${id} rejected (score 0)`)
  else fail(`score: expected 200 {status:"rejected"}, got ${sc.status} ${JSON.stringify(sc.json)}`)

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
