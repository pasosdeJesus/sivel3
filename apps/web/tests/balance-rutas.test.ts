import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetRateLimits } from '@/lib/rateLimit'

const control = vi.hoisted(() => ({
  cuota: { ok: true, duplicada: false, saldo: 100, periodo: '2026-12', monto: 100 },
  bono: { ok: true, duplicada: false, saldo: 500 },
  identidad: { verificado: false } as { verificado: boolean },
  fallaIdentidad: false,
  bonosReclamados: [] as string[],
}))

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => ({}) }))
vi.mock('@/lib/learnTgPartner', () => ({
  identidadEnLearnTg: async () => {
    if (control.fallaIdentidad) throw new Error('learn.tg caído')
    return control.identidad
  },
}))
vi.mock('@/lib/creditos', async () => {
  const real = await vi.importActual<typeof import('@/lib/creditos')>('@/lib/creditos')
  return {
    ...real,
    cuotaMensual: async () => control.cuota,
    reclamarBonoBienvenida: async (_db: unknown, wallet: string) => {
      control.bonosReclamados.push(wallet)
      return control.bono
    },
  }
})

const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'

async function consultar(wallet = WALLET) {
  const { GET } = await import('@/app/api/credits/balance/route')
  const res = await GET(
    new Request(`http://localhost/api/credits/balance?wallet=${wallet}`) as any,
  )
  return { res, body: await res.json() }
}

describe('GET /api/credits/balance', () => {
  beforeEach(() => {
    resetRateLimits()
    control.cuota = { ok: true, duplicada: false, saldo: 100, periodo: '2026-12', monto: 100 }
    control.bono = { ok: true, duplicada: false, saldo: 500 }
    control.identidad = { verificado: false }
    control.fallaIdentidad = false
    control.bonosReclamados = []
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('rechaza billetera inválida', async () => {
    const { res, body } = await consultar('no-es-billetera')
    expect(res.status).toBe(400)
    expect(body.code).toBe('datos_invalidos')
  })

  it('billetera no verificada no recibe bono', async () => {
    const { res, body } = await consultar()
    expect(res.status).toBe(200)
    expect(body.credits).toBe(100)
    expect(body.bienvenida).toBeUndefined()
    expect(control.bonosReclamados).toEqual([])
  })

  it('billetera verificada recibe el bono de 400 una sola vez', async () => {
    control.identidad = { verificado: true }
    const primera = await consultar()
    expect(primera.res.status).toBe(200)
    expect(primera.body.credits).toBe(500)
    expect(primera.body.bienvenida).toBe(400)
    expect(control.bonosReclamados).toEqual([WALLET])

    control.bono = { ok: true, duplicada: true, saldo: 500 }
    const repetida = await consultar()
    expect(repetida.res.status).toBe(200)
    expect(repetida.body.credits).toBe(500)
    expect(repetida.body.bienvenida).toBeUndefined()
  })

  it('si learn.tg falla conserva el saldo de la cuota sin bono', async () => {
    control.identidad = { verificado: true }
    control.fallaIdentidad = true
    const { res, body } = await consultar()
    expect(res.status).toBe(200)
    expect(body.credits).toBe(100)
    expect(body.bienvenida).toBeUndefined()
    expect(control.bonosReclamados).toEqual([])
  })
})
