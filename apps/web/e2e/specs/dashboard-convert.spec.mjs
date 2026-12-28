// Browser spec: convertir una prealerta reservada desde Mis Pre-Alertas, sin
// pasar por el mapa. El botón pide la conversión (reserva y abre el editor de
// casos) y el caso se guarda en el editor, que cobra la conversión y deja la
// prealerta `converted`.
//
// Requiere una prealerta local en estado `reserved` cuyo `buyer_wallet` sea la
// billetera de `apps/.env` (`PRIVATE_KEY`):
//
//   CONVERT_PREALERT_ID=123 SITE_URL=http://localhost:3029 \
//     bin/m test:e2e dashboard-convert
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
import { captureDiagnostics } from '../helpers/diag.mjs'
import { privateKeyToAccount } from 'viem/accounts'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const PASSWORD = 'sivel3-e2e-pass'
const DASHBOARD = '/es/dashboard'
const NOTAS = 'Nota e2e de conversión local'

async function main() {
  const t0 = performance.now()
  resetFailures()

  const id = Number(process.env.CONVERT_PREALERT_ID)
  if (!Number.isInteger(id) || id <= 0) {
    console.log('[SKIP] define CONVERT_PREALERT_ID con una prealerta reserved de la billetera de apps/.env')
    process.exit(0)
  }

  const privateKey = loadPrivateKey()
  const cuenta = privateKeyToAccount(privateKey)
  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  console.log(`Convertir prealerta #${id} desde Mis Pre-Alertas — ${base}`)

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  const diag = captureDiagnostics(page)
  try {
    await page.goto(`${base}${DASHBOARD}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await openWalletDialog(page)
    await chooseInAppWallet(page)
    await setupInAppWallet(page, { privateKey, password: PASSWORD })
    if (!(await waitForConnected(page))) {
      fail('la billetera no quedó conectada')
      await diag.dump('wallet not connected')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    if (await page.$('[data-testid="wallet-dialog"]')) {
      await page.keyboard.press('Escape').catch(() => {})
      await page
        .waitForFunction(() => !document.querySelector('[data-testid="wallet-dialog"]'), {
          timeout: 5000,
        })
        .catch(() => {})
    }
    await page
      .waitForSelector('[data-testid="sesion-billetera"][data-sesion="activa"]', {
        timeout: 60000,
      })
      .catch(() => {})
    if (!(await page.$('[data-testid="sesion-billetera"][data-sesion="activa"]'))) {
      fail('la sesión de sitio no quedó activa; el editor no podrá guardar')
      await diag.dump('session not active')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }

    const boton = `[data-testid="prealerta-convertir-${id}"]`
    await page.waitForSelector(boton, { timeout: 45000 })
    ok(`la prealerta #${id} aparece en el dashboard con botón directo de conversión`)

    const enlaceMapa = await page.evaluate(() =>
      Array.from(document.querySelectorAll('a')).some((a) =>
        /Ver en mapa para convertir|View on map to convert/i.test(a.textContent || ''),
      ),
    )
    if (enlaceMapa) fail('sigue apareciendo el enlace al mapa para convertir')
    else ok('no hay enlace al mapa para convertir una prealerta reservada')

    await page.$eval(
      `[data-testid="prealerta-notas-${id}"]`,
      (el, valor) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
        setter?.call(el, valor)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      },
      NOTAS,
    )
    const esperaConvertir = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes('/api/pre-alerts/convert'),
      { timeout: 45000 },
    )
    await page.click(boton)
    const convertida = await esperaConvertir.catch(() => null)
    if (!convertida || convertida.status() !== 200) {
      const cuerpo = convertida ? await convertida.json().catch(() => ({})) : {}
      fail(
        `pedir la conversión de #${id} falló: ${convertida ? convertida.status() : 'sin respuesta'} ${cuerpo?.code || cuerpo?.error || ''}`,
      )
      await diag.dump('convert failed')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const convertidaJson = await convertida.json().catch(() => ({}))
    if (
      convertidaJson?.status === 'reserved' &&
      convertidaJson?.requires_editor === true &&
      convertidaJson?.editor_url === `/casos/nuevo?prealerta=${id}`
    ) {
      ok('el botón abre el editor de casos con la prealerta reservada')
    } else {
      fail(`respuesta inesperada de /convert: ${JSON.stringify(convertidaJson)}`)
    }

    await page.waitForSelector('[data-testid="editor-caso"]', { timeout: 45000 })
    await page.$eval(
      '[data-testid="caso-memo"]',
      (el, valor) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
        setter?.call(el, valor)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      },
      NOTAS,
    )
    const esperaCaso = page.waitForResponse(
      (res) => res.request().method() === 'POST' && res.url().includes('/api/casos'),
      { timeout: 45000 },
    )
    await page.click('[data-testid="caso-guardar"]')
    const casoRes = await esperaCaso.catch(() => null)
    if (!casoRes || casoRes.status() !== 201) {
      const cuerpo = casoRes ? await casoRes.json().catch(() => ({})) : {}
      fail(
        `guardar el caso de #${id} falló: ${casoRes ? casoRes.status() : 'sin respuesta'} ${cuerpo?.error || cuerpo?.code || ''}`,
      )
      await diag.dump('save case failed')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const casoJson = await casoRes.json().catch(() => ({}))
    if (casoJson?.prealerta?.status === 'converted') {
      ok(`prealerta #${id} convertida en caso #${casoJson.casoId}`)
    } else {
      fail(`estado inesperado del caso guardado: ${JSON.stringify(casoJson)}`)
    }

    await page
      .waitForFunction(() => location.pathname.endsWith('/dashboard'), { timeout: 45000 })
      .catch(() => {})
    await page.waitForFunction(
      (preId) => !document.querySelector(`[data-testid="prealerta-convertir-${preId}"]`),
      { timeout: 45000 },
      id,
    )
    ok('el botón de conversión desapareció tras convertir')

    const detalle = await fetch(
      `${base}/api/pre-alerts/${id}?wallet=${cuenta.address.toLowerCase()}`,
      { signal: AbortSignal.timeout(20000) },
    ).then((res) => res.json())
    if (detalle?.status === 'converted' && detalle?.citizen_notes === NOTAS) {
      ok('la prealerta quedó convertida con las notas enviadas')
    } else {
      fail(`estado inesperado tras convertir: ${JSON.stringify(detalle).slice(0, 240)}`)
    }
  } catch (error) {
    await diag.dump('dashboard convert spec failed')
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
