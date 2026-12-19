// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  cobrarOperacion: vi.fn(),
  consumirVista: vi.fn(),
  db: { mock: true },
}))

vi.mock('@/lib/cobros', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/cobros')>()
  return { ...real, cobrarOperacion: mocks.cobrarOperacion }
})

vi.mock('@/lib/quota', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/quota')>()
  return { ...real, consumirVista: mocks.consumirVista }
})

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => mocks.db,
}))

const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'

async function consumir(opciones: Parameters<Awaited<typeof import('@/lib/filtros')>['consumirCambioDeFiltro']>[1]) {
  const { consumirCambioDeFiltro } = await import('@/lib/filtros')
  return consumirCambioDeFiltro(mocks.db as never, opciones)
}

describe('lib/filtros — cuota anónima y cobro con billetera (VISION.md §5)', () => {
  beforeEach(() => {
    mocks.cobrarOperacion.mockReset()
    mocks.consumirVista.mockReset()
  })

  it('sin billetera cuenta el cambio por IP y día, con tope de 5', async () => {
    mocks.consumirVista.mockResolvedValueOnce({ permitido: true, restantes: 4 })
    const primero = await consumir({ ip: '2001:db8::1' })
    expect(primero).toEqual({ permitido: true, wallet: null, restantes: 4 })
    const [, sujeto, periodo, limite] = mocks.consumirVista.mock.calls[0]!
    expect(sujeto).toBe('filtro:ip:2001:db8::1')
    expect(periodo).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(limite).toBe(5)

    mocks.consumirVista.mockResolvedValueOnce({ permitido: false, restantes: 0 })
    const sexto = await consumir({ ip: '2001:db8::1' })
    expect(sexto).toEqual({ permitido: false, code: 'cuota_filtro', requiereBilletera: true })
  })

  it('con billetera cobra 2 créditos por cambio con regla versionada', async () => {
    mocks.cobrarOperacion.mockResolvedValueOnce({ ok: true, saldo: 98, regla: 'filtro:v3' })
    const resultado = await consumir({ wallet: WALLET, ip: '203.0.113.7' })
    expect(resultado).toEqual({ permitido: true, wallet: WALLET, saldo: 98 })
    expect(mocks.consumirVista).not.toHaveBeenCalled()

    const opciones = mocks.cobrarOperacion.mock.calls[0]![1]
    expect(opciones).toMatchObject({
      wallet: WALLET,
      creditos: 2,
      motivo: 'filtro',
      regla: 'filtro:v3',
    })
    expect(opciones.referencia).toMatch(/^filtro:0x84272a/)
  })

  it('sin saldo responde creditos_insuficientes con el costo', async () => {
    mocks.cobrarOperacion.mockResolvedValueOnce({ ok: false, saldo: 1, regla: 'filtro:v3' })
    const resultado = await consumir({ wallet: WALLET, ip: '203.0.113.7' })
    expect(resultado).toEqual({
      permitido: false,
      code: 'creditos_insuficientes',
      saldo: 1,
      creditos: 2,
    })
  })

  it('la ruta POST /api/cases/filtro traduce los 402 y falla abierto si la tabla no responde', async () => {
    const { POST } = await import('@/app/api/cases/filtro/route')
    const peticion = () =>
      new Request('http://localhost/api/cases/filtro', { method: 'POST' }) as unknown as NextRequest

    mocks.consumirVista.mockResolvedValueOnce({ permitido: false, restantes: 0 })
    const sinCuota = await POST(peticion())
    expect(sinCuota.status).toBe(402)
    expect(await sinCuota.json()).toMatchObject({
      code: 'cuota_filtro',
      requiere_billetera: true,
    })

    mocks.consumirVista.mockResolvedValueOnce({ permitido: true, restantes: 3 })
    const ok = await POST(peticion())
    expect(ok.status).toBe(200)
    expect(await ok.json()).toMatchObject({ permitido: true, restantes: 3 })

    mocks.consumirVista.mockRejectedValueOnce(new Error('db caída'))
    const degradado = await POST(peticion())
    expect(degradado.status).toBe(200)
    expect(await degradado.json()).toMatchObject({ permitido: true, degradado: true })
  })
})
