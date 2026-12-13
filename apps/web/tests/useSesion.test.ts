// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const WALLET_MIN = WALLET.toLowerCase()
const OTRA = '0x9f636e5653b649b44c9375e6e103600ae55af979'

const mocks = vi.hoisted(() => ({
  estadoSesion: vi.fn(),
  entrarConBilletera: vi.fn(),
  salirDeSesion: vi.fn(),
}))

vi.mock('@/lib/sesionClient', () => ({
  estadoSesion: mocks.estadoSesion,
  entrarConBilletera: mocks.entrarConBilletera,
  salirDeSesion: mocks.salirDeSesion,
}))

vi.mock('@/contexts/WalletContext', () => ({
  useWallet: () => (globalThis as unknown as Record<string, any>).__walletState,
}))

const anonima = { autenticado: false, wallet: null }

async function montar() {
  const { useSesion } = await import('@/hooks/useSesion')
  return renderHook(() => useSesion())
}

describe('useSesion', () => {
  beforeEach(() => {
    mocks.estadoSesion.mockReset().mockResolvedValue(anonima)
    mocks.entrarConBilletera.mockReset()
    mocks.salirDeSesion.mockReset().mockResolvedValue({ ok: true })
    ;(globalThis as unknown as Record<string, any>).__walletState = {
      isConnected: true,
      effectiveAddress: WALLET,
      provider: { request: vi.fn() },
    }
  })

  it('sólo está activa para la billetera de la cookie', async () => {
    mocks.estadoSesion.mockResolvedValue({ autenticado: true, wallet: OTRA })
    const { result } = await montar()
    await waitFor(() => expect(result.current.cargando).toBe(false))
    expect(result.current.activa).toBe(false)

    mocks.estadoSesion.mockResolvedValue({ autenticado: true, wallet: WALLET_MIN })
    const segundo = await montar()
    await waitFor(() => expect(segundo.result.current.activa).toBe(true))
  })

  it('entra con la billetera efectiva y expone el fallo', async () => {
    mocks.entrarConBilletera.mockResolvedValue({
      ok: true,
      sesion: { autenticado: true, wallet: WALLET_MIN, claims: { donor: true } },
    })
    const { result } = await montar()
    await waitFor(() => expect(result.current.cargando).toBe(false))

    let entro = false
    await act(async () => {
      entro = await result.current.entrar()
    })
    expect(entro).toBe(true)
    expect(result.current.activa).toBe(true)
    expect(mocks.entrarConBilletera).toHaveBeenCalledWith({
      provider: (globalThis as unknown as Record<string, any>).__walletState.provider,
      address: WALLET,
    })

    mocks.entrarConBilletera.mockResolvedValue({ ok: false, motivo: 'rechazada' })
    await act(async () => {
      entro = await result.current.entrar()
    })
    expect(entro).toBe(false)
    expect(result.current.error).toBe('rechazada')
  })

  it('no intenta entrar sin billetera conectada', async () => {
    ;(globalThis as unknown as Record<string, any>).__walletState = {
      isConnected: false,
      effectiveAddress: null,
      provider: null,
    }
    const { result } = await montar()
    await waitFor(() => expect(result.current.cargando).toBe(false))

    await act(async () => {
      await result.current.entrar()
    })
    expect(mocks.entrarConBilletera).not.toHaveBeenCalled()
    expect(result.current.error).toBe('sin_proveedor')
  })

  it('al salir pregunta otra vez el estado al servidor', async () => {
    const { result } = await montar()
    await waitFor(() => expect(result.current.cargando).toBe(false))
    ;(globalThis as unknown as Record<string, any>).__walletState = {
      isConnected: true,
      effectiveAddress: WALLET,
      provider: null,
    }

    await act(async () => {
      await result.current.salir()
    })
    expect(mocks.salirDeSesion).toHaveBeenCalledTimes(1)
    expect(mocks.estadoSesion).toHaveBeenCalledTimes(2)
  })
})
