// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'es' }),
}))

import OperadorAdministracionPage from '@/app/[locale]/operador/administracion/page'

const fetchOriginal = global.fetch

describe('OperadorAdministracionPage', () => {
  afterEach(() => {
    global.fetch = fetchOriginal
    vi.restoreAllMocks()
  })

  it('muestra los formularios administrativos y envía la operación sin cabecera secreta', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ wallet: '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c', creditos: 10 }),
    }) as any

    render(<OperadorAdministracionPage />)

    expect(screen.getByText('Administración del operador')).toBeInTheDocument()
    expect(screen.getByTestId('admin-tier-wallet')).toBeInTheDocument()
    expect(screen.getByTestId('admin-acreditacion-wallet')).toBeInTheDocument()
    expect(screen.getByTestId('admin-anonimizacion-person')).toBeInTheDocument()
    expect(screen.getByTestId('admin-notas-id')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('admin-creditos-wallet'), {
      target: { value: '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C' },
    })
    fireEvent.change(screen.getByTestId('admin-creditos-amount'), { target: { value: '10' } })
    fireEvent.click(screen.getByTestId('admin-creditos-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, init] = (global.fetch as any).mock.calls[0]
    expect(url).toBe('/api/credits/grant')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'content-type': 'application/json' })
    expect(JSON.parse(init.body)).toMatchObject({
      wallet: '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C',
      credits: 10,
      reason: 'ajuste',
    })
    expect(await screen.findByTestId('admin-creditos-result')).toHaveTextContent('creditos')
  })
})
