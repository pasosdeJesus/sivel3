// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'

import {
  SESION_ANONIMA,
  entrarConBilletera,
  estadoSesion,
  salirDeSesion,
} from '@/lib/sesionClient'

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const DOMINIO = 'localhost:4000'

const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

function jsonResponse(cuerpo: unknown, init: { status?: number } = {}) {
  return {
    ok: (init.status ?? 200) < 400,
    status: init.status ?? 200,
    json: async () => cuerpo,
  } as unknown as Response
}

function proveedorFirma(firma: string | null = '0xfirma') {
  const llamadas: { method: string; params?: unknown[] }[] = []
  return {
    llamadas,
    request: async (args: { method: string; params?: unknown[] }) => {
      llamadas.push(args)
      if (firma === null) throw new Error('User rejected the request')
      return firma
    },
  }
}

describe('lib/sesionClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('pregunta el estado y cae a anónima sin cookie o con error de red', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ autenticado: false }))
    expect(await estadoSesion()).toMatchObject({ ...SESION_ANONIMA })

    mockFetch.mockRejectedValueOnce(new Error('sin red'))
    expect(await estadoSesion()).toMatchObject({ ...SESION_ANONIMA })

    mockFetch.mockResolvedValueOnce(
      jsonResponse({ autenticado: true, wallet: WALLET, operador: true, claims: { donor: true }, gniBand: 2 }),
    )
    expect(await estadoSesion()).toMatchObject({
      autenticado: true,
      wallet: WALLET.toLowerCase(),
      operador: true,
      claims: { donor: true },
      gniBand: 2,
    })
  })

  it('entra firmando un mensaje SIWE con el nonce del servidor', async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse({ nonce: 'nonce-1', domain: DOMINIO, chainId: 11142220 }))
      .mockResolvedValueOnce(
        jsonResponse({ autenticado: true, wallet: WALLET, claims: null, gniBand: null }),
      )
    const proveedor = proveedorFirma()

    const resultado = await entrarConBilletera({
      provider: proveedor,
      address: WALLET,
      origin: `http://${DOMINIO}`,
    })

    expect(resultado.ok).toBe(true)
    const firma = proveedor.llamadas[0]!
    expect(firma.method).toBe('personal_sign')
    const mensaje = String(firma.params?.[0])
    expect(mensaje).toContain(`http://${DOMINIO}`)
    expect(mensaje).toContain('Nonce: nonce-1')
    expect(firma.params?.[1]).toBe(WALLET)

    const envio = mockFetch.mock.calls[1]!
    expect(envio[0]).toBe('/api/session')
    expect(envio[1].method).toBe('POST')
    const cuerpo = JSON.parse(String(envio[1].body))
    expect(cuerpo.message).toBe(mensaje)
    expect(cuerpo.signature).toBe('0xfirma')
  })

  it('distingue firma rechazada, falta de nonce, falta de secreto y verificación fallida', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ nonce: 'n', domain: DOMINIO, chainId: 1 }))
    expect(
      await entrarConBilletera({ provider: proveedorFirma(null), address: WALLET, origin: `http://${DOMINIO}` }),
    ).toMatchObject({ ok: false, motivo: 'rechazada' })

    mockFetch.mockRejectedValueOnce(new Error('sin red'))
    expect(
      await entrarConBilletera({ provider: proveedorFirma(), address: WALLET, origin: `http://${DOMINIO}` }),
    ).toMatchObject({ ok: false, motivo: 'red' })

    mockFetch.mockResolvedValueOnce(jsonResponse({ error: 'x' }, { status: 500 }))
    expect(
      await entrarConBilletera({ provider: proveedorFirma(), address: WALLET, origin: `http://${DOMINIO}` }),
    ).toMatchObject({ ok: false, motivo: 'sin_nonce' })

    mockFetch
      .mockResolvedValueOnce(jsonResponse({ nonce: 'n', domain: DOMINIO, chainId: 1 }))
      .mockResolvedValueOnce(jsonResponse({ code: 'sesion_no_configurada' }, { status: 503 }))
    expect(
      await entrarConBilletera({ provider: proveedorFirma(), address: WALLET, origin: `http://${DOMINIO}` }),
    ).toMatchObject({ ok: false, motivo: 'sin_secreto', status: 503 })

    mockFetch
      .mockResolvedValueOnce(jsonResponse({ nonce: 'n', domain: DOMINIO, chainId: 1 }))
      .mockResolvedValueOnce(jsonResponse({ code: 'siwe_domain' }, { status: 401 }))
    expect(
      await entrarConBilletera({ provider: proveedorFirma(), address: WALLET, origin: `http://${DOMINIO}` }),
    ).toMatchObject({ ok: false, motivo: 'no_verificada', code: 'siwe_domain' })

    expect(
      await entrarConBilletera({ provider: null, address: WALLET, origin: `http://${DOMINIO}` }),
    ).toMatchObject({ ok: false, motivo: 'sin_proveedor' })
  })

  it('cierra la sesión con DELETE', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ autenticado: false }))
    expect(await salirDeSesion()).toEqual({ ok: true })
    expect(mockFetch.mock.calls[0]![1].method).toBe('DELETE')
  })
})
