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

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: (globalThis as unknown as Record<string, any>).__locale }),
}))

const estado = () => (globalThis as unknown as Record<string, any>).__sesionState
const billetera = () => (globalThis as unknown as Record<string, any>).__walletState

describe('SesionBilletera', () => {
  beforeEach(() => {
    ;(globalThis as unknown as Record<string, any>).__locale = 'es'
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

  it('con sesión activa muestra sólo el distintivo, sin repetir la dirección ni ofrecer salir', async () => {
    estado().sesion = { autenticado: true, wallet: WALLET.toLowerCase() }
    estado().activa = true

    const { default: SesionBilletera } = await import('@/components/SesionBilletera')
    render(<SesionBilletera />)

    expect(screen.getByTestId('sesion-activa')).toHaveTextContent('Sesión activa')
    // La dirección ya la muestra el botón de la billetera: aquí no se repite.
    expect(screen.queryByText(/0x8427/i)).toBeNull()
    // La salida es desconectar la billetera, no un botón aparte.
    expect(screen.queryByText(/Salir/)).toBeNull()
    expect(screen.queryByTestId('sesion-entrar')).toBeNull()
  })

  it('mientras la entrada automática no ha terminado ofrece el respaldo y lo llama', async () => {
    const { default: SesionBilletera } = await import('@/components/SesionBilletera')
    render(<SesionBilletera />)

    const boton = screen.getByTestId('sesion-entrar')
    expect(boton).toHaveTextContent('Entrar con la billetera')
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
