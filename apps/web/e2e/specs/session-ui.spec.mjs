// Browser spec: la sesión de sitio
// (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2) desde la UI.
//
// Flujo: se crea la billetera in-app, se conecta, aparece «Entrar con la billetera»,
// se firma el SIWE una vez y la cookie `sivel3_sesion` (HttpOnly) queda puesta. Al
// recargar y desbloquear la billetera la sesión sigue activa **sin** volver a firmar
// (el botón ya dice «Salir»). «Salir» la cierra y borra la cookie.
//
// Si el servidor no configuró `SIVEL3_SESSION_SECRET` el login responde 503: en ese
// caso el spec lo informa en vez de fallar por una carencia de configuración.
//
//   SITE_URL=https://sivel.xyz:9001 make test-e2e-spec SPEC=session-ui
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
  openWalletDialog,
  waitForConnected,
} from '../helpers/wallet-ui.mjs'
import { captureDiagnostics } from '../helpers/diag.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const PASSWORD = 'sivel3-e2e-pass'
const PAGE = '/en'

async function visible(page, testid, timeout = 30000) {
  try {
    await page.waitForSelector(`[data-testid="${testid}"]`, { timeout, visible: true })
    return true
  } catch {
    return false
  }
}

async function textoBoton(page, testid) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`)
    return el ? el.textContent.trim() : null
  }, testid)
}

async function cookieDeSesion(page) {
  const cookies = await page.cookies()
  return cookies.find((c) => c.name === 'sivel3_sesion') ?? null
}

/**
 * Clic que insiste: el primero puede caer antes de que React hidrate (el mismo motivo
 * por el que `openWalletDialog` reintenta). Devuelve true cuando aparece `esperado`.
 */
async function clicarHasta(page, testid, esperado, { timeout = 15000, intentos = 4 } = {}) {
  for (let intento = 0; intento < intentos; intento++) {
    await page.click(`[data-testid="${testid}"]`).catch(() => {})
    if (await visible(page, esperado, timeout)) return true
  }
  return false
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  console.log(`Sesión de sitio (UI) — ${base}\n`)

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  const diag = captureDiagnostics(page)
  // Lo que el navegador vio de `/api/session`: sin esto, un fallo del login es a ciegas.
  const llamadas = []
  page.on('response', async (res) => {
    if (!res.url().includes('/api/session')) return
    let cuerpo = ''
    try {
      cuerpo = (await res.text()).replace(/\s+/g, ' ').slice(0, 160)
    } catch {
      /* sin cuerpo */
    }
    llamadas.push(`${res.request().method()} ${res.status()} ${cuerpo}`)
  })
  let sesionConfigurada = true
  try {
    await page.goto(`${base}${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 120000 })

    // ── Billetera in-app conectada ──
    await openWalletDialog(page)
    await chooseInAppWallet(page)
    await setupInAppWallet(page, { password: PASSWORD })
    if (await waitForConnected(page)) ok('billetera in-app conectada')
    else {
      fail('la billetera in-app no quedó conectada')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }

    // ── El botón de sesión aparece con billetera ──
    if (await visible(page, 'sesion-entrar')) {
      ok('con billetera conectada aparece «Entrar con la billetera»')
    } else {
      fail('no apareció el botón de sesión con la billetera conectada')
    }

    // ── Una firma SIWE y la cookie queda ──
    const activa = await clicarHasta(page, 'sesion-entrar', 'sesion-salir')
    if (activa) {
      ok(`la sesión quedó activa («${await textoBoton(page, 'sesion-salir')}» a la vista)`)
    } else {
      const aviso = await page.evaluate(() => {
        const el = document.querySelector('[role="alert"]')
        return el ? el.textContent.trim() : null
      })
      sesionConfigurada = false
      console.log(`  aviso en la UI: ${aviso ?? '(ninguno)'}`)
      console.log(`  llamadas /api/session: ${llamadas.join(' | ') || '(ninguna)'}`)
      await diag.dump('el login no activó la sesión')
      if (aviso && /no está configurada|not configured/i.test(aviso)) {
        ok('el servidor no tiene SIVEL3_SESSION_SECRET (503): login no verificable')
      } else {
        fail(`la sesión no quedó activa tras firmar (aviso: ${aviso ?? 'ninguno'})`)
      }
    }

    const cookie = await cookieDeSesion(page)
    if (cookie && cookie.httpOnly) {
      ok('cookie sivel3_sesion puesta con HttpOnly')
    } else if (!sesionConfigurada) {
      console.log('  (sin cookie: la sesión no está configurada en el servidor)')
    } else {
      fail(`cookie de sesión ausente o legible por JS: ${JSON.stringify(cookie)}`)
    }

    // ── Recargar y desbloquear: la sesión sigue sin firmar de nuevo ──
    if (sesionConfigurada) {
      await page.goto(`${base}${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
      await openWalletDialog(page)
      await unlockInAppWallet(page, { password: PASSWORD })
      if (await waitForConnected(page)) ok('billetera desbloqueada tras recargar')
      else fail('la billetera no volvió a conectar tras recargar')

      if (await visible(page, 'sesion-salir')) {
        ok('tras recargar la sesión sigue activa sin volver a firmar')
      } else {
        fail('tras recargar la sesión se perdió (¿se pidió firma otra vez?)')
      }

      // ── Salir ──
      if (await clicarHasta(page, 'sesion-salir', 'sesion-entrar')) ok('«Salir» cierra la sesión')
      else fail('tras «Salir» no reapareció el botón de entrar')
      // La cookie es HttpOnly: se mira por el protocolo, no con `document.cookie`.
      for (let i = 0; i < 10 && (await cookieDeSesion(page)); i++) {
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
      if (await cookieDeSesion(page)) fail('la cookie de sesión sobrevivió al logout')
      else ok('la cookie se borró al salir')
    }
  } catch (error) {
    await diag.dump('sesión de sitio (UI) falló')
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
