// Toma del documentador (R-#46): una prealerta que lleva el plazo de mercado sin
// comprador se toma SIN pagar y queda como alerta en revisión del documentador.
//
// La billetera del spec debe estar en el `DOCUMENTER_WALLETS` del servidor:
//
//   SITE_URL=https://sivel.xyz:9001 \
//   TEST_PRIVATE_KEY="$(cat ~/.config/sivel3-e2e/documenter.key)" \
//     bin/m test:e2e prealert-take
//
// CONSUME una prealerta del mercado por corrida (queda `paid` tras crear el
// pre-caso en el editor): usa `TAKEABLE_PREALERT_ID` para elegir otra, o vuelve
// a correrlo cuando haya más.
// El plazo se ajusta en el servidor con `PREALERT_TAKE_AFTER_DAYS` (30 por omisión).
import { privateKeyToAccount } from 'viem/accounts'
import { initTestEnv } from '@pasosdejesus/m/e2e'
import { siteBase, ok, fail, summary } from '../helpers/site.mjs'
import { crearCasoConSesion, iniciarSesionSiwe } from '../helpers/prealerta.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

// Segunda cuenta de prueba (Hardhat #0) para el camino negativo: no es documentadora.
const OTRA = privateKeyToAccount(
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
)

const env = await initTestEnv()
const CUENTA = env.account
const BASE = siteBase()
const DIAS = Number(process.env.PREALERT_TAKE_AFTER_DAYS || 30)

async function tomar(preAlertId, cuenta) {
  const timestamp = Math.floor(Date.now() / 1000)
  const signature = await cuenta.signMessage({ message: `tomar:${preAlertId}:${timestamp}` })
  const res = await fetch(`${BASE}/api/pre-alerts/${preAlertId}/take`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documenter_wallet: cuenta.address,
      timestamp,
      signature,
    }),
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

async function mercado(wallet) {
  const res = await fetch(
    `${BASE}/api/pre-alerts?takeable=1&limit=100${wallet ? `&wallet=${wallet}` : ''}`,
    { signal: AbortSignal.timeout(30000) },
  )
  let json = null
  try {
    json = await res.json()
  } catch {
    /* no JSON */
  }
  return { status: res.status, json }
}

async function mercadoAbierto() {
  const res = await fetch(`${BASE}/api/pre-alerts?limit=100`, {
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
  console.log(`Toma del documentador — ${BASE}\n documentador: ${CUENTA.address}\n`)

  // 1. Sin firma no se toma nada.
  const sinFirma = await fetch(`${BASE}/api/pre-alerts/1/take`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(30000),
  })
  if (sinFirma.status === 401) ok('toma sin firma → 401')
  else fail(`toma sin firma: esperaba 401, recibí ${sinFirma.status}`)

  // 2. Una billetera que no es documentadora es rechazada.
  const ajeno = await tomar(1, OTRA)
  if (ajeno.status === 403 && ajeno.json?.code === 'no_documenter')
    ok('billetera sin DOCUMENTER_ROLE → 403 no_documenter')
  else if (OTRA.address.toLowerCase() === CUENTA.address.toLowerCase())
    console.log('  [SKIP] la cuenta negativa coincide con la documentadora')
  else fail(`billetera ajena: esperaba 403 no_documenter, recibí ${ajeno.status}`)

  // 3. El listado del panel sólo responde a documentadores.
  const sinRol = await mercado(OTRA.address)
  if (sinRol.status === 403) ok('listado de tomables sin rol → 403')
  else fail(`listado sin rol: esperaba 403, recibí ${sinRol.status}`)

  const lista = await mercado(CUENTA.address)
  if (lista.status !== 200) {
    fail(`listado de tomables: esperaba 200, recibí ${lista.status} ${lista.json?.code || ''}`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  }
  const candidatas = lista.json?.pre_alerts || []
  ok(`prealertas tomables: ${candidatas.length}`)

  const elegida =
    Number(process.env.TAKEABLE_PREALERT_ID) ||
    candidatas[0]?.id ||
    null
  if (!elegida) {
    console.log('  [SKIP] no hay prealertas con el plazo de mercado vencido')
    process.exit(summary(t0) > 0 ? 1 : 0)
  }

  // 4. Una prealerta reciente (si la hay) todavía no se puede tomar.
  const abierto = await mercadoAbierto()
  const reciente = (abierto.json?.pre_alerts || []).find((p) => {
    if (p.status !== 'pending') return false
    const dias = (Date.now() - new Date(p.created_at).getTime()) / 86400000
    return dias < DIAS
  })
  if (reciente) {
    const temprano = await tomar(reciente.id, CUENTA)
    if (temprano.status === 409 && temprano.json?.code === 'aun_en_mercado')
      ok(`#${reciente.id} con menos de ${DIAS} días → 409 aun_en_mercado`)
    else fail(`#${reciente.id} reciente: esperaba 409 aun_en_mercado, recibí ${temprano.status}`)
  } else {
    console.log(`  [SKIP] no hay prealertas recientes para probar el plazo de ${DIAS} días`)
  }

  // 5. La toma: sin pago, pasa a revisión del documentador.
  const tomada = await tomar(elegida, CUENTA)
  if (
    tomada.status === 200 &&
    tomada.json?.status === 'converted' &&
    tomada.json?.origin === 'documenter' &&
    tomada.json?.taken_by?.toLowerCase() === CUENTA.address.toLowerCase()
  ) {
    ok(`#${elegida} tomada sin pagar (converted, origin=documenter)`)
  } else if (tomada.status === 409) {
    fail(`#${elegida} ya no estaba disponible (${tomada.json?.code || 409}); usa TAKEABLE_PREALERT_ID`)
  } else {
    fail(`toma de #${elegida}: esperaba 200 converted, recibí ${tomada.status} ${tomada.json?.code || ''}`)
  }

  // 6. Sale del mercado y no queda para autorrevisión.
  const despues = await mercado(CUENTA.address)
  if (despues.status === 200 && !(despues.json?.pre_alerts || []).some((p) => p.id === elegida))
    ok(`#${elegida} ya no está en el mercado`)
  else fail(`#${elegida} sigue apareciendo como tomable`)

  const cola = await fetch(`${BASE}/api/pre-alerts/queue?wallet=${CUENTA.address}`, {
    signal: AbortSignal.timeout(30000),
  }).catch(() => null)
  const colaJson = cola ? await cola.json().catch(() => null) : null
  if (cola?.status === 200 && !(colaJson?.pending || []).some((p) => p.id === elegida))
    ok(`#${elegida} no queda en la cola de su propio autor (la revisa otro documentador)`)
  else fail(`la cola de autorrevisión incluye #${elegida} o no respondió (${cola?.status})`)

  // 7. El documentador crea el pre-caso desde el editor: queda `paid` (sin publicar).
  let sesion
  try {
    sesion = await iniciarSesionSiwe(BASE, CUENTA)
  } catch (error) {
    fail(`sesión SIWE del documentador: ${error?.message || error}`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  }
  const preCaso = await crearCasoConSesion(BASE, elegida, sesion.cookie)
  if (
    preCaso.status === 201 &&
    Number.isInteger(preCaso.json?.casoId) &&
    preCaso.json?.prealerta?.status === 'paid'
  ) {
    ok(`#${elegida} tiene pre-caso #${preCaso.json.casoId} (status paid, sin publicar)`)
  } else {
    fail(
      `POST /api/casos (documentador): esperaba 201 {prealerta.status:"paid"}, recibí ${preCaso.status} ${JSON.stringify(preCaso.json)}`,
    )
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
