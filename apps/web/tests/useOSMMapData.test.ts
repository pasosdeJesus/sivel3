// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

const toast = vi.fn()
vi.mock('@pasosdejesus/m/shadcn-components/ui/use-toast', () => ({
  useToast: () => ({ toast }),
}))

function json(cuerpo: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => cuerpo } as unknown as Response
}

describe('useOSMMapData — el filtro se aplica, no se teclea (VISION.md §5, R-#17)', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    toast.mockReset()
    mockFetch.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/departments')) return json([{ id: '1', nombre: 'Antioquia' }])
      if (url.startsWith('/api/categories')) return json([])
      if (url.startsWith('/api/alleged-perpetrators')) return json([])
      if (url.startsWith('/api/regions')) return json([{ id: 1, name: 'Colombia' }])
      if (url.startsWith('/api/cases/ventana')) return json({ ventana: { desde: null, hasta: null, activa: false } })
      if (url.startsWith('/api/cases/filtro')) return json({ permitido: true, restantes: 4 })
      return json({})
    })
  })

  it('editar el filtro no consulta ni cobra; sólo «Filtrar» cambia appliedFilters', async () => {
    const { useOSMMapData } = await import('@/app/[locale]/cases/osmmap/hooks/useOSMMapData')
    const { result } = renderHook(() => useOSMMapData('es'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    const llamadasAntes = mockFetch.mock.calls.length
    act(() => {
      result.current.handleFilterChange('filtro[fechaini]', '2025-01-01')
      result.current.handleFilterChange('filtro[fechaini]', '2025')
    })
    expect(result.current.filters['filtro[fechaini]']).toBe('2025')
    // Escribir el año a medias no dispara ninguna petición.
    expect(mockFetch.mock.calls.length).toBe(llamadasAntes)

    await act(async () => {
      await result.current.applyFilters()
    })
    expect(mockFetch.mock.calls.some(([u]) => String(u) === '/api/cases/filtro')).toBe(true)
    expect(result.current.appliedFilters['filtro[fechaini]']).toBe('2025')

    // Repetir el mismo filtro no vuelve a cobrar.
    const posteos = mockFetch.mock.calls.filter(([u]) => String(u) === '/api/cases/filtro').length
    await act(async () => {
      await result.current.applyFilters()
    })
    expect(mockFetch.mock.calls.filter(([u]) => String(u) === '/api/cases/filtro').length).toBe(posteos)
  })

  it('si la cuota anónima se agotó, avisa y no aplica el filtro', async () => {
    mockFetch.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/departments')) return json([])
      if (url.startsWith('/api/categories')) return json([])
      if (url.startsWith('/api/alleged-perpetrators')) return json([])
      if (url.startsWith('/api/regions')) return json([])
      if (url.startsWith('/api/cases/ventana')) return json({ ventana: null })
      if (url.startsWith('/api/cases/filtro')) {
        return json({ code: 'cuota_filtro', requiere_billetera: true }, 402)
      }
      return json({})
    })
    const { useOSMMapData } = await import('@/app/[locale]/cases/osmmap/hooks/useOSMMapData')
    const { result } = renderHook(() => useOSMMapData('es'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    act(() => {
      result.current.handleFilterChange('filtro[departamento_id]', '1')
    })
    let aplicado = true
    await act(async () => {
      aplicado = await result.current.applyFilters()
    })
    expect(aplicado).toBe(false)
    expect(result.current.appliedFilters['filtro[departamento_id]']).toBe('')
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        description: expect.stringContaining('Conecta tu billetera'),
      }),
    )
  })
})
