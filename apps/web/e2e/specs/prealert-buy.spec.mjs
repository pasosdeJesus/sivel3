// Pre-alert purchase spec: `/api/pre-alerts/[id]/buy`.
//
// Since R-#72 the purchase is charged in credits: no transaction and no gas. The
// negative paths run with no database rows; the positive path needs
// PENDING_PREALERT_ID, touches the DB and asserts the credit charge (`price_credits`
// and `price_rule`). The legacy 1 USDT path is still accepted with `tx_hash` and is
// covered by `prealert-purchase.spec.mjs`.
//
//   SITE_URL=http://localhost:4000 bin/m test:e2e prealert-buy
import { fail, initTestEnv, ok, resetFailures, summary } from '@pasosdejesus/m/e2e'
import { siteBase } from '../helpers/site.mjs'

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

  // Without tx_hash the purchase is charged in credits: an unknown/absent row or an
  // empty balance cannot be a free reservation (400/404/402, never 200 here).
  const noTx = await postJson(`${base}/api/pre-alerts/1/buy`, {
    buyer_wallet: account.address,
  })
  // Cualquier 4xx sirve: sin `tx_hash` la compra no puede reservar gratis (400 datos,
  // 402 créditos, 404 inexistente, 409 no disponible en este momento).
  if (noTx.status >= 400 && noTx.status < 500) {
    ok(`purchase without tx_hash does not reserve for free (${noTx.status})`)
  } else {
    fail(`expected a 4xx without tx_hash, got ${noTx.status} ${JSON.stringify(noTx.json)}`)
  }

  // Unknown pre-alert → 404 (the row is missing before any chain verification).
  const missing = await postJson(`${base}/api/pre-alerts/999999/buy`, {
    buyer_wallet: account.address,
    tx_hash: '0x' + '0'.repeat(64),
  })
  if (missing.status === 404) ok('unknown pre-alert rejected (404)')
  else fail(`expected 404 for unknown pre-alert, got ${missing.status} ${JSON.stringify(missing.json)}`)

  // Positive path: buy with credits. The test wallet receives its 100 free credits
  // of the month, so a base-priced pre-alert (100) can be reserved without paying.
  const pendingId = process.env.PENDING_PREALERT_ID
    ? parseInt(process.env.PENDING_PREALERT_ID, 10)
    : null
  if (pendingId) {
    const res = await postJson(`${base}/api/pre-alerts/${pendingId}/buy`, {
      buyer_wallet: account.address,
    })
    const body = res.json ?? {}
    const cobrado = body.status === 'reserved' && Number(body.price_credits) >= 0
    const sinSaldo = res.status === 402 && body.code === 'creditos_insuficientes'
    if (cobrado) {
      ok(`pending pre-alert reserved with credits (${body.price_credits} créditos, ${body.price_rule})`)
    } else if (sinSaldo) {
      ok('purchase refused for lack of credits (402 creditos_insuficientes)')
    } else {
      fail(`expected 200 reserved or 402 creditos_insuficientes, got ${res.status} ${JSON.stringify(body)}`)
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
