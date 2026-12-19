// Smoke de la sesión de sitio (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2).
//
// Cubre el contrato HTTP de `/api/session` sin billetera ni firma real:
//   GET  /api/session            → 200 {autenticado:false} sin cookie, `no-store`
//   GET  /api/session?nonce=1    → 200 {nonce, domain, chainId}, nonce de un solo uso
//   POST /api/session            → 400 sin cuerpo JSON, 401 con SIWE inválido, nunca 500
//   DELETE /api/session          → 200 y borra la cookie (`Max-Age=0`)
//
// Y comprueba la matriz de requisitos en su lado seguro: comprar una prealerta que no
// existe **sin sesión** no se bloquea por reclamo (`https://gitlab.com/pasosdeJesus/m/-/work_items/78` §2.5).
// La firma EIP-191 del comprador se exige antes de buscar la prealerta, así que la
// petición sin firma termina en 401 `sin_firma` si la billetera está verificada en learn.tg, o en 403 de reclamo si no lo está.
//
//   SITE_URL=https://sivel.xyz:9001 make test-smoke
import { fail, ok, resetFailures, summary } from '@pasosdejesus/m/e2e'
import { siteBase } from '../helpers/site.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'
const CADENAS = [42220, 11142220]

async function pedir(url, init) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000), ...init })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* HTML o vacío */
  }
  return { status: res.status, json, headers: res.headers }
}

async function main() {
  const t0 = performance.now()
  resetFailures()
  const base = siteBase()
  console.log(`Sesión de sitio — ${base}\n`)

  // ── Estado anónimo ──
  const anonima = await pedir(`${base}/api/session`)
  if (anonima.status === 200 && anonima.json?.autenticado === false) {
    ok('GET /api/session sin cookie es anónima (200 autenticado:false)')
  } else {
    fail(`esperaba 200 anónima, llegó ${anonima.status} ${JSON.stringify(anonima.json)}`)
  }
  if ((anonima.headers.get('cache-control') || '').includes('no-store')) {
    ok('la respuesta no se cachea (no-store)')
  } else {
    fail('falta Cache-Control: no-store en /api/session')
  }

  // ── Nonce de un solo uso ──
  const primero = await pedir(`${base}/api/session?nonce=1`)
  const segundo = await pedir(`${base}/api/session?nonce=1`)
  if (
    primero.status === 200 &&
    typeof primero.json?.nonce === 'string' &&
    primero.json.nonce.length >= 8 &&
    typeof primero.json?.domain === 'string' &&
    primero.json.domain.length > 0
  ) {
    ok(`GET ?nonce=1 emite nonce y dominio (${primero.json.domain})`)
  } else {
    fail(`nonce/dominio inválidos: ${primero.status} ${JSON.stringify(primero.json)}`)
  }
  if (CADENAS.includes(Number(primero.json?.chainId))) {
    ok(`la cadena anunciada es una permitida (${primero.json.chainId})`)
  } else {
    fail(`chainId inesperado: ${primero.json?.chainId}`)
  }
  if (segundo.json?.nonce && segundo.json.nonce !== primero.json?.nonce) {
    ok('cada petición de nonce entrega uno distinto')
  } else {
    fail('el nonce se repitió entre dos peticiones')
  }

  // ── Errores del login, nunca 500 ──
  const sinJson = await pedir(`${base}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: 'esto no es json',
  })
  if (sinJson.status === 400 && sinJson.json?.code === 'json_invalido') {
    ok('POST sin JSON responde 400 json_invalido')
  } else {
    fail(`esperaba 400 json_invalido, llegó ${sinJson.status} ${JSON.stringify(sinJson.json)}`)
  }

  const sinDatos = await pedir(`${base}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
  if (sinDatos.status === 400 && sinDatos.json?.code === 'datos_invalidos') {
    ok('POST sin mensaje ni firma responde 400 datos_invalidos')
  } else {
    fail(`esperaba 400 datos_invalidos, llegó ${sinDatos.status}`)
  }

  const siweInvalido = await pedir(`${base}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'no es un mensaje SIWE', signature: '0xdeadbeef' }),
  })
  const codigoSiwe = String(siweInvalido.json?.code ?? '')
  if (siweInvalido.status === 401 && codigoSiwe.startsWith('siwe_')) {
    ok(`un SIWE inválido responde 401 ${codigoSiwe}`)
  } else {
    fail(`esperaba 401 siwe_*, llegó ${siweInvalido.status} ${codigoSiwe}`)
  }

  // ── Logout ──
  const salida = await pedir(`${base}/api/session`, { method: 'DELETE' })
  const cookie = salida.headers.get('set-cookie') || ''
  if (salida.status === 200 && /sivel3_sesion=;/.test(cookie) && /Max-Age=0/i.test(cookie)) {
    ok('DELETE /api/session borra la cookie (Max-Age=0)')
  } else {
    fail(`DELETE no borró la cookie: ${salida.status} "${cookie}"`)
  }

  // ── Matriz de requisitos: sin sesión, comprar no se bloquea por reclamo ──
  if (process.env.CHAIN_ID === '42220') {
    console.log('  (se omite la compra: producción)')
  } else {
    const compra = await pedir(`${base}/api/pre-alerts/999999/buy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buyer_wallet: WALLET }),
    })
    if (compra.status === 404) {
      ok('comprar sin sesión sigue su curso (404 de la prealerta inexistente, no 403 de reclamo)')
    } else if (compra.status === 401 && compra.json?.code === 'sin_firma') {
      ok('comprar sin sesión pasa la matriz y exige firma del comprador (401 sin_firma)')
    } else if (compra.status === 403) {
      ok(`comprar sin sesión pide identidad (403 ${compra.json?.code})`)
    } else {
      fail(`esperaba 404, 401 sin_firma o 403 de reclamo, llegó ${compra.status} ${JSON.stringify(compra.json)}`)
    }
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
