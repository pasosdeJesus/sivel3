// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

import EmbudoPrealertas from '@/components/EmbudoPrealertas'

const fetchOriginal = global.fetch

describe('EmbudoPrealertas', () => {
  afterEach(() => {
    global.fetch = fetchOriginal
    vi.restoreAllMocks()
  })

  it('muestra el total y las etapas cuando la API responde al operador', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        total: 5,
        stages: [
          { status: 'draft', count: 1, percent: 20 },
          { status: 'pending', count: 3, percent: 60 },
          { status: 'rejected', count: 1, percent: 20 },
        ],
        by_status: { draft: 1, pending: 3, rejected: 1 },
      }),
    }) as any

    render(<EmbudoPrealertas locale="es" />)

    expect(await screen.findByTestId('prealert-funnel')).toBeInTheDocument()
    expect(screen.getByTestId('prealert-funnel-pending')).toHaveTextContent('3 (60%)')
    expect(screen.getByTestId('prealert-funnel-draft')).toHaveTextContent('Borradores')
  })

  it('no se muestra a billeteras sin sesión de operador', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 401 }) as any

    render(<EmbudoPrealertas locale="es" />)

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    expect(screen.queryByTestId('prealert-funnel')).toBeNull()
  })
})
