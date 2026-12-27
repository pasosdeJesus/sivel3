// Browser spec: mapa de casos/prealertas, detalle con sesión y compra de prealerta.
//
// Reproduce las regresiones reportadas tras el despliegue:
//   1. el detalle de un caso con sesión debe traer nombres de víctimas y actos de
//      violencia (y mostrarlos en el modal);
//   2. la card de una prealerta no queda detrás del menú Casos/PreAlertas/Mis
//      Pre-Alertas;
//   3. comprar con una billetera verificada no debe responder `claims_stale`;
//   4. al volver de PreAlertas a Casos los clusters del mapa deben reaparecer.
//
//   SITE_URL=https://sivel.xyz:9001 make test-e2e-spec SPEC=map-cases-prealerts
//   MAP_BUY_ON_OPEN=1 ...  # además compra una prealerta abierta (consume 50 créditos)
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

async function visible(page, selector, timeout = 30000) {
  try {
    await page.waitForSelector(selector, { timeout, visible: true })
    return true
  } catch {
    return false
  }
}

async function count(page, selector) {
  return page.$$eval(selector, (els) => els.length).catch(() => 0)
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

async function cerrarModalCaso(page) {
  // El cierre ignora toques en los primeros 350 ms; se espera y se reintenta.
  await sleep(600)
  for (let intento = 0; intento < 4; intento++) {
    await page.evaluate(() => {
      document
        .querySelector('[data-testid="caso-detalle"] button[aria-label="Cerrar detalle"]')
        ?.click()
    })
    await sleep(300)
    const abierto = await page.evaluate(() =>
      Boolean(document.querySelector('[data-testid="caso-detalle"]')),
    )
    if (!abierto) return true
  }
  return false
}

async function abrirMarcadorDeCaso(page) {
  // Los casos se dibujan con el icono por omisión de Leaflet (<img>); las
  // prealertas usan divIcon (<div>), así que no deben confundirse con casos.
  const selectorCaso = 'img.leaflet-marker-icon'
  for (let intento = 0; intento < 14; intento++) {
    if ((await count(page, selectorCaso)) > 0) {
      await clickPrimeroVisible(page, selectorCaso)
      if (await visible(page, '[data-testid="caso-detalle"]', 20000)) return true
      return false
    }
    const clicCluster = await clickPrimeroVisible(
      page,
      '.sivel3-cluster:not(.sivel3-precluster), .sivel3-celda',
    )
    if (!clicCluster) {
      await sleep(1500)
      continue
    }
    await sleep(1800)
  }
  return false
}

async function abrirPrealerta(page, { intentos = 14 } = {}) {
  for (let intento = 0; intento < intentos; intento++) {
    if ((await count(page, '[data-prealert-id]')) > 0) {
      await clickPrimeroVisible(page, '[data-prealert-id]')
      if (await visible(page, '[data-testid="prealert-detalle"]', 20000)) return true
      return false
    }
    const clicCluster = await clickPrimeroVisible(page, '.sivel3-precluster')
    if (!clicCluster) {
      await sleep(1500)
      continue
    }
    await sleep(1800)
  }
  return false
}

async function abrirPrealertaComprable(page, { intentos = 16 } = {}) {
  const pendientes = await page.evaluate(async () => {
    const data = await fetch('/api/pre-alerts?limit=100')
      .then((r) => r.json())
      .catch(() => null)
    return (data?.pre_alerts || [])
      .filter((p) => p.status === 'pending')
      .map((p) => String(p.id))
  })
  if (!pendientes.length) return false
  const clickPendiente = () =>
    page.evaluate((ids) => {
      const set = new Set(ids)
      const markers = Array.from(document.querySelectorAll('[data-prealert-id]'))
      const el = markers.find((m) => {
        if (!set.has(m.getAttribute('data-prealert-id'))) return false
        const r = m.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth
      })
      if (!el) return false
      el.click()
      return true
    }, pendientes)
  for (let intento = 0; intento < intentos; intento++) {
    if (await clickPendiente().catch(() => false)) {
      if (await visible(page, '[data-testid="prealert-detalle"]', 20000)) return true
      return false
    }
    const clicCluster = await clickPrimeroVisible(page, '.sivel3-precluster')
    if (!clicCluster) {
      await sleep(1200)
      continue
    }
    await sleep(1600)
  }
  return false
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const privateKey = loadPrivateKey()
  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  console.log(`Mapa — casos y prealertas — ${base}`)

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })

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
    ok('billetera in-app y sesión activas')

    // 1. Clusters de casos al entrar.
    const hayCasos = await page
      .waitForFunction(
        () => document.querySelectorAll('.sivel3-cluster:not(.sivel3-precluster)').length > 0,
        { timeout: 30000 },
      )
      .then(() => true)
      .catch(() => false)
    if (hayCasos) ok('el mapa muestra clusters de casos')
    else fail('el mapa no mostró clusters de casos al entrar')

    // 2. Cambiar a PreAlertas y volver a Casos no debe dejar el mapa vacío.
    await page.click('[data-testid="modo-prealertas"]')
    const hayPrealertas = await page
      .waitForFunction(
        () =>
          document.querySelectorAll('.sivel3-precluster, [data-prealert-id]').length > 0,
        { timeout: 30000 },
      )
      .then(() => true)
      .catch(() => false)
    if (hayPrealertas) ok('la capa de prealertas muestra clusters o marcadores')
    else fail('la capa de prealertas no mostró clusters ni marcadores')

    await page.click('[data-testid="modo-casos"]')
    const hayCasosDeNuevo = await page
      .waitForFunction(
        () => document.querySelectorAll('.sivel3-cluster:not(.sivel3-precluster)').length > 0,
        { timeout: 30000 },
      )
      .then(() => true)
      .catch(() => false)
    if (hayCasosDeNuevo) ok('los clusters de casos reaparecen al volver de PreAlertas')
    else fail('los clusters de casos no reaparecieron al volver de PreAlertas')

    // 3. La card de prealerta queda por encima del menú de capas.
    await page.click('[data-testid="modo-prealertas"]')
    const quiereComprar = process.env.MAP_BUY_ON_OPEN === '1'
    const abrioPrealerta = quiereComprar
      ? await abrirPrealertaComprable(page)
      : await abrirPrealerta(page)
    if (abrioPrealerta) {
      const apilado = await page.evaluate(() => {
        const card = document.querySelector('[data-testid="prealert-detalle"]')
        const toggle = document.querySelector('[data-testid="modo-casos"]')
        if (!card || !toggle) return { ok: false }
        const zEfectivo = (el) => {
          let nodo = el
          while (nodo) {
            const z = parseInt(getComputedStyle(nodo).zIndex, 10)
            if (Number.isFinite(z)) return z
            nodo = nodo.parentElement
          }
          return 0
        }
        const a = card.getBoundingClientRect()
        const b = toggle.getBoundingClientRect()
        const left = Math.max(a.left, b.left)
        const right = Math.min(a.right, b.right)
        const top = Math.max(a.top, b.top)
        const bottom = Math.min(a.bottom, b.bottom)
        const overlap = right > left && bottom > top
        const hit = overlap
          ? document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
          : null
        return {
          ok: true,
          overlap,
          hitCard: overlap ? Boolean(hit && card.contains(hit)) : null,
          zCard: zEfectivo(card),
          zToggle: zEfectivo(toggle),
        }
      })
      if (apilado.ok && apilado.zCard > apilado.zToggle && apilado.hitCard !== false) {
        ok(`la card de prealerta queda por encima del menú (z ${apilado.zCard} > ${apilado.zToggle})`)
      } else {
        fail(`la card de prealerta queda debajo o no se pudo verificar: ${JSON.stringify(apilado)}`)
      }

      if (quiereComprar) {
        await page
          .waitForFunction(
            () => {
              const boton = document.querySelector('[data-testid="prealert-comprar"]')
              return Boolean(boton && !boton.disabled)
            },
            { timeout: 15000 },
          )
          .catch(() => {})
        const boton = await page.$('[data-testid="prealert-comprar"]')
        const habilitado = boton ? await boton.evaluate((el) => !el.disabled) : false
        if (!habilitado) {
          fail('la prealerta pendiente abierta no tiene el botón de compra habilitado')
        } else {
          const id = await page.$eval(
            '[data-testid="prealert-detalle"]',
            (el) => Number(el.getAttribute('data-prealert-id') || 0),
          )
          const esperaRespuesta = page.waitForResponse(
            (res) =>
              res.request().method() === 'POST' &&
              res.url().includes(`/api/pre-alerts/${id}/buy`),
            { timeout: 30000 },
          )
          await boton.click()
          const respuesta = await esperaRespuesta.catch(() => null)
          if (!respuesta) {
            fail(`la compra UI de #${id} no envió petición`)
          } else if (respuesta.status() === 200) {
            const cuerpo = await respuesta.json().catch(() => ({}))
            if (cuerpo?.status === 'reserved') ok(`compra UI de #${id} reservada con créditos`)
            else fail(`compra UI de #${id} respondió 200 con estado ${cuerpo?.status}`)
          } else {
            const cuerpo = await respuesta.json().catch(() => ({}))
            fail(`compra UI de #${id} falló: ${respuesta.status()} ${cuerpo?.code || cuerpo?.error || ''}`)
          }
        }
      } else {
        console.log('  [SKIP] compra UI positiva — set MAP_BUY_ON_OPEN=1')
      }

      await page.click('[data-testid="prealert-cerrar"]').catch(() => {})
      await page
        .waitForFunction(() => !document.querySelector('[data-testid="prealert-detalle"]'), {
          timeout: 5000,
        })
        .catch(() => {})
    } else {
      fail('no se pudo abrir la card de una prealerta')
    }

    await page.click('[data-testid="modo-casos"]')
    // Tras explorar PreAlertas el mapa queda ampliado en una zona sin casos
    // visibles: aleja hasta que aparezcan clústeres o marcadores de casos.
    const hayCasosVisibles = () =>
      page.evaluate(() => {
        const els = document.querySelectorAll(
          '.sivel3-cluster:not(.sivel3-precluster), .sivel3-celda, img.leaflet-marker-icon',
        )
        return Array.from(els).some((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.width > 0 &&
            r.height > 0 &&
            r.right > 0 &&
            r.left < window.innerWidth &&
            r.bottom > 0 &&
            r.top < window.innerHeight
          )
        })
      })
    for (let intento = 0; intento < 7; intento++) {
      if (await hayCasosVisibles().catch(() => false)) break
      await page.evaluate(() => {
        document.querySelector('.leaflet-control-zoom-out')?.click()
      })
      await sleep(1400)
    }

    // 4. Con sesión, el guardia de reclamos no debe responder claims_stale.
    const guardia = await page.evaluate(async () => {
      const sesion = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' })
        .then((r) => r.json())
        .catch(() => null)
      const lista = await fetch('/api/pre-alerts?limit=100')
        .then((r) => r.json())
        .catch(() => null)
      const pendiente = (lista?.pre_alerts || []).find((p) => p.status === 'pending')
      if (!pendiente || !sesion?.autenticado) return { ok: false, motivo: 'sin pendiente o sesión' }
      const res = await fetch(`/api/pre-alerts/${pendiente.id}/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ buyer_wallet: sesion.wallet }),
      })
      const body = await res.json().catch(() => ({}))
      return {
        ok: true,
        status: res.status,
        code: body?.code || '',
        claims: sesion.claims || null,
        pendienteId: pendiente.id,
      }
    })
    if (guardia.ok && guardia.status === 401 && guardia.code === 'sin_firma') {
      ok('la compra sin firma pasa el guardia de reclamos (401 sin_firma)')
    } else if (guardia.ok && guardia.status === 403 && /claim/.test(guardia.code || '')) {
      fail(`la compra con sesión verificada respondió 403 ${guardia.code}`)
    } else if (!guardia.ok) {
      fail(`no se pudo probar el guardia de compra: ${guardia.motivo || 'sin datos'}`)
    } else {
      fail(`guardia de compra inesperado: ${guardia.status} ${guardia.code}`)
    }

    // 5. Detalle de caso con sesión: nombres de víctimas y actos de violencia.
    if (await abrirMarcadorDeCaso(page)) {
      const detalle = await page
        .waitForFunction(
          () =>
            document.querySelector('[data-testid="caso-victimas"], [data-testid="caso-actos"]') ||
            document.querySelector('[data-testid="caso-detalle"] [role="alert"]'),
          { timeout: 20000 },
        )
        .then(() => true)
        .catch(() => false)
      if (!detalle) {
        fail('el detalle del caso no terminó de cargar')
      } else {
        const datos = await page.evaluate(() => {
          const modal = document.querySelector('[data-testid="caso-detalle"]')
          const victimas = Array.from(document.querySelectorAll('[data-testid="caso-victima"]'))
          const actos = Array.from(document.querySelectorAll('[data-testid="caso-acto"]'))
          return {
            victimas: victimas.filter((el) => (el.textContent || '').trim().length > 0).length,
            actos: actos.filter((el) => (el.textContent || '').trim().length > 0).length,
            seccionActos: Boolean(document.querySelector('[data-testid="caso-actos"]')),
            alerta: modal?.querySelector('[role="alert"]') ? true : false,
          }
        })
        if (datos.victimas > 0) ok(`el detalle muestra ${datos.victimas} víctima(s) con nombre`)
        else fail('el detalle no mostró nombres de víctimas')
        if (datos.seccionActos && datos.actos > 0) ok(`el detalle muestra ${datos.actos} acto(s) de violencia`)
        else fail('el detalle no mostró actos de violencia')
        const jerarquia = await page.evaluate(() => ({
          tipos: Array.from(
            document.querySelectorAll('[data-testid="caso-tipo-violencia"]'),
          ).filter((el) => (el.textContent || '').trim().length > 0).length,
          categorias: Array.from(
            document.querySelectorAll('[data-testid="caso-categoria"]'),
          ).filter((el) => (el.textContent || '').trim().length > 0).length,
          presuntos: Array.from(
            document.querySelectorAll('[data-testid="caso-presponsable"]'),
          ).filter((el) => (el.textContent || '').trim().length > 0).length,
        }))
        if (jerarquia.tipos > 0 && jerarquia.categorias > 0 && jerarquia.presuntos > 0) {
          ok(
            `el detalle factoriza por tipo de violencia, categoría y presunto responsable: ${JSON.stringify(jerarquia)}`,
          )
        } else {
          fail(`el detalle no presenta la factorización NyN: ${JSON.stringify(jerarquia)}`)
        }
      }
      const cerrado = await cerrarModalCaso(page)
      if (!cerrado) fail('el detalle del caso no se pudo cerrar')
    } else {
      fail('no se pudo abrir el detalle de un caso')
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
