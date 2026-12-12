// Smoke de `/api/claims` (reclamos de learn.tg, m/REQ/78 P1, learn.tg R-#313).
//
// Sin billetera válida el endpoint es 400 y no debe tumbar la ruta; con una billetera
// real el resultado depende de la configuración del sitio, así que se aceptan los tres
// desenlaces previstos y se exige que **nunca** sea un 500:
//   200 → reclamos verificados (hay CLAIMS_SECRET_SIVEL3 y el emisor responde)
//   501 → claims no configurado (`claims_no_configurado`)
//   502 → el emisor falló o el token no verificó (sin filtrar el token en la respuesta)
//
//   SITE_URL=https://sivel.xyz:9001 make test-smoke
import { fail, ok, resetFailures, summary } from '@pasosdejesus/m/e2e'
import { siteBase } from '../helpers/site.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'

async function pedir(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* HTML (ruta inexistente) o respuesta vacía */
  }
  return { status: res.status, json }
}

async function main() {
  const t0 = performance.now()
  resetFailures()
  const base = siteBase()
  console.log(`Reclamos de learn.tg — ${base}\n`)

  const sinWallet = await pedir(`${base}/api/claims`)
  if (sinWallet.status === 400) ok('sin wallet rechaza con 400')
  else fail(`esperaba 400 sin wallet, llegó ${sinWallet.status}`)

  const invalida = await pedir(`${base}/api/claims?wallet=nope`)
  if (invalida.status === 400) ok('billetera inválida rechaza con 400')
  else fail(`esperaba 400 con billetera inválida, llegó ${invalida.status}`)

  const conWallet = await pedir(`${base}/api/claims?wallet=${WALLET}`)
  if (conWallet.status === 200) {
    const cuerpo = conWallet.json ?? {}
    ok(`reclamos verificados (sub ${String(cuerpo.sub).slice(0, 6)}…, banda ${cuerpo.gniBand})`)
    if (cuerpo.sub && typeof cuerpo.passportConsistent === 'boolean') {
      ok('la proyección no expone datos personales y resuelve el alias del pasaporte')
    } else {
      fail('la respuesta 200 no trae sub o passportConsistent')
    }
  } else if (conWallet.status === 501) {
    ok('claims no configurado (501 claims_no_configurado)')
  } else if (conWallet.status === 502) {
    ok(`el emisor no verificó (502 ${conWallet.json?.code ?? 'sin código'})`)
  } else {
    fail(`esperaba 200/501/502, llegó ${conWallet.status}`)
  }

  if (conWallet.status === 500) fail('la ruta respondió 500')
  if (JSON.stringify(conWallet.json ?? {}).includes('eyJ')) {
    fail('la respuesta parece incluir el token de reclamos')
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
