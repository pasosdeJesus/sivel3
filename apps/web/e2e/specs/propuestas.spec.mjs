// Propuesta de ciudadano (R-#20/R-#22): URL de noticia o notas propias →
// borrador privado con 24 h de prioridad para el autor (análisis IA: 50 créditos).
//
// La billetera que firma puede ser cualquiera (la del spec):
//
//   SITE_URL=https://sivel.xyz:9001 TEST_PRIVATE_KEY="$(cat ~/.config/sivel3-e2e/documenter.key)" \
//     bin/m test:e2e propuestas
//
// CONSUME hasta 2 análisis (50 créditos cada uno, de los 100 gratis del mes), 2
// borradores (el límite es 5 por billetera y día) y usa el agente real (descarga
// + modelo) a través del sitio. El mismo caso ya propuesto responde `409
// duplicada` (con devolución de los 50 créditos), así que repetir la corrida no
// duplica. `PROPUESTA_URL` cambia el URL de prueba; se descarga una vez y luego se
// reutiliza el texto guardado.
import { createHash, randomUUID } from 'node:crypto'
import { initTestEnv } from '@pasosdejesus/m/e2e'
import { siteBase, ok, fail, summary } from '../helpers/site.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const env = await initTestEnv()
const CUENTA = env.account
const BASE = siteBase()
const URL_NOTICIA =
  process.env.PROPUESTA_URL ||
  'https://www.hrw.org/news/2026/12/03/syria-israeli-forces-kill-man-with-down-syndrome'

const TEXTO_NOTAS =
  'Apunten: una persona defensora recibió una llamada de amenaza desde el número 300 123 4567 ' +
  'y le pidieron abandonar la vereda. El hecho ocurrió en enero de 2026 en el municipio de Mocoa, Putumayo.'

const sha256 = (texto) => createHash('sha256').update(texto).digest('hex')

async function proponer(datos, opciones = {}) {
  const cuerpo = JSON.stringify(datos)
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = randomUUID()
  const cuenta = opciones.cuenta || CUENTA
  const mensaje = `propuesta:${sha256(cuerpo)}:${timestamp}:${nonce}`
  const signature = await cuenta.signMessage({ message: mensaje })
  const res = await fetch(`${BASE}/api/propuestas`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Citizen-Address': cuenta.address,
      'X-Citizen-Signature': signature,
      'X-Citizen-Timestamp': String(timestamp),
      'X-Citizen-Nonce': nonce,
    },
    body: cuerpo,
    signal: AbortSignal.timeout(180000),
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* no JSON */
  }
  return { status: res.status, json }
}

async function listar(busqueda) {
  const res = await fetch(`${BASE}/api/pre-alerts?${busqueda}`, {
    signal: AbortSignal.timeout(30000),
  })
  let json = null
  try {
    json = await res.json()
  } catch {
    /* no JSON */
  }
  return { status: res.status, json }
}

async function main() {
  const t0 = performance.now()
  console.log(`Propuestas de ciudadano — ${BASE}\n billetera: ${CUENTA.address}\n`)

  // 1. Sin firma no se acepta nada.
  const sinFirma = await fetch(`${BASE}/api/propuestas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texto: TEXTO_NOTAS }),
    signal: AbortSignal.timeout(30000),
  })
  if (sinFirma.status === 401) ok('propuesta sin firma → 401')
  else if (sinFirma.status === 404) fail('el sitio no tiene /api/propuestas (¿falta el despliegue?)')
  else fail(`sin firma: esperaba 401, recibí ${sinFirma.status}`)

  // 2. Una firma de otra billetera no vale.
  const otra = (await import('viem/accounts')).privateKeyToAccount(
    '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  )
  const cuerpoAjeno = JSON.stringify({ texto: TEXTO_NOTAS })
  const tsAjeno = Math.floor(Date.now() / 1000)
  const mensajeAjeno = `propuesta:${sha256(cuerpoAjeno)}:${tsAjeno}:${randomUUID()}`
  const resAjeno = await fetch(`${BASE}/api/propuestas`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Citizen-Address': CUENTA.address,
      'X-Citizen-Signature': await otra.signMessage({ message: mensajeAjeno }),
      'X-Citizen-Timestamp': String(tsAjeno),
      'X-Citizen-Nonce': randomUUID(),
    },
    body: cuerpoAjeno,
    signal: AbortSignal.timeout(30000),
  })
  if (resAjeno.status === 401) ok('firma de otra billetera → 401')
  else fail(`firma ajena: esperaba 401, recibí ${resAjeno.status}`)

  // 3. Entradas inválidas.
  const ambas = await proponer({ url: URL_NOTICIA, texto: TEXTO_NOTAS })
  if (ambas.status === 400) ok('URL y notas en la misma propuesta → 400')
  else fail(`URL y notas: esperaba 400, recibí ${ambas.status}`)

  const corta = await proponer({ texto: 'una nota muy corta' })
  if (corta.status === 422) ok('notas demasiado cortas → 422')
  else fail(`notas cortas: esperaba 422, recibí ${corta.status}`)

  // 4. Notas propias → borrador privado (idempotente: el mismo caso ya propuesto
  // responde `409 duplicada` con su id).
  const notas = await proponer({ texto: TEXTO_NOTAS })
  let idNotas = null
  let creadaNotas = false
  if (notas.status === 201 && notas.json?.pre_alert_id && notas.json?.status === 'draft') {
    idNotas = notas.json.pre_alert_id
    creadaNotas = true
    ok(`notas → borrador #${idNotas}`)
    const cobrado =
      Number(notas.json.analysis_cost) === 50 &&
      Number(notas.json.price_credits) === 0 &&
      notas.json.price_rule === 'prealerta:autor:0' &&
      Boolean(notas.json.priority_until)
    if (cobrado) ok('análisis cobrado: 50 créditos; autor adquiere por 0 y convierte por 10')
    else fail(`la respuesta no indica el cobro de 50 créditos y la prioridad: ${JSON.stringify(notas.json)}`)
    if (notas.json.payment === undefined) ok('sin pago en USDT')
    else fail('la respuesta todavía indica un pago USDT')
  } else if (notas.status === 402 && notas.json?.code === 'creditos_insuficientes') {
    fail('sin créditos para el análisis: 50 créditos requeridos')
  } else if (notas.status === 409 && notas.json?.code === 'duplicada' && notas.json?.pre_alert_id) {
    idNotas = notas.json.pre_alert_id
    ok(`notas → caso ya propuesto (#${idNotas}), sin duplicar`)
  } else {
    fail(`notas: esperaba 201 draft o 409 duplicada, recibí ${notas.status} ${notas.json?.code || ''}`)
  }

  // 5. URL de noticia → borrador privado.
  const url = await proponer({ url: URL_NOTICIA })
  let idUrl = null
  let creadaUrl = false
  if (url.status === 201 && url.json?.pre_alert_id && url.json?.status === 'draft') {
    idUrl = url.json.pre_alert_id
    creadaUrl = true
    ok(`URL → borrador #${idUrl}`)
  } else if (url.status === 402 && url.json?.code === 'creditos_insuficientes') {
    fail('sin créditos para el análisis: 50 créditos requeridos')
  } else if (url.status === 409 && url.json?.code === 'duplicada' && url.json?.pre_alert_id) {
    idUrl = url.json.pre_alert_id
    ok(`URL → caso ya propuesto (#${idUrl}), sin duplicar`)
  } else {
    fail(`URL: esperaba 201 draft o 409 duplicada, recibí ${url.status} ${url.json?.code || ''}`)
  }

  // 6. Los borradores creados por esta billetera se ven en ella y NO en el mercado
  // público. Un 409 puede apuntar a un duplicado de otra billetera: no se exige
  // que aparezca en el listado propio ni que esté ausente del mercado.
  const propios = [
    [idNotas, creadaNotas],
    [idUrl, creadaUrl],
  ].filter(([id]) => id)

  const propias = await listar(`wallet=${CUENTA.address}&limit=100`)
  if (propias.status === 200) {
    const ids = (propias.json?.pre_alerts || []).map((p) => p.id)
    for (const [id, creada] of propios) {
      if (ids.includes(id)) ok(`#${id} aparece en las prealertas de la billetera`)
      else if (creada) fail(`#${id} no aparece en las prealertas de la billetera`)
      else ok(`#${id} es un duplicado de otra billetera; no aparece en el listado propio`)
    }
  } else fail(`listado de la billetera: ${propias.status}`)

  const publico = await listar('limit=100')
  if (publico.status === 200) {
    const ids = (publico.json?.pre_alerts || []).map((p) => p.id)
    for (const [id, creada] of propios) {
      if (ids.includes(id) && creada) fail(`#${id} es visible en el mercado público sin pagar`)
      else if (ids.includes(id)) ok(`#${id} duplicado de otra billetera visible en el mercado`)
      else ok(`#${id} no está en el mercado público`)
    }
  } else fail(`listado público: ${publico.status}`)

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
