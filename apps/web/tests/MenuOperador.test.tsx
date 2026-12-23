// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'

vi.mock('next/navigation', () => ({
  usePathname: () => '/es/cases/osmmap',
}))

import MenuOperador from '@/components/MenuOperador'

describe('MenuOperador', () => {
  it('no aparece para billeteras que no son operadoras', () => {
    render(<MenuOperador lang="es" esOperador={false} />)
    expect(screen.queryByTestId('operator-menu')).toBeNull()
  })

  it('muestra el embudo de prealertas al operador', () => {
    render(<MenuOperador lang="es" esOperador />)

    const boton = screen.getByTestId('operator-menu-button')
    expect(boton).toHaveTextContent('Operador')
    expect(screen.queryByTestId('operator-menu-items')).toBeNull()

    fireEvent.click(boton)
    expect(screen.getByTestId('operator-menu-items')).toBeInTheDocument()
    const enlace = screen.getByTestId('operator-menu-funnel')
    expect(enlace).toHaveTextContent('Embudo de prealertas')
    expect(enlace).toHaveAttribute('href', '/es/operador/prealertas')
  })
})
