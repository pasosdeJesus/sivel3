// Smoke HTTP: créditos, fondos, acreditación de víctimas y transparencia del diezmo.
//
// Comprobaciones de sólo lectura para el contrato público de las rutas que no
// gastan créditos ni modifican datos:
//   - /api/transparency/tithe es público, porcentajes 10/10, tope de `limit` 500,
//     cacheable y sin `source_tx_hash`;
//   - las rutas retiradas (consulta_dia, exportación legada) responden 404;
//   - los procesos de diezmo, fondo, pagos regionales y tope exigen secreto de operador (401/503, nunca 200/500);
//   - la acreditación de víctimas valida la billetera y exige firma del documentador;
//   - los GET de créditos validan la billetera y no exponen datos personales;
//   - structured/export exigen billetera (402) y validan el formato (400);
//   - /api/v1/cases exige clave de API (401) y valida la paginación (400).
// Run with: make test-smoke
import { siteBase, get, postJson, ok, fail, summary } from '../helpers/site.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const SITE = siteBase()
const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'

async function espera(path, status, extra) {
  const res = await get(`${SITE}${path}`)
  if (res.status !== status) {
    fail(`GET ${path} → ${res.status} (esperaba ${status})`)
    return null
  }
  if (extra) {
    const problema = extra(res.json, res)
    if (problema) {
      fail(`GET ${path} → ${problema}`)
      return null
    }
  }
  ok(`GET ${path} → ${status}`)
  return res
}

async function rechazaPost(path, statusEsperados, cuerpo = {}) {
  const res = await postJson(`${SITE}${path}`, cuerpo)
  if (!statusEsperados.includes(res.status)) {
    fail(`POST ${path} → ${res.status} (esperaba ${statusEsperados.join('/')})`)
    return
  }
  ok(`POST ${path} → ${res.status} (sin credenciales)`)
}

async function main() {
  const t0 = performance.now()
  console.log(`Smoke: créditos, fondos y transparencia — ${SITE}\n`)

  // ── Transparencia del diezmo ──
  await espera('/api/transparency/tithe?limit=1', 200, (j, res) => {
    if (!j || typeof j !== 'object') return 'cuerpo no es JSON'
    if (j.porcentajes?.church !== 10 || j.porcentajes?.restoration !== 10) {
      return `porcentajes inesperados: ${JSON.stringify(j.porcentajes)}`
    }
    if (!Array.isArray(j.transferencias)) return 'falta el arreglo "transferencias"'
    if (j.limit !== 1) return `limit inesperado: ${j.limit}`
    if (res.text.includes('source_tx_hash')) return 'expone source_tx_hash'
    return null
  })
  const cacheDiezmo = await fetch(`${SITE}/api/transparency/tithe?limit=1`, {
    signal: AbortSignal.timeout(20000),
  })
  const cacheControl = cacheDiezmo.headers.get('cache-control') || ''
  if (cacheControl.includes('public')) {
    ok(`GET /api/transparency/tithe es cacheable (${cacheControl})`)
  } else {
    fail(`falta Cache-Control público en /api/transparency/tithe: "${cacheControl}"`)
  }
  await cacheDiezmo.arrayBuffer().catch(() => {})

  await espera('/api/transparency/tithe?limit=999999', 200, (j) =>
    j?.limit === 500 ? null : `esperaba limit 500, llegó ${j?.limit}`,
  )
  await espera('/api/transparency/regional-funds?limit=1', 200, (j) =>
    Array.isArray(j?.pagos) && j?.limit === 1 ? null : `respuesta inesperada: ${JSON.stringify(j).slice(0, 160)}`,
  )

  // ── Rutas retiradas ──
  await espera('/api/cases/999999/estructurado', 404)
  await espera('/api/cases/999999/exportar', 404)
  await espera('/api/credits/consulta', 404)
  await rechazaPost('/api/credits/consulta', [404])
  await rechazaPost('/api/credits/use', [404])

  // ── Procesos de operador: nunca abiertos ──
  await rechazaPost('/api/credits/tithe/process', [503, 401])
  await rechazaPost('/api/victims/fund/process', [503, 401])
  await rechazaPost('/api/regions/payouts/process', [503, 401])
  await rechazaPost('/api/credits/cap/process', [503, 401])

  // ── Acreditación de víctimas ──
  await espera('/api/victims/accreditation?wallet=nope', 400, (j) =>
    j?.code === 'datos_invalidos' ? null : `code inesperado: ${j?.code}`,
  )
  await espera(`/api/victims/accreditation?wallet=${WALLET}`, 200, (j) => {
    if (typeof j?.wallet !== 'string') return 'falta "wallet"'
    if (typeof j?.accredited !== 'boolean') return 'falta "accredited" booleano'
    return null
  })
  await rechazaPost('/api/victims/accreditation', [400], {})
  await rechazaPost('/api/victims/accreditation', [401], {
    wallet: WALLET,
    person_id: 1,
  })
  await espera('/api/victims/anonymization?person_id=1', 200, (j) =>
    typeof j?.activa === 'boolean' ? null : 'falta "activa" booleano',
  )

  // ── Créditos: validación de billetera y estado de sólo lectura ──
  await espera('/api/credits/balance?wallet=nope', 400)
  await espera('/api/credits/history?wallet=nope', 400)
  await espera(`/api/credits/history?wallet=${WALLET}&limit=1`, 200, (j) => {
    if (typeof j?.credits !== 'number') return 'falta "credits" numérico'
    if (!Array.isArray(j?.movimientos)) return 'falta el arreglo "movimientos"'
    if (!Array.isArray(j?.asientos)) return 'falta el arreglo "asientos"'
    return null
  })
  await espera('/api/credits/day-pass?wallet=nope', 400)
  await espera(`/api/credits/day-pass?wallet=${WALLET}`, 200, (j) => {
    if (typeof j?.wallet !== 'string') return 'falta "wallet"'
    if (typeof j?.active !== 'boolean') return 'falta "active" booleano'
    return null
  })
  await espera('/api/credits/api-pack?wallet=nope', 400)
  await espera(`/api/credits/api-pack?wallet=${WALLET}`, 200, (j) =>
    typeof j?.calls_remaining === 'number' ? null : 'falta "calls_remaining" numérico',
  )
  await rechazaPost('/api/credits/day-pass', [400], { wallet: 'nope' })
  await rechazaPost('/api/credits/api-pack', [400], { wallet: 'nope' })

  // ── Structured/export: validación antes de cobrar ──
  await espera('/api/cases/999999/structured', 402, (j) =>
    j?.code === 'billetera_requerida' ? null : `code inesperado: ${j?.code}`,
  )
  await espera('/api/cases/999999/export?format=pdf', 400, (j) =>
    j?.code === 'formato_invalido' ? null : `code inesperado: ${j?.code}`,
  )
  await espera('/api/cases/999999/export', 402, (j) =>
    j?.code === 'billetera_requerida' ? null : `code inesperado: ${j?.code}`,
  )

  // ── API v1: clave obligatoria y paginación validada ──
  await espera('/api/v1/cases', 401, (j) =>
    j?.code === 'api_key_requerida' ? null : `code inesperado: ${j?.code}`,
  )
  const limitInvalido = await fetch(`${SITE}/api/v1/cases?limit=0`, {
    headers: { 'x-api-key': 'clave-invalida' },
    signal: AbortSignal.timeout(20000),
  })
  let jsonLimit = null
  try {
    jsonLimit = await limitInvalido.json()
  } catch {
    /* no JSON */
  }
  if (limitInvalido.status === 400 && jsonLimit?.code === 'limite_invalido') {
    ok('GET /api/v1/cases?limit=0 → 400 limite_invalido')
  } else {
    fail(`GET /api/v1/cases?limit=0 → ${limitInvalido.status} ${JSON.stringify(jsonLimit)}`)
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
