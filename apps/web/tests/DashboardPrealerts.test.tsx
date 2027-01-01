// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const PROVIDER = { request: vi.fn() }

const mocks = vi.hoisted(() => ({
  convertPreAlert: vi.fn(),
  toast: vi.fn(),
  push: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'es' }),
  useRouter: () => ({ push: mocks.push }),
}))

vi.mock('@/contexts/WalletContext', () => ({
  useWallet: () => ({
    isConnected: true,
    effectiveAddress: WALLET,
    provider: PROVIDER,
  }),
}))

vi.mock('@/hooks/usePreAlerts', () => ({
  usePreAlerts: () => ({ convertPreAlert: mocks.convertPreAlert }),
}))

vi.mock('@pasosdejesus/m/shadcn-components/ui/use-toast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}))

import DashboardPage from '@/app/[locale]/dashboard/page'

const fetchOriginal = global.fetch

describe('DashboardPage', () => {
  beforeEach(() => {
    mocks.convertPreAlert.mockReset()
    mocks.convertPreAlert.mockResolvedValue({ success: true, requires_editor: true })
    mocks.toast.mockReset()
    mocks.push.mockReset()
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        pre_alerts: [
          {
            id: 42,
            titulo: 'Prealerta de prueba',
            status: 'reserved',
            departamento: 'Putumayo',
            municipio: 'Mocoa',
            conversion_deadline: '2099-12-31T00:00:00Z',
          },
        ],
      }),
    })) as any
  })

  afterEach(() => {
    global.fetch = fetchOriginal
    vi.restoreAllMocks()
  })

  it('permite convertir una prealerta reservada sin ir al mapa', async () => {
    render(<DashboardPage />)

    const boton = await screen.findByTestId('prealerta-convertir-42')
    expect(screen.queryByText(/Ver en mapa para convertir/i)).toBeNull()

    fireEvent.change(screen.getByTestId('prealerta-notas-42'), {
      target: { value: 'Dato adicional' },
    })
    fireEvent.click(boton)

    await waitFor(() =>
      expect(mocks.convertPreAlert).toHaveBeenCalledWith(
        42,
        WALLET,
        PROVIDER,
        'Dato adicional',
      ),
    )
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/es/casos/nuevo?prealerta=42'),
    )
    expect(global.fetch).toHaveBeenCalledWith(
      `/api/pre-alerts?wallet=${WALLET}&limit=100`,
    )
  })
})
