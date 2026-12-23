// Browser spec: operador en el sitio de prueba (R-#91).
//
// Importa la billetera de `apps/.env` (`PRIVATE_KEY` / `NEXT_PUBLIC_ADDRESS`, que
// debe estar en `OPERATOR_WALLETS` del servidor), inicia la sesión SIWE y
// comprueba lo que el operador ve y puede consultar:
//   1. sin sesión no aparece el menú de operador ni las APIs de operador responden;
//   2. con sesión, el encabezado muestra el menú «Operador»;
//   3. el menú lleva al embudo en `/[locale]/operador/prealertas`;
//   4. el embudo muestra total/etapas y coincide con `GET /api/pre-alerts/funnel`;
//   5. `GET /api/notifications` responde al operador y no acepta `x-credits-secret`.
//
//   SITE_URL=https://sivel.xyz:9001 make test-e2e-spec SPEC=operator-funnel
import {
  fail,
  initTestEnv,
  launchBrowser,
  ok,
  resetFailures,
  resolveSiteTarget,
  setupInAppWallet,
  summary,
} from '@pasosdejesus/m/e2e'
import { privateKeyToAccount } from 'viem/accounts'
import {
  chooseInAppWallet,
  loadPrivateKey,
  openWalletDialog,
  waitForConnected,
} from '../helpers/wallet-ui.mjs'
import { captureDiagnostics } from '../helpers/diag.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const PASSWORD = 'sivel3-e2e-pass'
const MAPA = '/es/cases/osmmap'
const EMBUDO = '/es/operador/prealertas'

async function visible(page, testid, timeout = 30000) {
  try {
    await page.waitForSelector(`[data-testid="${testid}"]`, { timeout, visible: true })
    return true
  } catch {
    return false
  }
}

async function sesionActiva(page, timeout = 60000) {
  try {
    await page.waitForSelector('[data-testid="sesion-billetera"][data-sesion="activa"]', {
      timeout,
    })
    return true
  } catch {
    return false
  }
}

async function clicarHasta(page, testid, esperado, { timeout = 15000, intentos = 4 } = {}) {
  for (let intento = 0; intento < intentos; intento++) {
    if (!(await page.$(`[data-testid="${testid}"]`))) return false
    await page.click(`[data-testid="${testid}"]`).catch(() => {})
    if (await visible(page, esperado, timeout)) return true
  }
  return false
}

async function fetchJson(page, ruta) {
  return page.evaluate(async (url) => {
    const res = await fetch(url, { cache: 'no-store' })
    let body = null
    try {
      body = await res.json()
    } catch {
      /* no JSON */
    }
    return { status: res.status, body, cacheControl: res.headers.get('cache-control') }
  }, ruta)
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const privateKey = loadPrivateKey()
  const cuenta = privateKeyToAccount(privateKey)
  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  console.log(`Operador — embudo de prealertas — ${base}\n billetera: ${cuenta.address}\n`)

  // APIs de operador sin sesión: deben fallar cerrado.
  const sinSesion = await fetch(`${base}/api/pre-alerts/funnel`, {
    signal: AbortSignal.timeout(30000),
  })
  if (sinSesion.status === 401 || sinSesion.status === 403 || sinSesion.status === 503) {
    ok(`GET /api/pre-alerts/funnel sin sesión rechazado (${sinSesion.status})`)
  } else {
    fail(`GET /api/pre-alerts/funnel sin sesión respondió ${sinSesion.status}`)
  }
  const conSecreto = await fetch(`${base}/api/pre-alerts/funnel`, {
    headers: { 'x-credits-secret': 'no-vale' },
    signal: AbortSignal.timeout(30000),
  })
  if (conSecreto.status !== 200) {
    ok(`GET /api/pre-alerts/funnel no acepta x-credits-secret (${conSecreto.status})`)
  } else {
    fail('GET /api/pre-alerts/funnel aceptó x-credits-secret')
  }
  const notifSinSesion = await fetch(`${base}/api/notifications`, {
    signal: AbortSignal.timeout(30000),
  })
  if (notifSinSesion.status !== 200) {
    ok(`GET /api/notifications sin sesión rechazado (${notifSinSesion.status})`)
  } else {
    fail('GET /api/notifications respondió sin sesión')
  }

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  const diag = captureDiagnostics(page)
  try {
    await page.goto(`${base}${MAPA}`, { waitUntil: 'domcontentloaded', timeout: 120000 })

    if (!(await page.$('[data-testid="operator-menu"]'))) {
      ok('sin billetera conectada no aparece el menú de operador')
    } else {
      fail('el menú de operador apareció sin billetera')
    }

    await openWalletDialog(page)
    await chooseInAppWallet(page)
    await setupInAppWallet(page, { privateKey, password: PASSWORD })
    if (!(await waitForConnected(page))) {
      fail('la billetera de operador no quedó conectada')
      await diag.dump('wallet not connected')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    ok('billetera de operador conectada')

    const activa =
      (await sesionActiva(page)) ||
      (await clicarHasta(page, 'sesion-entrar', 'sesion-billetera'))
    if (!activa) {
      await diag.dump('session not active')
      fail('la sesión de operador no quedó activa')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    ok('sesión SIWE de operador activa')

    const sesion = await fetchJson(page, '/api/session')
    if (
      sesion.status === 200 &&
      sesion.body?.autenticado === true &&
      sesion.body?.operador === true &&
      String(sesion.body?.wallet).toLowerCase() === cuenta.address.toLowerCase()
    ) {
      ok('GET /api/session reconoce la billetera como operadora')
    } else {
      fail(`GET /api/session no marcó operador: ${JSON.stringify(sesion)}`)
    }

    if (await visible(page, 'operator-menu', 30000)) {
      ok('el menu de operador aparece en el encabezado con sesion activa')
    } else {
      await diag.dump('operator menu missing')
      fail('no apareció el menu de operador')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }

    if (
      await clicarHasta(page, 'operator-menu-button', 'operator-menu-items', {
        timeout: 10000,
        intentos: 5,
      })
    ) {
      ok('el menu de operador se despliega')
    } else {
      fail('el menu de operador no mostro opciones')
    }
    const enlace = await page
      .$eval('[data-testid="operator-menu-funnel"]', (el) => ({
        href: el.getAttribute('href'),
        text: el.textContent.trim(),
      }))
      .catch(() => null)
    if (enlace && enlace.href?.includes(EMBUDO)) {
      ok(`opción del menú: ${enlace.text} -> ${enlace.href}`)
    } else {
      fail(`opción del embudo inesperada: ${JSON.stringify(enlace)}`)
    }

    await page.click('[data-testid="operator-menu-funnel"]')
    const llego = await page
      .waitForFunction((ruta) => location.pathname.includes(ruta), { timeout: 30000 }, EMBUDO)
      .then(() => true)
      .catch(() => false)
    if (llego) ok(`navegó al embudo ${EMBUDO}`)
    else fail(`no navegó a ${EMBUDO}`)

    if (await visible(page, 'prealert-funnel', 60000)) {
      ok('la página del operador muestra el embudo')
    } else {
      await diag.dump('funnel not rendered')
      fail('el embudo no se renderizó')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }

    const api = await fetchJson(page, '/api/pre-alerts/funnel')
    const total = Number(api.body?.total)
    const etapas = Array.isArray(api.body?.stages) ? api.body.stages : []
    const suma = etapas.reduce((n, e) => n + Number(e.count || 0), 0)
    if (
      api.status === 200 &&
      Number.isFinite(total) &&
      etapas.length > 0 &&
      suma === total &&
      /no-store/.test(api.cacheControl || '')
    ) {
      ok(`GET /api/pre-alerts/funnel devolvió total=${total}, ${etapas.length} etapa(s), no-store`)
    } else {
      fail(
        `embudo inesperado: status=${api.status} total=${api.body?.total} suma=${suma} cache=${api.cacheControl}`,
      )
    }

    const textoEmbudo = await page.$eval('[data-testid="prealert-funnel"]', (el) =>
      (el.textContent || '').replace(/\s+/g, ' ').trim(),
    )
    if (textoEmbudo.includes('Total') && textoEmbudo.includes(String(total))) {
      ok('el embudo renderizado muestra el total de la API')
    } else {
      fail(`el embudo renderizado no muestra el total ${total}: ${textoEmbudo.slice(0, 160)}`)
    }

    if (await visible(page, 'operator-menu', 10000)) {
      ok('el menu de operador sigue visible en la página del embudo')
    } else {
      fail('el menu de operador desapareció al navegar al embudo')
    }

    const notif = await fetchJson(page, '/api/notifications')
    if (
      notif.status === 200 &&
      Array.isArray(notif.body?.notifications) &&
      typeof notif.body?.unread === 'number'
    ) {
      ok(
        `GET /api/notifications respondió al operador (${notif.body.notifications.length} notificaciones, ${notif.body.unread} sin leer)`,
      )
    } else {
      fail(`GET /api/notifications con sesión inesperada: ${JSON.stringify(notif)}`)
    }
  } catch (error) {
    await diag.dump('operator funnel spec failed')
    throw error
  } finally {
    await browser.close()
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
