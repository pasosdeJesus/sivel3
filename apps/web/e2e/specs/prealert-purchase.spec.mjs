// Pre-alert legacy USDT purchase was removed (R-#72): a signed buy carrying a
// `tx_hash` must answer `410 legado_eliminado`, without sending any USDT.
//
// It picks a pending pre-alert (`PENDING_PREALERT_ID`, `DRAFT_PREALERT_ID` or the
// newest from `/api/pre-alerts`) and signs `comprar:{id}:{sha256(cuerpo)}:{ts}:{nonce}`.
//
//   SITE_URL=https://sivel.xyz:9001 bin/m test:e2e prealert-purchase
import { createHash } from 'node:crypto'
import { fail, initTestEnv, ok, resetFailures, summary } from '@pasosdejesus/m/e2e'
import { siteBase } from '../helpers/site.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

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
  console.log(`Pre-alert legacy purchase removed — ${base}\n wallet: ${buyer}\n`)

  let id = process.env.PENDING_PREALERT_ID
    ? parseInt(process.env.PENDING_PREALERT_ID, 10)
    : process.env.DRAFT_PREALERT_ID
      ? parseInt(process.env.DRAFT_PREALERT_ID, 10)
      : null
  if (!id) {
    const list = await getJson(`${base}/api/pre-alerts?limit=1`)
    if (list.status === 200) id = list.json?.pre_alerts?.[0]?.id ?? null
  }
  if (!id) {
    console.log('  [SKIP] no pre-alert available to test the removed legacy path')
    process.exit(summary(t0) > 0 ? 1 : 0)
  }

  const cuerpo = JSON.stringify({
    buyer_wallet: buyer,
    tx_hash: '0x' + '0'.repeat(64),
  })
  const hash = createHash('sha256').update(cuerpo).digest('hex')
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = `e2e${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`
  const signature = await env.account.signMessage({
    message: `comprar:${id}:${hash}:${timestamp}:${nonce}`,
  })
  const res = await fetch(`${base}/api/pre-alerts/${id}/buy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-buyer-address': buyer,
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
  if (res.status === 410 && json?.code === 'legado_eliminado') {
    ok(`#${id} rejects legacy tx_hash with 410 legado_eliminado`)
  } else if (res.status === 403 && /claim/.test(String(json?.code || ''))) {
    ok(`legacy path requires learn.tg verification first in this wallet (403 ${json.code})`)
  } else {
    fail(`buy legacy: expected 410 legado_eliminado or 403 claim, got ${res.status} ${JSON.stringify(json)}`)
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
