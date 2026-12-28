// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

import type { CatalogosCaso } from '@/lib/casosEditor'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh, back: mocks.back }),
}))

import EditorCaso from '@/app/[locale]/casos/EditorCaso'

const catalogos: CatalogosCaso = {
  departamentos: [{ id: 1, nombre: 'Putumayo', paisId: 170 }],
  municipios: [{ id: 10, nombre: 'Mocoa', departamentoId: 1 }],
  presponsables: [{ id: 3, nombre: 'Grupo Armado' }],
  categorias: [{ id: 4, nombre: 'Homicidio' }],
  contextos: [{ id: 5, nombre: 'Conflicto armado' }],
  fuentes: [],
  etiquetas: [],
  personas: [{ id: 8, nombre: 'Ana Pérez' }],
  usuarioId: 1,
}

const fetchOriginal = global.fetch

describe('EditorCaso', () => {
  beforeEach(() => {
    mocks.push.mockReset()
    mocks.refresh.mockReset()
    mocks.back.mockReset()
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 201,
      json: async () => ({ ok: true, casoId: 101 }),
    })) as any
  })

  afterEach(() => {
    global.fetch = fetchOriginal
    vi.restoreAllMocks()
  })

  it('precarga la prealerta y guarda el caso con los campos editados', async () => {
    render(
      <EditorCaso
        locale="es"
        prealertaId={42}
        casoInicial={{
          fecha: '2026-01-15',
          titulo: 'Hecho de prueba',
          memo: 'Relato original',
          ubicaciones: [
            {
              paisId: 170,
              departamentoId: 1,
              municipioId: 10,
              lugar: 'La Paz',
              principal: true,
            },
          ],
          victimas: [{ personaId: 8 }],
          presuntosResponsables: [{ presponsableId: 3, tipo: 0 }],
          contextos: [5],
          etiquetas: [],
          otrasFuentes: [],
        }}
        actosIniciales={[]}
        catalogos={catalogos}
        destinoExito="/es/dashboard"
      />,
    )

    expect(screen.getByTestId('caso-fecha')).toHaveValue('2026-01-15')
    expect(screen.getByTestId('caso-titulo')).toHaveValue('Hecho de prueba')
    expect(screen.getByTestId('caso-memo')).toHaveValue('Relato original')

    fireEvent.change(screen.getByTestId('caso-memo'), {
      target: { value: 'Relato actualizado' },
    })
    fireEvent.click(screen.getByTestId('caso-guardar'))

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/casos',
        expect.objectContaining({ method: 'POST' }),
      ),
    )
    const llamada = (global.fetch as any).mock.calls[0]
    const cuerpo = JSON.parse(llamada[1].body)
    expect(cuerpo.prealertaId).toBe(42)
    expect(cuerpo.caso.memo).toBe('Relato actualizado')
    expect(cuerpo.caso.ubicaciones[0]).toMatchObject({
      departamentoId: 1,
      municipioId: 10,
      principal: true,
    })
    expect(cuerpo.caso.victimas).toEqual([{ personaId: 8 }])
    expect(cuerpo.caso.presuntosResponsables).toEqual([
      { presponsableId: 3, tipo: 0 },
    ])
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/es/dashboard'),
    )
  })

  it('muestra errores de validación del servidor', async () => {
    global.fetch = vi.fn(async () => ({
      ok: false,
      status: 422,
      json: async () => ({
        error: 'Revisa los datos del caso',
        errores: { caso: { memo: 'requerido' } },
      }),
    })) as any
    render(
      <EditorCaso
        locale="es"
        casoId={101}
        casoInicial={{ fecha: '2026-01-15', titulo: null, memo: 'x' }}
        actosIniciales={[]}
        catalogos={catalogos}
        destinoExito="/es/dashboard"
      />,
    )
    fireEvent.click(screen.getByTestId('caso-guardar'))
    expect(
      await screen.findByText(/El caso tiene errores de validación|The case has validation errors/),
    ).toBeInTheDocument()
    expect(await screen.findByText('Descripción: es obligatorio')).toBeInTheDocument()
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
