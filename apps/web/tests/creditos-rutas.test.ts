import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import { resetRateLimits } from '@/lib/rateLimit'
import { crearCookieSesion } from '@/lib/sesion'

const control = {
  pago: { ok: true, monto: 2 } as { ok: boolean; monto: number | null; motivo?: string },
  pagos: 0,
  acreditacion: { ok: true, duplicada: false, saldo: 200 },
  identidad: { verificado: false, banda: null, promedioBanda: null, bandCutsVersion: null } as {
    verificado: boolean
    banda: 1 | 2 | 3 | 4 | 5 | null
    promedioBanda: number | null
    bandCutsVersion: number | null
  },
  diezmos: [] as { txHash: string; montoUSDT: number }[],
  acreditacionInput: null as any,
  cola: 0,
  diezmosPendientes: 0,
  tier: 'standard' as 'standard' | 'basic_researcher' | 'professional' | 'institutional',
}

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => ({}) }))
vi.mock('@/lib/usdtTransfer', () => ({
  verificarTransferenciaUSDT: async () => {
    control.pagos += 1
    return control.pago
  },
}))
vi.mock('@/lib/learnTgPartner', () => ({ identidadEnLearnTg: async () => control.identidad }))
vi.mock('@/lib/fondos', () => ({
  registrarDiezmoCompra: async (_db: unknown, input: { txHash: string; montoUSDT: number }) => {
    control.diezmos.push(input)
    return []
  },
  procesarDiezmosPendientes: async () => {
    control.diezmosPendientes += 1
    return { enviados: 0, pendientes: 0 }
  },
  procesarColaFondoVictima: async () => {
    control.cola += 1
    return { pagados: 0, pendientes: 0 }
  },
}))
vi.mock('@/lib/tiers', async () => {
  const real = await vi.importActual<typeof import('@/lib/tiers')>('@/lib/tiers')
  return { ...real, tierDeWallet: async () => control.tier }
})
vi.mock('@/lib/creditos', async () => {
  const real = await vi.importActual<typeof import('@/lib/creditos')>('@/lib/creditos')
  return {
    ...real,
    acreditar: async (_db: unknown, input: any) => {
      control.acreditacionInput = input
      return control.acreditacion
    },
    saldoDe: async () => control.acreditacion.saldo,
  }
})

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const OPERADOR = '0xabc0000000000000000000000000000000000002'
const OTRA_WALLET = '0xabc0000000000000000000000000000000000003'
const SECRETO_SESION = 'secreto-sesion-de-pruebas-32-caracteres'
const TX = '0x' + 'a'.repeat(64)

function cookieDe(wallet = OPERADOR): string {
  const cookie = crearCookieSesion({ wallet })
  if (!cookie) throw new Error('cookie de sesión no creada')
  return `sivel3_sesion=${cookie.value}`
}

async function comprar(cuerpo: unknown) {
  const { POST } = await import('@/app/api/credits/purchase/route')
  const res = await (POST as any)(
    new Request('http://localhost/api/credits/purchase', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    }),
  )
  return { res, body: await res.json() }
}

describe('compra de créditos con USDT', () => {
  beforeEach(() => {
    resetRateLimits()
    process.env.TEST_BUY_CREDITS = WALLET
    control.pago = { ok: true, monto: 2 }
    control.pagos = 0
    control.acreditacion = { ok: true, duplicada: false, saldo: 200 }
    control.identidad = { verificado: false, banda: null, promedioBanda: null, bandCutsVersion: null }
    control.diezmos = []
    control.acreditacionInput = null
    control.cola = 0
    control.diezmosPendientes = 0
    control.tier = 'standard'
  })

  afterEach(() => {
    delete process.env.CREDITS_TREASURY_ADDRESS
    delete process.env.TEST_BUY_CREDITS
  })

  it('está oculta: otra billetera recibe 404 compra_no_disponible', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x00000000000000000000000000000000000000aa'
    delete process.env.TEST_BUY_CREDITS
    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(404)
    expect(body.code).toBe('compra_no_disponible')
  })

  it('responde 503 mientras no haya tesorería configurada', async () => {
    delete process.env.CREDITS_TREASURY_ADDRESS
    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(503)
    expect(body.code).toBe('tesoreria_no_configurada')
  })

  it('valida billetera y hash antes de consultar la cadena', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    const { res, body } = await comprar({ wallet: 'no-es-billetera', txHash: 'x' })
    expect(res.status).toBe(400)
    expect(body.code).toBe('datos_invalidos')
  })

  it('rechaza billetera no verificada antes de consultar la cadena', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(403)
    expect(body.code).toBe('missing_claim:passport_consistent')
    expect(control.pagos).toBe(0)
    expect(control.acreditacionInput).toBeNull()
    expect(control.diezmos).toEqual([])
  })

  it('con banda verificada cobra el precio publicado y es idempotente por referencia', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    control.identidad = { verificado: true, banda: 4, promedioBanda: 25541.21, bandCutsVersion: 1 }
    control.acreditacion = { ok: true, duplicada: false, saldo: 200 }

    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(200)
    // Promedio de la banda 4 (25 541,21 ÷ ancla 25 541,21 = 1,00 USDT por 100) → 200 créditos.
    expect(body.creditos).toBe(200)
    expect(body.regla).toBe('compra:banda:4@1')
    expect(body.gniBand).toBe(4)
    expect(body.bandCutsVersion).toBe(1)
    expect(body.saldo).toBe(200)
    expect(control.pagos).toBe(1)
    expect(control.acreditacionInput).toMatchObject({ motivo: 'compra', montoUSDT: 2 })
    expect(control.diezmos).toEqual([{ txHash: TX, montoUSDT: 2 }])
    expect(control.diezmosPendientes).toBe(1)
    expect(control.cola).toBe(1)

    control.acreditacion = { ok: true, duplicada: true, saldo: 200 }
    const repetida = await comprar({ wallet: WALLET, txHash: TX })
    expect(repetida.res.status).toBe(200)
    expect(repetida.body.duplicada).toBe(true)
    expect(repetida.body.saldo).toBe(200)
  })

  it('aplica el multiplicador del nivel profesional asignado por el servidor', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    control.identidad = { verificado: true, banda: 4, promedioBanda: 25541.21, bandCutsVersion: 1 }
    control.tier = 'professional'
    control.pago = { ok: true, monto: 2 }

    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(200)
    // Precio base 1,00 × 1,25 = 1,25 USDT/100 → 2 USDT dan 160 créditos.
    expect(body.creditos).toBe(160)
    expect(body.tier).toBe('professional')
    expect(body.precio_100_usdt).toBe(1.25)
    expect(body.regla).toBe('compra:banda:4@1:rol:professional')
    expect(control.acreditacionInput).toMatchObject({
      motivo: 'compra',
      creditos: 160,
      regla: 'compra:banda:4@1:rol:professional',
    })
  })

  it('ignora cualquier rol declarado por el cliente', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    control.identidad = { verificado: true, banda: 4, promedioBanda: 25541.21, bandCutsVersion: 1 }
    control.tier = 'standard'
    control.pago = { ok: true, monto: 2 }

    const { res, body } = await comprar({
      wallet: WALLET,
      txHash: TX,
      rol: 'institutional',
      tier: 'institutional',
      country: 'XX',
    })
    expect(res.status).toBe(200)
    expect(body.creditos).toBe(200)
    expect(body.regla).toBe('compra:banda:4@1')
  })

  it('falla cerrado si los cortes de la banda no son la versión conocida', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    control.identidad = { verificado: true, banda: 5, promedioBanda: 70514.33, bandCutsVersion: 2 }

    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(503)
    expect(body.code).toBe('banda_no_disponible')
    expect(control.pagos).toBe(0)
    expect(control.acreditacionInput).toBeNull()
  })

  it('falla cerrado si la billetera verificada no tiene banda', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    control.identidad = { verificado: true, banda: null, promedioBanda: null, bandCutsVersion: null }

    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(503)
    expect(body.code).toBe('banda_no_disponible')
    expect(control.pagos).toBe(0)
  })

  it('rechaza un pago que no coincide', async () => {
    process.env.CREDITS_TREASURY_ADDRESS = '0x1111111111111111111111111111111111111111'
    control.identidad = { verificado: true, banda: 4, promedioBanda: 25541.21, bandCutsVersion: 1 }
    control.pago = { ok: false, monto: null, motivo: 'no_coincide' }
    const { res, body } = await comprar({ wallet: WALLET, txHash: TX })
    expect(res.status).toBe(422)
    expect(body.code).toBe('no_coincide')
  })
})

describe('acreditación manual de créditos (sin cripto)', () => {
  async function otorgar(cuerpo: unknown, headers: Record<string, string> = {}) {
    const { POST } = await import('@/app/api/credits/grant/route')
    const res = await (POST as any)(
      new NextRequest('http://localhost/api/credits/grant', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(cuerpo),
      }),
    )
    return { res, body: await res.json() }
  }

  beforeEach(() => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO_SESION
    process.env.OPERATOR_WALLETS = OPERADOR
  })

  afterEach(() => {
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.OPERATOR_WALLETS
    delete process.env.SIVEL3_CREDITS_SECRET
  })

  it('exige sesión de billetera operadora y no acepta x-credits-secret', async () => {
    expect((await otorgar({ wallet: WALLET, credits: 100 })).res.status).toBe(401)
    expect(
      (await otorgar({ wallet: WALLET, credits: 100 }, { 'x-credits-secret': 'secreto' })).res.status,
    ).toBe(401)
    expect(
      (await otorgar({ wallet: WALLET, credits: 100 }, { cookie: cookieDe(OTRA_WALLET) })).res.status,
    ).toBe(403)

    delete process.env.OPERATOR_WALLETS
    expect((await otorgar({ wallet: WALLET, credits: 100 })).res.status).toBe(503)
  })

  it('valida billetera y monto antes de tocar el libro mayor', async () => {
    const headers = { cookie: cookieDe() }
    expect((await otorgar({ wallet: 'nope', credits: 100 }, headers)).res.status).toBe(400)
    expect((await otorgar({ wallet: WALLET, credits: 0 }, headers)).res.status).toBe(400)
    expect((await otorgar({ wallet: WALLET, credits: 1.5 }, headers)).res.status).toBe(400)
  })

  it('acredita con una referencia estable y es idempotente', async () => {
    const headers = { cookie: cookieDe() }
    control.acreditacion = { ok: true, duplicada: false, saldo: 4000 }
    const { res, body } = await otorgar(
      { wallet: WALLET, credits: 4000, reason: 'estipendio', reference: `estipendio:2026-11:${WALLET}` },
      headers,
    )
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ creditos: 4000, motivo: 'estipendio', duplicada: false, saldo: 4000 })

    control.acreditacion = { ok: true, duplicada: true, saldo: 4000 }
    const repetida = await otorgar(
      { wallet: WALLET, credits: 4000, reason: 'estipendio', reference: `estipendio:2026-11:${WALLET}` },
      headers,
    )
    expect(repetida.body.duplicada).toBe(true)
  })
})

describe('estipendio mensual del documentador', () => {
  async function estipendio(secreto?: string) {
    const { POST } = await import('@/app/api/credits/stipend/route')
    const res = await (POST as any)(
      new Request('http://localhost/api/credits/stipend', {
        method: 'POST',
        headers: secreto ? { 'x-stipend-secret': secreto } : {},
      }),
    )
    return { res, body: await res.json() }
  }

  afterEach(() => {
    delete process.env.SIVEL3_STIPEND_SECRET
    delete process.env.DOCUMENTER_WALLETS
  })

  it('no existe sin secreto configurado y rechaza un secreto equivocado', async () => {
    delete process.env.SIVEL3_STIPEND_SECRET
    expect((await estipendio('x')).res.status).toBe(503)

    process.env.SIVEL3_STIPEND_SECRET = 'secreto-largo-de-prueba-1234567890'
    expect((await estipendio('otro')).res.status).toBe(401)
  })

  it('acredita a cada documentador y reporta el mes', async () => {
    process.env.SIVEL3_STIPEND_SECRET = 'secreto-largo-de-prueba-1234567890'
    process.env.DOCUMENTER_WALLETS = `${WALLET},0x1111111111111111111111111111111111111111`
    control.acreditacion = { ok: true, duplicada: false, saldo: 4000 }
    const { res, body } = await estipendio('secreto-largo-de-prueba-1234567890')
    expect(res.status).toBe(200)
    expect(body.month).toMatch(/^\d{4}-\d{2}$/)
    expect(body.acreditados).toHaveLength(2)
    expect(body.creditos).toBe(4000)
  })
})
