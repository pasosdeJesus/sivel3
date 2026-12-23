// Browser spec: operaciones administrativas del operador desde el frontend (R-#91).
//
// Importa la billetera de `apps/.env` que debe estar en `OPERATOR_WALLETS`,
// inicia la sesión SIWE y recorre el menú de administración:
//   - el menú muestra el embudo y las operaciones administrativas;
//   - la página `/[locale]/operador/administracion` carga sus formularios;
//   - otorgar créditos, consultar/asignar/revocar tier, consultar acreditación,
//     consultar anonimización y leer notas funcionan con la sesión del operador
//     (sin cabecera `x-credits-secret`);
//   - las validaciones de entrada responden sin mutar datos.
//
//   SITE_URL=https://sivel.xyz:9001 make test-e2e-spec SPEC=operator-administracion
import fs from 'node:fs'
import path from 'node:path'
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
const ADMIN = '/es/operador/administracion'

function variableEnv(nombre) {
  for (const rel of [path.join('..', '.env'), path.join('..', '..', '.env'), '.env']) {
    const ruta = path.resolve(process.cwd(), rel)
    if (!fs.existsSync(ruta)) continue
    const texto = fs.readFileSync(ruta, 'utf8')
    const m = texto.match(new RegExp(`^${nombre}=["']?([^"'\\n]+)["']?$`, 'm'))
    if (m) return m[1].trim()
  }
  return null
}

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

async function clicarHasta(page, testid, esperado, { timeout = 15000, intentos = 5 } = {}) {
  for (let intento = 0; intento < intentos; intento++) {
    if (!(await page.$(`[data-testid="${testid}"]`))) return false
    await page.click(`[data-testid="${testid}"]`).catch(() => {})
    if (await visible(page, esperado, timeout)) return true
  }
  return false
}

async function esperarResultado(page, testid, timeout = 30000) {
  try {
    await page.waitForFunction(
      (id) => {
        const el = document.querySelector(`[data-testid="${id}"]`)
        return !!el && (el.textContent || '').trim().length > 0
      },
      { timeout },
      testid,
    )
    return (await page.$eval(`[data-testid="${testid}"]`, (el) => el.textContent.trim())) || ''
  } catch {
    return ''
  }
}

async function rellenar(page, testid, valor) {
  await page.$eval(
    `[data-testid="${testid}"]`,
    (el, v) => {
      const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      setter?.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    },
    String(valor),
  )
}

async function main() {
  const t0 = performance.now()
  resetFailures()

  const privateKey = loadPrivateKey()
  const cuenta = privateKeyToAccount(privateKey)
  const objetivoKey = variableEnv('TEST_UNVERIFIED_PRIVATE_KEY')
  const objetivo = /^0x[0-9a-fA-F]{64}$/.test(objetivoKey || '')
    ? privateKeyToAccount(objetivoKey).address
    : '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
  const env = await initTestEnv()
  const { base } = resolveSiteTarget(env)
  console.log(`Operador — administración — ${base}\n operador: ${cuenta.address}\n objetivo: ${objetivo}`)

  const browser = await launchBrowser(env.headless)
  const page = await browser.newPage()
  const diag = captureDiagnostics(page)
  try {
    await page.goto(`${base}${MAPA}`, { waitUntil: 'domcontentloaded', timeout: 120000 })

    await openWalletDialog(page)
    await chooseInAppWallet(page)
    await setupInAppWallet(page, { privateKey, password: PASSWORD })
    if (!(await waitForConnected(page))) {
      fail('la billetera de operador no quedó conectada')
      await diag.dump('wallet not connected')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    const activa = (await sesionActiva(page)) || (await clicarHasta(page, 'sesion-entrar', 'operator-menu'))
    if (!activa || !(await visible(page, 'operator-menu', 30000))) {
      await diag.dump('operator menu missing')
      fail('la sesión/menú de operador no quedó activa')
      process.exit(summary(t0) > 0 ? 1 : 0)
    }
    ok('sesión de operador activa y menú visible')

    await clicarHasta(page, 'operator-menu-button', 'operator-menu-items')
    const enlaces = await page.$$eval('[data-testid^="operator-menu-"] a', (els) =>
      els.map((el) => ({
        testid: el.getAttribute('data-testid'),
        href: el.getAttribute('href'),
        texto: el.textContent.trim(),
      })),
    )
    const requeridos = [
      'operator-menu-funnel',
      'operator-menu-creditos',
      'operator-menu-tier',
      'operator-menu-acreditacion',
      'operator-menu-anonimizacion',
      'operator-menu-notas',
    ]
    const faltan = requeridos.filter((id) => !enlaces.some((e) => e.testid === id))
    if (faltan.length === 0) ok('el menú de operador muestra todas las opciones administrativas')
    else fail(`faltan opciones en el menú de operador: ${faltan.join(', ')}`)

    await page.click('[data-testid="operator-menu-creditos"]')
    const llego = await page
      .waitForFunction((ruta) => location.pathname.includes(ruta), { timeout: 30000 }, ADMIN)
      .then(() => true)
      .catch(() => false)
    if (llego) ok(`navegó a ${ADMIN}`)
    else fail(`no navegó a ${ADMIN}`)

    for (const testid of [
      'admin-creditos-wallet',
      'admin-tier-wallet',
      'admin-acreditacion-wallet',
      'admin-anonimizacion-person',
      'admin-notas-id',
    ]) {
      if (!(await visible(page, testid, 30000))) {
        fail(`no apareció el formulario ${testid}`)
      }
    }
    ok('la página de administración muestra los cinco formularios')

    // Créditos: otorgamiento idempotente a una billetera de prueba.
    await rellenar(page, 'admin-creditos-wallet', objetivo)
    await rellenar(page, 'admin-creditos-amount', '1')
    await page.select('[data-testid="admin-creditos-reason"]', 'ajuste')
    await rellenar(page, 'admin-creditos-reference', 'e2e:operator:grant:1')
    await page.click('[data-testid="admin-creditos-submit"]')
    const resCredito = await esperarResultado(page, 'admin-creditos-result')
    if (resCredito.includes('"creditos": 1') || resCredito.includes('"creditos":1')) {
      ok('POST /api/credits/grant funcionó desde el formulario con sesión de operador')
    } else {
      fail(`resultado inesperado de otorgar créditos: ${resCredito.slice(0, 200)}`)
    }

    // Tier: consultar, asignar y volver a revocar.
    await rellenar(page, 'admin-tier-wallet', objetivo)
    await page.click('[data-testid="admin-tier-query"]')
    const resTierConsulta = await esperarResultado(page, 'admin-tier-result')
    if (resTierConsulta.includes('"tier"')) ok('consulta de tier desde el formulario')
    else fail(`consulta de tier inesperada: ${resTierConsulta.slice(0, 200)}`)

    await page.select('[data-testid="admin-tier-select"]', 'professional')
    await page.click('[data-testid="admin-tier-assign"]')
    await page.waitForFunction(
      () => (document.querySelector('[data-testid="admin-tier-result"]')?.textContent || '').includes('"professional"'),
      { timeout: 30000 },
    ).catch(() => {})
    const resTier = await page.$eval('[data-testid="admin-tier-result"]', (el) => el.textContent.trim())
    if (resTier.includes('"professional"')) ok('asignación de nivel profesional desde el formulario')
    else fail(`asignación de tier inesperada: ${resTier.slice(0, 200)}`)

    await page.click('[data-testid="admin-tier-revoke"]')
    await page.waitForFunction(
      () => (document.querySelector('[data-testid="admin-tier-result"]')?.textContent || '').includes('"standard"'),
      { timeout: 30000 },
    ).catch(() => {})
    const resTierRev = await page.$eval('[data-testid="admin-tier-result"]', (el) => el.textContent.trim())
    if (resTierRev.includes('"standard"')) ok('revocación de tier restaurada a standard')
    else fail(`revocación de tier inesperada: ${resTierRev.slice(0, 200)}`)

    // Acreditación: consulta de sólo lectura y validación sin mutar.
    await rellenar(page, 'admin-acreditacion-wallet', objetivo)
    await page.click('[data-testid="admin-acreditacion-query"]')
    const resAcred = await esperarResultado(page, 'admin-acreditacion-result')
    if (resAcred.includes('"accredited"')) ok('consulta de acreditación de víctima')
    else fail(`consulta de acreditación inesperada: ${resAcred.slice(0, 200)}`)

    await page.click('[data-testid="admin-acreditacion-submit"]')
    await page.waitForFunction(
      () => (document.querySelector('[data-testid="admin-acreditacion-result"]')?.textContent || '').includes('400'),
      { timeout: 30000 },
    ).catch(() => {})
    const resAcredBad = await page.$eval('[data-testid="admin-acreditacion-result"]', (el) => el.textContent.trim())
    if (resAcredBad.includes('400')) ok('acreditación sin person_id valida y no muta datos')
    else fail(`validación de acreditación inesperada: ${resAcredBad.slice(0, 200)}`)

    // Anonimización: consulta y validación sin mutar.
    await rellenar(page, 'admin-anonimizacion-person', '1')
    await page.click('[data-testid="admin-anonimizacion-query"]')
    const resAnon = await esperarResultado(page, 'admin-anonimizacion-result')
    if (resAnon.includes('"activa"')) ok('consulta de anonimización de víctima')
    else fail(`consulta de anonimización inesperada: ${resAnon.slice(0, 200)}`)

    await rellenar(page, 'admin-anonimizacion-person', '')
    await page.click('[data-testid="admin-anonimizacion-submit"]')
    await page.waitForFunction(
      () => (document.querySelector('[data-testid="admin-anonimizacion-result"]')?.textContent || '').includes('400'),
      { timeout: 30000 },
    ).catch(() => {})
    const resAnonBad = await page.$eval('[data-testid="admin-anonimizacion-result"]', (el) => el.textContent.trim())
    if (resAnonBad.includes('400')) ok('anonimización sin person_id valida y no muta datos')
    else fail(`validación de anonimización inesperada: ${resAnonBad.slice(0, 200)}`)

    // Notas ciudadanas: el endpoint autorizado responde sin 401/403 (404 o 503 si no existe/no está configurado).
    await rellenar(page, 'admin-notas-id', '999999999')
    await page.click('[data-testid="admin-notas-submit"]')
    const resNotas = await esperarResultado(page, 'admin-notas-result')
    if (resNotas && !resNotas.includes('401') && !resNotas.includes('403')) {
      ok(`lectura de notas autorizada con sesión de operador (${resNotas.split('\n')[0].slice(0, 60)})`)
    } else {
      fail(`lectura de notas inesperada: ${resNotas.slice(0, 200)}`)
    }

    const sinSecreto = await page.evaluate(async () => {
      const res = await fetch('/api/credits/grant', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-credits-secret': 'no-vale' },
        body: JSON.stringify({
          wallet: '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C',
          credits: 1,
          reference: 'e2e:operator:grant:secret-ignored',
        }),
      })
      return res.status
    })
    if (sinSecreto === 200) ok('la sesión del operador autoriza la operación aunque se envíe x-credits-secret incorrecto')
    else fail(`operación con sesión y x-credits-secret incorrecto respondió ${sinSecreto}`)
  } catch (error) {
    await diag.dump('operator administration spec failed')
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
