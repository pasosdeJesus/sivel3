// Browser spec: recorrido ciudadano completo desde el navegador con una sola sesión.
//
// Autentica la billetera in-app (SIWE una vez), entra a PreAlertas en el mapa, compra
// una prealerta pendiente con créditos, pide la conversión desde la misma card (que
// reserva y abre el editor), guarda el caso desde el editor (cobro de la conversión y
// paso a alerta) y comprueba en cada paso que la sesión sigue activa, que la billetera
// sigue conectada y que no se envió otro `POST /api/session` (no pide autenticarse de nuevo).
//
// Consume una prealerta pendiente del mercado y 70 créditos (50 compra + 20 conversión).
//
//   SITE_URL=https://sivel.xyz:9001 make test-e2e-spec SPEC=citizen-journey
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
import { privateKeyToAccount } from 'viem/accounts'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const PASSWORD = 'sivel3-e2e-pass'
const MAPA = '/es/cases/osmmap'
const NOTAS = `Nota e2e recorrido ciudadano ${Date.now()}`
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function visible(page, selector, timeout = 30000) {
  try {
    await page.waitForSelector(selector, { timeout, visible: true })
    return true
  } catch {
    return false
  }
}

async function clickPrimeroVisible(page, selector) {
  return page
    .evaluate((sel) => {
      const els = Array.from(document.querySelectorAll(sel))
      const el = els.find((e) => {
        const r = e.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth
      })
      if (!el) return false
      el.click()
      return true
    }, selector)
    .catch(() => false)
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

async function abrirPrealertaPendiente(page, { intentos = 18 } = {}) {
  const pendientes = await page.evaluate(async () => {
    const data = await fetch('/api/pre-alerts?limit=100')
      .then((r) => r.json())
      .catch(() => null)
    return (data?.pre_alerts || [])
      .filter((p) => p.status === 'pending')
      .map((p) => String(p.id))
  })
  if (!pendientes.length) return null
  const clickPendiente = () =>
    page.evaluate((ids) => {
      const set = new Set(ids)
      const markers = Array.from(document.querySelectorAll('[data-prealert-id]'))
      const el = markers.find((m) => {
        if (!set.has(m.getAttribute('data-prealert-id'))) return false
        const r = m.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth
      })
      if (!el) return null
      const id = el.getAttribute('data-prealert-id')
      el.click()
      return id
    }, pendientes)
  for (let intento = 0; intento < intentos; intento++) {
    const id = await clickPendiente().catch(() => null)
    if (id) {
      if (await visible(page, '[data-testid="prealert-detalle"]', 20000)) return id
      return null
    }
    const clicCluster = await clickPrimeroVisible(page, '.sivel3-precluster')
    if (!clicCluster) {
      await sleep(1200)
      continue
    }
    await sleep(1600)
  }
  return null
}

async function estadoSesionNavegador(page) {
  return page.evaluate(async () => {
    const sesion = await fetch('/api/session', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then((r) => r.json())
      .catch(() => null)
    const header = document
      .querySelector('[data-testid="sesion-billetera"]')
      ?.getAttribute('data-sesion')
    return {
      autenticado: sesion?.autenticado === true,
      wallet: String(sesion?.wallet || '').toLowerCase(),
      header,
      conectada: Boolean(document.querySelector('[data-testid="connected-wallet"]')),
      botonEntrar: Boolean(document.querySelector('[data-testid="sesion-entrar"]')),
    }
  })
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const privateKey = loadPrivateKey()
  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  const cuenta = privateKeyToAccount(privateKey)
  console.log(`Recorrido ciudadano — ${base}\n wallet: ${cuenta.address}`)

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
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
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    if (!(await sesionActiva(page))) {
      fail('la sesión de sitio no quedó activa')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    await cerrarWalletDialog(page)
    const sesionInicial = postsSesion
    ok(`autenticación inicial con una sola sesión (${sesionInicial} POST /api/session)`)

    await page.click('[data-testid="modo-prealertas"]')
    const preId = await abrirPrealertaPendiente(page)
    if (!preId) {
      fail('no se pudo abrir una prealerta pendiente en el mapa')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    ok(`prealerta pendiente #${preId} abierta en el mapa`)

    await page
      .waitForFunction(
        () => {
          const boton = document.querySelector('[data-testid="prealert-comprar"]')
          return Boolean(boton && !boton.disabled)
        },
        { timeout: 20000 },
      )
      .catch(() => {})
    const botonComprar = await page.$('[data-testid="prealert-comprar"]')
    if (!botonComprar || !(await botonComprar.evaluate((el) => !el.disabled))) {
      fail('el botón de compra no quedó habilitado para la billetera verificada')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }

    const esperaCompra = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().includes(`/api/pre-alerts/${preId}/buy`),
      { timeout: 30000 },
    )
    await botonComprar.click()
    const compra = await esperaCompra.catch(() => null)
    if (!compra || compra.status() !== 200) {
      const cuerpo = compra ? await compra.json().catch(() => ({})) : {}
      fail(
        `la compra de #${preId} falló: ${compra ? compra.status() : 'sin respuesta'} ${cuerpo?.code || cuerpo?.error || ''}`,
      )
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const compraJson = await compra.json().catch(() => ({}))
    if (compraJson?.status === 'reserved') ok(`prealerta #${preId} comprada y reservada con créditos`)
    else fail(`estado inesperado tras comprar #${preId}: ${compraJson?.status}`)

    const trasCompra = await estadoSesionNavegador(page)
    if (
      trasCompra.autenticado &&
      trasCompra.wallet === cuenta.address.toLowerCase() &&
      trasCompra.header === 'activa' &&
      trasCompra.conectada &&
      !trasCompra.botonEntrar &&
      postsSesion === sesionInicial
    ) {
      ok('la sesión sigue activa tras comprar, sin volver a autenticar')
    } else {
      fail(`la sesión se perdió o pidió reautenticación tras comprar: ${JSON.stringify(trasCompra)}`)
    }

    if (!(await visible(page, '[data-testid="prealert-convertir"]', 30000))) {
      fail('no apareció el botón para convertir la prealerta comprada')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    await page.$eval(
      `[data-testid="prealert-notas-${preId}"]`,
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
      { timeout: 30000 },
    )
    await page.evaluate(() => {
      document.querySelector('[data-testid="prealert-convertir"]')?.click()
    })
    const convertida = await esperaConvertir.catch(() => null)
    if (!convertida || convertida.status() !== 200) {
      const cuerpo = convertida ? await convertida.json().catch(() => ({})) : {}
      fail(
        `la conversión de #${preId} falló: ${convertida ? convertida.status() : 'sin respuesta'} ${cuerpo?.code || cuerpo?.error || ''}`,
      )
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const convertidaJson = await convertida.json().catch(() => ({}))
    if (
      convertidaJson?.status === 'reserved' &&
      convertidaJson?.requires_editor === true &&
      convertidaJson?.editor_url === `/casos/nuevo?prealerta=${preId}`
    ) {
      ok(`prealerta #${preId} lista para el editor (reservada)`)
    } else {
      fail(
        `estado inesperado tras pedir la conversión de #${preId}: ${JSON.stringify(convertidaJson)}`,
      )
    }

    if (!(await visible(page, '[data-testid="editor-caso"]', 30000))) {
      fail('no se abrió el editor de casos tras convertir la prealerta')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const memoPrecargado = await page
      .$eval('[data-testid="caso-memo"]', (el) => el.value)
      .catch(() => '')
    if (memoPrecargado.includes(NOTAS)) ok('el editor precarga las notas ciudadanas')
    else fail('el editor no precargó las notas ciudadanas en el memo')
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
        `guardar el caso de #${preId} falló: ${casoRes ? casoRes.status() : 'sin respuesta'} ${cuerpo?.error || cuerpo?.code || ''}`,
      )
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const casoJson = await casoRes.json().catch(() => ({}))
    if (
      casoJson?.ok === true &&
      Number.isInteger(casoJson?.casoId) &&
      casoJson?.prealerta?.status === 'converted'
    ) {
      ok(`prealerta #${preId} convertida en caso #${casoJson.casoId}`)
    } else {
      fail(`respuesta inesperada al guardar el caso: ${JSON.stringify(casoJson)}`)
    }
    await page
      .waitForFunction(() => location.pathname.endsWith('/dashboard'), { timeout: 45000 })
      .catch(() => {})
    await page
      .waitForSelector('[data-testid="sesion-billetera"][data-sesion="activa"]', {
        timeout: 30000,
      })
      .catch(() => {})

    const final = await page.evaluate(
      async ({ id, wallet }) => {
        const res = await fetch(`/api/pre-alerts/${id}?wallet=${wallet}`, {
          credentials: 'same-origin',
          cache: 'no-store',
        })
        return res.ok ? res.json() : null
      },
      { id: preId, wallet: cuenta.address.toLowerCase() },
    )
    if (final?.status === 'converted' && final?.citizen_notes === NOTAS) {
      ok('el API confirma la prealerta convertida con las notas enviadas')
    } else {
      fail(`la prealerta #${preId} no quedó convertida con las notas esperadas`)
    }

    const trasConvertir = await estadoSesionNavegador(page)
    if (
      trasConvertir.autenticado &&
      trasConvertir.wallet === cuenta.address.toLowerCase() &&
      trasConvertir.header === 'activa' &&
      trasConvertir.conectada &&
      !trasConvertir.botonEntrar &&
      postsSesion === sesionInicial
    ) {
      ok('la sesión sigue activa tras convertir en alerta, sin volver a autenticar')
    } else {
      fail(`la sesión se perdió o pidió reautenticación tras convertir: ${JSON.stringify(trasConvertir)}`)
    }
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
