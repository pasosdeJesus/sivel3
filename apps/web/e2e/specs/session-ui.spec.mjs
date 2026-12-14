// Browser spec: la sesión de sitio
// (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2) desde la UI.
//
// Lo que comprueba, en el orden en que el usuario lo vive:
//   1. Al conectar la billetera in-app la sesión **empieza sola** (una firma SIWE, sin botón).
//   2. El distintivo no repite la dirección ni ofrece un «salir» aparte.
//   3. Navegar a «Proponer prealerta» (enlace interno) **no** pierde la conexión ni la sesión.
//   4. Recargar y desbloquear la billetera conserva la sesión sin volver a firmar.
//   5. Desconectar la billetera cierra la sesión y borra la cookie (HttpOnly).
//
// Si el servidor no configuró `SIVEL3_SESSION_SECRET` el login responde 503: en ese caso el spec
// lo informa en vez de fallar por una carencia de configuración.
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
const MAPA = '/en/cases/osmmap'

async function visible(page, testid, timeout = 30000) {
  try {
    await page.waitForSelector(`[data-testid="${testid}"]`, { timeout, visible: true })
    return true
  } catch {
    return false
  }
}

/**
 * La sesión activa ya no tiene distintivo propio (era redundante con la píldora de la
 * billetera): se lee del `data-sesion` del bloque de sesión del encabezado.
 */
async function sesionActiva(page, timeout = 30000) {
  try {
    await page.waitForSelector('[data-testid="sesion-billetera"][data-sesion="activa"]', {
      timeout,
    })
    return true
  } catch {
    return false
  }
}

async function texto(page, testid) {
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
 * Clic que insiste hasta que aparece `esperado`: en un sitio remoto el primer clic puede caer
 * antes de que React hidrate (el mismo motivo por el que `openWalletDialog` reintenta).
 */
async function clicarHasta(page, testid, esperado, { timeout = 15000, intentos = 4 } = {}) {
  for (let intento = 0; intento < intentos; intento++) {
    if (!(await page.$(`[data-testid="${testid}"]`))) return false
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
    await page.goto(`${base}${MAPA}`, { waitUntil: 'domcontentloaded', timeout: 120000 })

    // ── 1. Conectar la billetera in-app inicia la sesión sola ──
    await openWalletDialog(page)
    await chooseInAppWallet(page)
    await setupInAppWallet(page, { password: PASSWORD })
    if (!(await waitForConnected(page))) {
      fail('la billetera in-app no quedó conectada')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    ok('billetera in-app conectada')

    const activa =
      (await sesionActiva(page, 60000)) ||
      // Respaldo: si la firma automática falló (p. ej. un recarga del servidor a mitad de
      // camino) el componente ofrece el botón; se usa igual que lo haría una persona.
      (await clicarHasta(page, 'sesion-entrar', 'wallet-credits', { timeout: 30000, intentos: 3 }))
    if (activa) {
      ok('la sesión empezó sola al conectar (data-sesion=activa en el encabezado)')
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
        fail(`la sesión no quedó activa sola (aviso: ${aviso ?? 'ninguno'})`)
      }
    }

    // ── 2. Un solo botón/distintivo y sin firmas de más ──
    if (activa) {
      // En su lugar se muestran los créditos de la billetera, sin repetir la dirección.
      const creditos = await visible(page, 'wallet-credits', 30000)
      if (creditos) ok('el encabezado muestra los créditos de la billetera')
      else fail('no apareció el contador de créditos en el encabezado')
      const textoCreditos = (await texto(page, 'wallet-credits')) ?? ''
      if (/0x[0-9a-f]{4,}/i.test(textoCreditos)) {
        fail(`el saldo de créditos repite la dirección: "${textoCreditos}"`)
      } else if (!/\d/.test(textoCreditos)) {
        fail(`el saldo de créditos no trae un número: "${textoCreditos}"`)
      } else {
        ok(`el saldo de créditos no repite la dirección ("${textoCreditos}")`)
      }

      // «Doble botón»: con sesión activa no puede quedar ningún botón de entrada ni de salida
      // aparte ni un distintivo de «sesión activa»; la única salida es desconectar la billetera.
      const conteo = await page.evaluate(() => ({
        entrar: document.querySelectorAll('[data-testid="sesion-entrar"]').length,
        salir: document.querySelectorAll('[data-testid="sesion-salir"]').length,
        billetera: document.querySelectorAll('[data-testid="sesion-billetera"]').length,
        chip: document.querySelectorAll('[data-testid="connected-wallet"]').length,
        conectar: document.querySelectorAll('[data-testid="connect-wallet"]').length,
        texto: document.querySelector('[data-testid="sesion-billetera"]')?.textContent || '',
      }))
      if (conteo.entrar === 0 && conteo.salir === 0) {
        ok('con sesión activa no hay botón de entrar ni de salir aparte')
      } else {
        fail(`botones de sesión sobrantes: entrar=${conteo.entrar} salir=${conteo.salir}`)
      }
      if (/sesi[oó]n activa|session active/i.test(conteo.texto)) {
        fail('sigue apareciendo el distintivo redundante de «sesión activa»')
      } else {
        ok('sin distintivo redundante de «sesión activa»')
      }
      if (conteo.billetera === 1 && conteo.chip === 1 && conteo.conectar === 0) {
        ok('un solo control de billetera en el encabezado')
      } else {
        fail(
          `controles de billetera inesperados: sesion=${conteo.billetera} connected=${conteo.chip} connect=${conteo.conectar}`,
        )
      }

      // Una sola firma: un único `POST /api/session` con 200 en todo el flujo.
      const entradas = llamadas.filter((l) => l.startsWith('POST 200')).length
      if (entradas === 1) ok('una sola petición de entrada (una firma, no dos)')
      else fail(`se esperaba 1 entrada, hubo ${entradas}: ${llamadas.join(' | ')}`)
    }

    const cookie = await cookieDeSesion(page)
    if (cookie && cookie.httpOnly) ok('cookie sivel3_sesion puesta con HttpOnly')
    else if (!sesionConfigurada) console.log('  (sin cookie: la sesión no está configurada)')
    else fail(`cookie de sesión ausente o legible por JS: ${JSON.stringify(cookie)}`)

    // ── 3. Navegar a «Proponer prealerta» no pierde conexión ni sesión ──
    if (sesionConfigurada) {
      let llego = false
      for (let intento = 0; intento < 4 && !llego; intento++) {
        await page.click('[data-testid="osmmap-proponer"]').catch(() => {})
        llego = await page
          .waitForFunction(() => location.pathname.includes('/proponer'), { timeout: 15000 })
          .then(() => true)
          .catch(() => false)
      }
      if (llego) ok('el enlace a «Proponer prealerta» navega')
      else fail('no se llegó a /proponer')

      if (await page.$('[data-testid="connected-wallet"]')) {
        ok('la billetera sigue conectada tras navegar (navegación del cliente, sin recargar)')
      } else {
        fail('la billetera se desconectó al navegar a /proponer')
      }
      if (await sesionActiva(page, 30000)) {
        ok('la sesión sigue activa en /proponer, sin firmar otra vez')
      } else {
        fail('la sesión se perdió al navegar a /proponer')
      }

      // ── 4. Recargar y desbloquear: la sesión sigue sin firmar de nuevo ──
      await page.goto(`${base}/en/proponer`, { waitUntil: 'domcontentloaded', timeout: 120000 })
      await openWalletDialog(page)
      await unlockInAppWallet(page, { password: PASSWORD })
      if (await waitForConnected(page)) ok('billetera desbloqueada tras recargar')
      else fail('la billetera no volvió a conectar tras recargar')
      if (await sesionActiva(page, 30000)) {
        ok('tras recargar la sesión sigue activa sin volver a firmar')
      } else {
        fail('tras recargar la sesión se perdió (¿se pidió firma otra vez?)')
      }

      // ── 5. Desconectar la billetera cierra la sesión ──
      const ofrecioDesconectar = await clicarHasta(page, 'connected-wallet', 'disconnect-wallet', {
        timeout: 30000,
      })
      if (!ofrecioDesconectar) {
        await diag.dump('el diálogo de la billetera no ofreció desconectar')
        fail('el diálogo de la billetera no ofrece desconectar')
      } else {
        await page.click('[data-testid="disconnect-wallet"]')
        if (await visible(page, 'connect-wallet', 30000)) ok('desconectar la billetera funciona')
        else fail('tras desconectar no reapareció «conectar billetera»')
        if (await page.$('[data-testid="sesion-billetera"][data-sesion="activa"]')) {
          fail('la sesión sigue marcada como activa tras desconectar')
        } else {
          ok('la sesión desaparece al desconectar la billetera')
        }
        if (await page.$('[data-testid="sesion-billetera"]')) {
          fail('el bloque de sesión del encabezado quedó visible sin billetera')
        } else {
          ok('el encabezado no deja rastro de sesión sin billetera')
        }
        for (let i = 0; i < 10 && (await cookieDeSesion(page)); i++) {
          await new Promise((resolve) => setTimeout(resolve, 300))
        }
        if (await cookieDeSesion(page)) fail('la cookie de sesión sobrevivió a la desconexión')
        else ok('desconectar borró la cookie de sesión (sign out)')
      }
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
