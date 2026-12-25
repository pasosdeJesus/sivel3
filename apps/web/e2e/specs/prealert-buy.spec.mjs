// Pre-alert purchase spec: `/api/pre-alerts/[id]/buy`.
//
// Since R-#72 the purchase is charged in credits: no transaction and no gas. The
// negative paths run with no database rows; the positive path needs
// PENDING_PREALERT_ID, touches the DB and asserts the credit charge (`price_credits`
// and `price_rule`). The legacy 1 USDT path was removed and answers `410 legado_eliminado`.
//
//   SITE_URL=http://localhost:4000 bin/m test:e2e prealert-buy
import { createHash } from 'node:crypto'
import { fail, initTestEnv, ok, resetFailures, summary } from '@pasosdejesus/m/e2e'
import { siteBase } from '../helpers/site.mjs'
import { comprarFirmado } from '../helpers/prealerta.mjs'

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

async function main() {
  const t0 = performance.now()
  resetFailures()

  const base = siteBase()
  const env = await initTestEnv()
  const account = env.account
  console.log(`Pre-alert buy — ${base}\n wallet: ${account.address}\n`)

  // Missing buyer_wallet → 400.
  const noBuyer = await postJson(`${base}/api/pre-alerts/1/buy`, {})
  if (noBuyer.status === 400) ok('missing buyer_wallet rejected (400)')
  else fail(`expected 400 without buyer_wallet, got ${noBuyer.status} ${JSON.stringify(noBuyer.json)}`)

  // Without tx_hash the purchase is charged in credits and requires the buyer signature.
  const noTx = await postJson(`${base}/api/pre-alerts/1/buy`, {
    buyer_wallet: account.address,
  })
  if (noTx.status === 401 && noTx.json?.code === 'sin_firma') {
    ok('credit purchase without buyer signature rejected (401 sin_firma)')
  } else if (
    noTx.status === 403 &&
    String(noTx.json?.code || '').includes('claims_stale')
  ) {
    ok(`unverified wallet rejected before signature check (403 ${noTx.json?.code})`)
  } else if (
    noTx.status === 403 &&
    String(noTx.json?.code || '').startsWith('missing_claim:')
  ) {
    ok(`wallet missing learn.tg claim (403 ${noTx.json?.code})`)
  } else {
    fail(`expected 401 sin_firma or 403 learn.tg claim without signature, got ${noTx.status} ${JSON.stringify(noTx.json)}`)
  }

  // Unknown pre-alert → 404 (the row is missing before any chain verification).
  // The signed request passes the signature gate, then stops at the missing row.
  const missingBody = JSON.stringify({
    buyer_wallet: account.address,
    tx_hash: '0x' + '0'.repeat(64),
  })
  const missingHash = createHash('sha256').update(missingBody).digest('hex')
  const missingTimestamp = Math.floor(Date.now() / 1000)
  const missingNonce = `e2e${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`
  const missingSignature = await account.signMessage({
    message: `comprar:999999:${missingHash}:${missingTimestamp}:${missingNonce}`,
  })
  const missingRes = await fetch(`${base}/api/pre-alerts/999999/buy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-buyer-address': account.address,
      'x-buyer-signature': missingSignature,
      'x-buyer-timestamp': String(missingTimestamp),
      'x-buyer-nonce': missingNonce,
    },
    body: missingBody,
    signal: AbortSignal.timeout(30000),
  })
  let missingJson = null
  try {
    missingJson = await missingRes.json()
  } catch {
    /* not JSON */
  }
  const missing = { status: missingRes.status, json: missingJson }
  if (missing.status === 404) ok('unknown pre-alert rejected (404)')
  else if (missing.status === 403 && /claim/.test(String(missing.json?.code || '')))
    ok(`unknown pre-alert stops at learn.tg verification (403 ${missing.json?.code})`)
  else fail(`expected 404 for unknown pre-alert, got ${missing.status} ${JSON.stringify(missing.json)}`)

  // Positive path: buy with credits. The test wallet receives its 100 free credits
  // of the month, so a market pre-alert (50) can be reserved without paying USDT.
  const pendingId = process.env.PENDING_PREALERT_ID
    ? parseInt(process.env.PENDING_PREALERT_ID, 10)
    : null
  if (pendingId) {
    const res = await comprarFirmado(base, pendingId, account)
    const body = res.json ?? {}
    const cobrado = body.status === 'reserved' && Number(body.price_credits) >= 0
    const sinSaldo = res.status === 402 && body.code === 'creditos_insuficientes'
    if (cobrado) {
      ok(`pending pre-alert reserved with credits (${body.price_credits} créditos, ${body.price_rule})`)
    } else if (sinSaldo) {
      ok('purchase refused for lack of credits (402 creditos_insuficientes)')
    } else if (res.status === 403 && /claim/.test(String(body.code || ''))) {
      ok(`purchase requires learn.tg verification (403 ${body.code})`)
    } else {
      fail(`expected 200 reserved, 402 creditos_insuficientes or 403 claim, got ${res.status} ${JSON.stringify(body)}`)
    }
  } else {
    console.log('  [SKIP] positive path — set PENDING_PREALERT_ID')
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
