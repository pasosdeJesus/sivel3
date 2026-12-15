// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const WALLET = '0x84272A6dD0D5fE9ea2Ab28Cf96e72f4F7da00C5C'

const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

function respuesta(cuerpo: unknown, status = 200) {
  return {
    ok: status < 400,
    status,
    json: async () => cuerpo,
  } as unknown as Response
}

describe('useCreditos', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('trae el saldo de la billetera en minúsculas y lo expone', async () => {
    mockFetch.mockResolvedValueOnce(respuesta({ wallet: WALLET.toLowerCase(), credits: 80 }))
    const { useCreditos } = await import('@/hooks/useCreditos')
    const { result } = renderHook(() => useCreditos(WALLET))

    await waitFor(() => expect(result.current.creditos).toBe(80))
    expect(mockFetch).toHaveBeenCalledWith(
      `/api/credits/balance?wallet=${WALLET.toLowerCase()}`,
      expect.objectContaining({ credentials: 'same-origin' }),
    )
  })

  it('sin billetera no consulta; con error de red deja el saldo en null', async () => {
    const { useCreditos } = await import('@/hooks/useCreditos')
    const vacia = renderHook(() => useCreditos(null))
    expect(vacia.result.current.creditos).toBeNull()
    expect(mockFetch).not.toHaveBeenCalled()

    mockFetch.mockRejectedValueOnce(new Error('sin red'))
    const { result } = renderHook(() => useCreditos(WALLET))
    await waitFor(() => expect(result.current.cargando).toBe(false))
    expect(result.current.creditos).toBeNull()
  })

  it('se refresca cuando una operación avisa un cambio de créditos', async () => {
    mockFetch
      .mockResolvedValueOnce(respuesta({ credits: 100 }))
      .mockResolvedValueOnce(respuesta({ credits: 96 }))
    const { avisarCreditos } = await import('@/lib/creditosEventos')
    const { useCreditos } = await import('@/hooks/useCreditos')
    const { result } = renderHook(() => useCreditos(WALLET))
    await waitFor(() => expect(result.current.creditos).toBe(100))

    avisarCreditos()
    await waitFor(() => expect(result.current.creditos).toBe(96))
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('un 500 deja el saldo en null en vez de inventarlo', async () => {
    mockFetch.mockResolvedValueOnce(respuesta({ error: 'x' }, 500))
    const { useCreditos } = await import('@/hooks/useCreditos')
    const { result } = renderHook(() => useCreditos(WALLET))
    await waitFor(() => expect(result.current.cargando).toBe(false))
    expect(result.current.creditos).toBeNull()
  })
})
