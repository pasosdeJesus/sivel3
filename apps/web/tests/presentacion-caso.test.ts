import { describe, expect, it } from 'vitest'

import { construirPresentacionCaso, type FilaPresentacionCaso } from '@/lib/presentacionCaso'

const base = {
  tipo_violencia_id: 'A',
  tipo_violencia: 'Violencia sociopolítica',
  supracategoria_id: 1,
  supracategoria: 'Violencia contra la vida',
}

function fila(overrides: Partial<FilaPresentacionCaso> = {}): FilaPresentacionCaso {
  return {
    ...base,
    categoria_id: 10,
    categoria: 'Homicidio',
    presponsable_id: 3,
    presponsable: 'Ejército Nacional',
    victima_tipo: 'individual',
    victima_id: '1',
    victima_nombre: 'Ana Pérez',
    ...overrides,
  }
}

describe('construirPresentacionCaso', () => {
  it('factoriza por tipo de violencia, categoría y presunto responsable', () => {
    const presentacion = construirPresentacionCaso(
      [
        fila(),
        fila({ victima_id: '2', victima_nombre: 'Luis Ruiz' }),
        fila({ presponsable_id: 4, presponsable: 'Paramilitares' }),
        fila({
          tipo_violencia_id: 'C',
          tipo_violencia: 'Violencia sociopolítica',
          supracategoria_id: 2,
          supracategoria: 'Violencia contra la integridad',
          categoria_id: 20,
          categoria: 'Amenaza',
          victima_id: '1',
          victima_nombre: 'Ana Pérez',
        }),
      ],
      { incluirNombres: true },
    )

    expect(presentacion.tipos).toHaveLength(2)
    expect(presentacion.tipos[0]).toMatchObject({
      id: 'A',
      nombre: 'Violencia sociopolítica',
      categorias: [
        {
          id: 10,
          nombre: 'Homicidio',
          supracategoria: { id: 1, nombre: 'Violencia contra la vida' },
          presuntos: [
            {
              id: 3,
              nombre: 'Ejército Nacional',
              victimas_count: 2,
              victimas: [
                { tipo: 'individual', nombre: 'Ana Pérez' },
                { tipo: 'individual', nombre: 'Luis Ruiz' },
              ],
            },
            {
              id: 4,
              nombre: 'Paramilitares',
              victimas_count: 1,
            },
          ],
        },
      ],
    })
    expect(presentacion.tipos[1].categorias[0].nombre).toBe('Amenaza')
  })

  it('omite nombres sin sesión pero conserva el conteo y deduplica víctimas', () => {
    const presentacion = construirPresentacionCaso(
      [
        fila(),
        fila(),
        fila({ victima_tipo: 'colectiva', victima_id: 'g1', victima_nombre: 'Sindicato' }),
      ],
      { incluirNombres: false },
    )

    const presunto = presentacion.tipos[0].categorias[0].presuntos[0]
    expect(presunto.victimas_count).toBe(2)
    expect(presunto.victimas).toEqual([])
  })

  it('incluye categorías sin víctimas asignadas al presunto responsable', () => {
    const presentacion = construirPresentacionCaso(
      [
        fila(),
        fila({
          categoria_id: 30,
          categoria: 'Desaparición forzada',
          victima_tipo: null,
          victima_id: null,
          victima_nombre: null,
        }),
      ],
      { incluirNombres: true },
    )

    const categorias = presentacion.tipos[0].categorias
    expect(categorias.map((c) => c.nombre)).toEqual(['Homicidio', 'Desaparición forzada'])
    expect(categorias[1].presuntos[0]).toMatchObject({
      nombre: 'Ejército Nacional',
      victimas_count: 0,
      victimas: [],
    })
  })

  it('ignora filas sin categoría válida', () => {
    const presentacion = construirPresentacionCaso(
      [fila({ categoria_id: null }), fila({ categoria_id: 0 })],
      { incluirNombres: true },
    )
    expect(presentacion.tipos).toEqual([])
  })
})
