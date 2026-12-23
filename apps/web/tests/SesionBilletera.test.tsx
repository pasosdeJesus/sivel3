// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'

vi.mock('@/contexts/WalletContext', () => ({
  useWallet: () => (globalThis as unknown as Record<string, any>).__walletState,
}))

vi.mock('@/hooks/useSesion', () => ({
  useSesion: () => (globalThis as unknown as Record<string, any>).__sesionState,
}))

vi.mock('@/hooks/useCreditos', () => ({
  useCreditos: () => (globalThis as unknown as Record<string, any>).__creditosState,
}))

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: (globalThis as unknown as Record<string, any>).__locale }),
  usePathname: () => '/es/cases/osmmap',
}))

const estado = () => (globalThis as unknown as Record<string, any>).__sesionState
const billetera = () => (globalThis as unknown as Record<string, any>).__walletState

describe('SesionBilletera', () => {
  beforeEach(() => {
    ;(globalThis as unknown as Record<string, any>).__locale = 'es'
    ;(globalThis as unknown as Record<string, any>).__creditosState = {
      creditos: 100,
      cargando: false,
      refrescar: vi.fn(),
    }
    ;(globalThis as unknown as Record<string, any>).__walletState = {
      isConnected: true,
      effectiveAddress: WALLET,
      provider: { request: vi.fn() },
    }
    ;(globalThis as unknown as Record<string, any>).__sesionState = {
      sesion: { autenticado: false, wallet: null },
      activa: false,
      cargando: false,
      ocupado: false,
      error: null,
      entrar: vi.fn(),
      salir: vi.fn(),
    }
  })

  it('no se muestra sin billetera conectada', async () => {
    billetera().isConnected = false
    billetera().effectiveAddress = null
    const { default: SesionBilletera } = await import('@/components/SesionBilletera')
    const { container } = render(<SesionBilletera />)
    expect(container).toBeEmptyDOMElement()
  })

  it('con sesión activa muestra los créditos, no un distintivo de sesión ni la dirección', async () => {
    estado().activa = true
    estado().sesion = { autenticado: true, wallet: WALLET.toLowerCase() }

    const { default: SesionBilletera } = await import('@/components/SesionBilletera')
    render(<SesionBilletera />)

    expect(screen.getByTestId('sesion-billetera')).toHaveAttribute('data-sesion', 'activa')
    expect(screen.getByTestId('wallet-credits')).toHaveTextContent('100 créditos')
    // La dirección ya la muestra la píldora de la billetera: aquí no se repite.
    expect(screen.queryByText(/0x8427/i)).toBeNull()
    // Ni botón de entrar ni de salir aparte.
    expect(screen.queryByTestId('sesion-entrar')).toBeNull()
    expect(screen.queryByText(/Sesión activa/i)).toBeNull()
    expect(screen.queryByText(/Salir/)).toBeNull()
  })

  it('mientras la entrada automática no ha terminado ofrece el respaldo y lo llama', async () => {
    const { default: SesionBilletera } = await import('@/components/SesionBilletera')
    render(<SesionBilletera />)

    expect(screen.getByTestId('sesion-billetera')).toHaveAttribute('data-sesion', 'anonima')
    const boton = screen.getByTestId('sesion-entrar')
    expect(boton).toHaveTextContent('Entrar con la billetera')
    expect(screen.queryByTestId('wallet-credits')).toBeNull()
    fireEvent.click(boton)
    expect(estado().entrar).toHaveBeenCalledTimes(1)
  })

  it('traduce el motivo del fallo en vez de mostrarlo crudo', async () => {
    estado().error = 'rechazada'
    const { default: SesionBilletera } = await import('@/components/SesionBilletera')
    render(<SesionBilletera />)
    expect(screen.getByRole('alert')).toHaveTextContent('Rechazaste la firma')
  })
})
