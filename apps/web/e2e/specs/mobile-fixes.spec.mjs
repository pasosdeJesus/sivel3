// Browser spec móvil: detalle de caso y persistencia de sesión al recargar.
//
// Reproduce los dos problemas reportados en móvil contra un sitio local
// (`SITE_URL=http://localhost:3029`):
//   1. con billetera in-app conectada, tocar un caso abre el detalle y el modal
//      debe permanecer abierto (no cerrarse inmediatamente);
//   2. recargar bloquea la billetera in-app; al desbloquear, la sesión de sitio
//      debe seguir activa sin un nuevo `POST /api/session`.
import {
  fail,
  initTestEnv,
  launchBrowser,
  ok,
  resetFailures,
  resolveSiteTarget,
  setupInAppWallet,
  summary,
  unlockInAppWallet,
} from '@pasosdejesus/m/e2e'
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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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
    await page.waitForSelector('[data-testid="sesion-billetera"][data-sesion="activa"]', { timeout })
    return true
  } catch {
    return false
  }
}

async function cerrarWalletDialog(page) {
  if (!(await page.$('[data-testid="wallet-dialog"]'))) return
  await page.keyboard.press('Escape').catch(() => {})
  await sleep(400)
  if (await page.$('[data-testid="wallet-dialog"]')) {
    await page.evaluate(() => {
      const dialog = document.querySelector('[data-testid="wallet-dialog"]')
      const botones = Array.from(dialog?.querySelectorAll('button') || [])
      const cerrar = botones.find((b) => /^(close|cerrar)$/i.test((b.textContent || '').trim()))
      if (cerrar) cerrar.click()
    })
    await sleep(300)
  }
  await page
    .waitForFunction(() => !document.querySelector('[data-testid="wallet-dialog"]'), {
      timeout: 5000,
    })
    .catch(() => {})
}

async function clickPrimeroVisible(page, selector) {
  const handles = await page.$$(selector)
  for (const handle of handles) {
    const visible = await handle.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth
    })
    if (!visible) continue
    await handle.evaluate((el) => el.click())
    return true
  }
  return false
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const privateKey = loadPrivateKey()
  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  console.log(`Móvil — detalle y sesión — ${base}`)

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  const diag = captureDiagnostics(page)
  let postsSesion = 0
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/api/session')) postsSesion += 1
  })

  try {
    await page.goto(`${base}${MAPA}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.waitForSelector('.leaflet-container', { timeout: 60000 })

    await openWalletDialog(page)
    await chooseInAppWallet(page)
    await setupInAppWallet(page, { privateKey, password: PASSWORD })
    if (!(await waitForConnected(page))) {
      fail('la billetera in-app no quedó conectada')
      await diag.dump('wallet not connected')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    if (!(await sesionActiva(page))) {
      fail('la sesión de sitio no quedó activa')
      await diag.dump('session not active')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    ok('billetera in-app y sesión activas en móvil')
    await cerrarWalletDialog(page)
    await page.waitForSelector('[data-testid="wallet-credits"]', { timeout: 30000 })
    const encabezado = await page.evaluate(() => {
      const vw = window.innerWidth
      const rect = (sel) => {
        const el = document.querySelector(sel)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { left: r.left, right: r.right, width: r.width, height: r.height }
      }
      return {
        vw,
        scrollWidth: document.documentElement.scrollWidth,
        pill: rect('[data-testid="connected-wallet"]'),
        credits: rect('[data-testid="wallet-credits"]'),
      }
    })
    const dentro = (r) =>
      Boolean(r && r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= encabezado.vw + 1)
    if (
      encabezado.scrollWidth <= encabezado.vw + 1 &&
      dentro(encabezado.pill) &&
      dentro(encabezado.credits)
    ) {
      ok('la píldora de la billetera y los créditos caben en el encabezado móvil')
    } else {
      fail(`encabezado móvil desbordado: ${JSON.stringify(encabezado)}`)
    }

    const selectorCaso =
      '.leaflet-marker-icon:not(.sivel3-celda):not(.sivel3-cluster):not(.sivel3-precluster)'
    let hayMarcador = false
    for (let intento = 0; intento < 12 && !hayMarcador; intento++) {
      hayMarcador = (await page.$$(selectorCaso)).length > 0
      if (hayMarcador) break
      const clicCluster = await clickPrimeroVisible(page, '.sivel3-cluster, .sivel3-celda')
      if (!clicCluster) {
        await sleep(1500)
        continue
      }
      await sleep(1800)
    }
    if (!hayMarcador) {
      await diag.dump('no case markers on mobile map')
      fail('no aparecieron marcadores de casos para probar el detalle')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }

    await clickPrimeroVisible(page, selectorCaso)
    if (!(await visible(page, 'caso-detalle', 20000))) {
      await diag.dump('case detail did not open')
      fail('el detalle del caso no se abrió al tocar el marcador')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    await sleep(1200)
    const sigueAbierto = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="caso-detalle"]')
      return !!el && el.getBoundingClientRect().width > 0
    })
    if (sigueAbierto) ok('el modal de detalle permanece abierto después del toque')
    else fail('el modal de detalle se cerró inmediatamente')

    const antes = postsSesion
    await page.goto(`${base}${MAPA}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await openWalletDialog(page)
    await unlockInAppWallet(page, { password: PASSWORD })
    if (!(await waitForConnected(page))) {
      fail('la billetera no volvió a conectar tras recargar')
      await diag.dump('wallet not reconnected after reload')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    if (!(await sesionActiva(page))) {
      await diag.dump('session not restored after reload')
      fail('la sesión no se conservó tras recargar y desbloquear')
    } else {
      ok('la sesión sigue activa tras recargar y desbloquear')
    }
    await sleep(1200)
    if (postsSesion === antes) {
      ok('no se pidió una nueva firma SIWE al recargar')
    } else {
      fail(`se enviaron ${postsSesion - antes} POST /api/session nuevos al recargar`)
    }
  } catch (error) {
    await diag.dump('mobile fixes spec failed')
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
