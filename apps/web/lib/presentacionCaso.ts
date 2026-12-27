// Presentación estándar del caso (reporte general de NyN): agrupa los actos y las
// víctimas por tipo de violencia, categoría y presunto responsable.
//
// Es una función pura: la usa `/api/cases/[id]` para armar `presentacion` y se prueba
// sin base de datos. Los nombres de las víctimas sólo se incluyen cuando el llamador
// los aporta (con sesión de billetera); sin nombres queda el conteo por grupo.

export interface FilaPresentacionCaso {
  tipo_violencia_id?: string | null
  tipo_violencia?: string | null
  supracategoria_id?: number | null
  supracategoria?: string | null
  categoria_id?: number | null
  categoria?: string | null
  presponsable_id?: number | null
  presponsable?: string | null
  victima_tipo?: 'individual' | 'colectiva' | null
  victima_id?: string | null
  victima_nombre?: string | null
}

export interface PresentacionVictima {
  tipo: 'individual' | 'colectiva'
  nombre: string
}

export interface PresentacionPresunto {
  id: number
  nombre: string
  victimas_count: number
  victimas: PresentacionVictima[]
}

export interface PresentacionCategoria {
  id: number
  nombre: string
  supracategoria: { id: number; nombre: string } | null
  presuntos: PresentacionPresunto[]
}

export interface PresentacionTipoViolencia {
  id: string
  nombre: string
  categorias: PresentacionCategoria[]
}

export interface PresentacionCaso {
  tipos: PresentacionTipoViolencia[]
}

interface PresuntoAcumulado {
  id: number
  nombre: string
  victimas: Map<string, PresentacionVictima>
}

interface CategoriaAcumulada {
  id: number
  nombre: string
  supracategoria: { id: number; nombre: string } | null
  presuntos: Map<number, PresuntoAcumulado>
}

interface TipoAcumulado {
  id: string
  nombre: string
  categorias: Map<number, CategoriaAcumulada>
}

export function construirPresentacionCaso(
  filas: FilaPresentacionCaso[],
  opciones: { incluirNombres: boolean },
): PresentacionCaso {
  const tipos = new Map<string, TipoAcumulado>()

  for (const fila of filas) {
    const categoriaId = Number(fila.categoria_id)
    if (!Number.isFinite(categoriaId) || categoriaId <= 0) continue

    const tipoId = String(fila.tipo_violencia_id ?? '')
    const tipoNombre = String(fila.tipo_violencia ?? '')
    let tipo = tipos.get(tipoId)
    if (!tipo) {
      tipo = { id: tipoId, nombre: tipoNombre, categorias: new Map() }
      tipos.set(tipoId, tipo)
    }

    let categoria = tipo.categorias.get(categoriaId)
    if (!categoria) {
      const supraId = Number(fila.supracategoria_id)
      const supraNombre = String(fila.supracategoria ?? '')
      categoria = {
        id: categoriaId,
        nombre: String(fila.categoria ?? ''),
        supracategoria:
          Number.isFinite(supraId) && supraId > 0 && supraNombre
            ? { id: supraId, nombre: supraNombre }
            : null,
        presuntos: new Map(),
      }
      tipo.categorias.set(categoriaId, categoria)
    }

    const presponsableId = Number(fila.presponsable_id ?? 0)
    const presponsableNombre = String(fila.presponsable ?? '')
    let presunto = categoria.presuntos.get(presponsableId)
    if (!presunto) {
      presunto = {
        id: presponsableId,
        nombre: presponsableNombre,
        victimas: new Map(),
      }
      categoria.presuntos.set(presponsableId, presunto)
    }

    if (fila.victima_tipo && fila.victima_id) {
      const clave = `${fila.victima_tipo}:${fila.victima_id}`
      if (!presunto.victimas.has(clave)) {
        presunto.victimas.set(clave, {
          tipo: fila.victima_tipo,
          nombre: opciones.incluirNombres ? String(fila.victima_nombre ?? '') : '',
        })
      }
    }
  }

  const ordenar = (a: string, b: string) => a.localeCompare(b, 'es')

  return {
    tipos: [...tipos.values()]
      .sort((a, b) => ordenar(a.id, b.id) || ordenar(a.nombre, b.nombre))
      .map((tipo) => ({
        id: tipo.id,
        nombre: tipo.nombre,
        categorias: [...tipo.categorias.values()]
          .sort((a, b) => a.id - b.id)
          .map((categoria) => ({
            id: categoria.id,
            nombre: categoria.nombre,
            supracategoria: categoria.supracategoria,
            presuntos: [...categoria.presuntos.values()]
              .sort((a, b) => ordenar(a.nombre, b.nombre) || a.id - b.id)
              .map((presunto) => {
                const victimas = [...presunto.victimas.values()].sort(
                  (a, b) => ordenar(a.tipo, b.tipo) || ordenar(a.nombre, b.nombre),
                )
                return {
                  id: presunto.id,
                  nombre: presunto.nombre,
                  victimas_count: victimas.length,
                  victimas: opciones.incluirNombres ? victimas : [],
                }
              }),
          })),
      })),
  }
}
