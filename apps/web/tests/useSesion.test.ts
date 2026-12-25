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

async function montar(opciones?: { autoEntrar?: boolean }) {
  const { useSesion } = await import('@/hooks/useSesion')
  return renderHook(() => useSesion(opciones))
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

  it('no está activa cuando la cookie es de otra billetera', async () => {
    mocks.estadoSesion.mockResolvedValue({ autenticado: true, wallet: OTRA })
    // La cookie no sirve para esta billetera: se ofrece la entrada, y aquí la rechazamos.
    mocks.entrarConBilletera.mockResolvedValue({ ok: false, motivo: 'rechazada' })
    const { result } = await montar()
    await waitFor(() => expect(result.current.cargando).toBe(false))
    expect(result.current.activa).toBe(false)
  })

  it('no pide otra firma cuando la sesión ya es de esta billetera', async () => {
    mocks.estadoSesion.mockResolvedValue({ autenticado: true, wallet: WALLET_MIN })
    const { result } = await montar()
    await waitFor(() => expect(result.current.activa).toBe(true))
    expect(mocks.entrarConBilletera).not.toHaveBeenCalled()
  })

  it('entra sola al conectar la billetera, sin pulsar nada', async () => {
    mocks.entrarConBilletera.mockResolvedValue({
      ok: true,
      sesion: { autenticado: true, wallet: WALLET_MIN, claims: { donor: true } },
    })
    const { result } = await montar()

    await waitFor(() => expect(result.current.activa).toBe(true))
    expect(mocks.entrarConBilletera).toHaveBeenCalledTimes(1)
    expect(mocks.entrarConBilletera).toHaveBeenCalledWith({
      provider: (globalThis as unknown as Record<string, any>).__walletState.provider,
      address: WALLET,
    })
  })

  it('si el usuario rechaza la firma no la repite sola y expone el motivo', async () => {
    mocks.entrarConBilletera.mockResolvedValue({ ok: false, motivo: 'rechazada' })
    const { result } = await montar()

    await waitFor(() => expect(result.current.error).toBe('rechazada'))
    expect(mocks.entrarConBilletera).toHaveBeenCalledTimes(1)
    expect(result.current.activa).toBe(false)

    // Un clic manual sí vuelve a intentarlo (es el respaldo del componente).
    await act(async () => {
      await result.current.entrar()
    })
    expect(mocks.entrarConBilletera).toHaveBeenCalledTimes(2)
  })

  it('con autoEntrar:false no firma sola (lo usa el botón de la billetera)', async () => {
    const { result } = await montar({ autoEntrar: false })
    await waitFor(() => expect(result.current.cargando).toBe(false))
    expect(mocks.entrarConBilletera).not.toHaveBeenCalled()
    expect(result.current.activa).toBe(false)
  })

  it('no intenta entrar sin billetera conectada', async () => {
    ;(globalThis as unknown as Record<string, any>).__walletState = {
      isConnected: false,
      effectiveAddress: null,
      provider: null,
    }
    const { result } = await montar()
    await waitFor(() => expect(result.current.cargando).toBe(false))
    expect(mocks.entrarConBilletera).not.toHaveBeenCalled()

    await act(async () => {
      await result.current.entrar()
    })
    expect(mocks.entrarConBilletera).not.toHaveBeenCalled()
    expect(result.current.error).toBe('sin_proveedor')
  })

  it('al reconectar tras recargar usa la sesión existente sin pedir otra firma', async () => {
    ;(globalThis as unknown as Record<string, any>).__walletState = {
      isConnected: false,
      effectiveAddress: null,
      provider: null,
    }
    mocks.estadoSesion.mockResolvedValue({ autenticado: true, wallet: WALLET_MIN })
    const { useSesion } = await import('@/hooks/useSesion')
    const { renderHook } = await import('@testing-library/react')
    const { result, rerender } = renderHook(() => useSesion())
    await waitFor(() => expect(result.current.cargando).toBe(false))

    ;(globalThis as unknown as Record<string, any>).__walletState = {
      isConnected: true,
      effectiveAddress: WALLET,
      provider: { request: vi.fn() },
    }
    rerender()

    await waitFor(() => expect(result.current.activa).toBe(true))
    expect(mocks.entrarConBilletera).not.toHaveBeenCalled()
  })

  it('al salir borra la cookie en el servidor y no vuelve a firmar sola', async () => {
    mocks.entrarConBilletera.mockResolvedValue({
      ok: true,
      sesion: { autenticado: true, wallet: WALLET_MIN },
    })
    const { result } = await montar()
    await waitFor(() => expect(result.current.activa).toBe(true))

    await act(async () => {
      await result.current.salir()
    })
    expect(mocks.salirDeSesion).toHaveBeenCalledTimes(1)
    expect(result.current.activa).toBe(false)
    expect(mocks.entrarConBilletera).toHaveBeenCalledTimes(1)
  })
})
