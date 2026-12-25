// Browser spec móvil con huella/WebAuthn simulado (CDP virtual authenticator + PRF).
//
// Comprueba cuántos gestos biométricos pide la billetera in-app en móvil:
//   1. importar la billetera con protección por gesto pide crear el passkey y evaluar
//      su PRF (dos gestos); la sesión SIWE usa personal_sign y no pide otro gesto;
//   2. navegar a Mis Pre-Alertas usa navegación cliente (Link) y no bloquea la
//      billetera ni pide huella;
//   3. recargar bloquea la billetera; al abrirla se desbloquea sola con un gesto
//      (WebAuthn get) y reutiliza la cookie de sesión sin otro POST /api/session.
//
//   SITE_URL=https://sivel.xyz:9001 make test-e2e-spec SPEC=mobile-biometric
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
import {
  chooseInAppWallet,
  loadPrivateKey,
  openWalletDialog,
  waitForConnected,
} from '../helpers/wallet-ui.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const PASSWORD = 'sivel3-e2e-pass'
const MAPA = '/es/cases/osmmap'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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

async function gestos(page) {
  return page.evaluate(() => ({ ...(window.__webauthnPrompts || { create: 0, get: 0 }) }))
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const privateKey = loadPrivateKey()
  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  console.log(`Móvil con huella simulada — ${base}`)

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })

  // Cuenta las peticiones al autenticador (cada create/get es un gesto en un móvil).
  await page.evaluateOnNewDocument(() => {
    window.__webauthnPrompts = { create: 0, get: 0 }
    const proto = globalThis.CredentialsContainer?.prototype
    if (!proto) return
    for (const metodo of ['create', 'get']) {
      const original = proto[metodo]
      if (typeof original !== 'function') continue
      proto[metodo] = function (...args) {
        window.__webauthnPrompts[metodo] += 1
        return original.apply(this, args)
      }
    }
  })

  const client = await page.createCDPSession()
  await client.send('WebAuthn.enable')
  await client.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
      hasPrf: true,
    },
  })

  let postsSesion = 0
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/api/session')) postsSesion += 1
  })

  try {
    await page.goto(`${base}${MAPA}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.waitForSelector('.leaflet-container', { timeout: 60000 })

    await openWalletDialog(page)
    await chooseInAppWallet(page)
    await setupInAppWallet(page, {
      privateKey,
      password: PASSWORD,
      protection: 'gesture',
    })
    if (!(await waitForConnected(page))) {
      fail('la billetera in-app no quedó conectada tras importar con gesto')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    if (!(await sesionActiva(page))) {
      fail('la sesión de sitio no quedó activa')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    await cerrarWalletDialog(page)

    const trasConectar = await gestos(page)
    const sesionInicial = postsSesion
    if (trasConectar.create >= 1 && trasConectar.get >= 1) {
      ok(
        `importar con gesto pidió ${trasConectar.create + trasConectar.get} gesto(s) (crear passkey + evaluar PRF)`,
      )
    } else {
      fail(`no se simularon los gestos de alta biométrica: ${JSON.stringify(trasConectar)}`)
    }
    if (sesionInicial === 1) ok('la sesión SIWE autenticó una vez sin un gesto extra')
    else fail(`se esperaba 1 POST /api/session al conectar, hubo ${sesionInicial}`)

    // Navegación cliente a Mis Pre-Alertas: no debe bloquear ni pedir huella.
    const antesNavegar = await gestos(page)
    await page.evaluate(() => {
      document.querySelector('a[title="Mis Pre-Alertas"]')?.click()
    })
    const llegoDashboard = await page
      .waitForFunction(() => location.pathname.includes('/dashboard'), { timeout: 30000 })
      .then(() => true)
      .catch(() => false)
    if (!llegoDashboard) {
      fail('no navegó al tablero desde Mis Pre-Alertas')
    } else {
      const trasNavegar = await gestos(page)
      const activa = await sesionActiva(page, 15000)
      if (
        trasNavegar.create === antesNavegar.create &&
        trasNavegar.get === antesNavegar.get &&
        activa &&
        (await waitForConnected(page))
      ) {
        ok('navegar a Mis Pre-Alertas no bloqueó la billetera ni pidió otro gesto')
      } else {
        fail(
          `navegar bloqueó o pidió gesto: ${JSON.stringify({ antesNavegar, trasNavegar, activa })}`,
        )
      }
    }

    // Recargar bloquea la billetera: al abrirla el gesto la desbloquea y reutiliza sesión.
    await page.goto(`${base}${MAPA}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.waitForSelector('.leaflet-container', { timeout: 60000 })
    const antesRecarga = await gestos(page)
    await openWalletDialog(page)
    if (!(await waitForConnected(page, { timeout: 90000 }))) {
      fail('la huella simulada no desbloqueó la billetera tras recargar')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    if (!(await sesionActiva(page))) {
      fail('la sesión no siguió activa tras desbloquear con huella')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const trasRecarga = await gestos(page)
    const gestosRecarga = trasRecarga.create - antesRecarga.create + (trasRecarga.get - antesRecarga.get)
    if (gestosRecarga === 1) ok('tras recargar, un solo gesto desbloqueó la billetera')
    else fail(`tras recargar se pidieron ${gestosRecarga} gestos en vez de 1`)
    if (postsSesion === sesionInicial) ok('desbloquear no volvió a autenticar la sesión')
    else fail(`desbloquear envió ${postsSesion - sesionInicial} POST /api/session nuevos`)
    await cerrarWalletDialog(page)
  } catch (error) {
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
