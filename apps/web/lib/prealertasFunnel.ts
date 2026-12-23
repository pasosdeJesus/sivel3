// Embudo de prealertas para el operador (panel de administración). Cuenta las
// prealertas por su estado actual y las ordena como el flujo del mercado
// (VISION.md §4): borrador → mercado → reservada → convertida → verificada →
// publicada, con las rechazadas como rama negativa.

export const ESTADOS_EMBUDO = [
  'draft',
  'pending',
  'reserved',
  'converted',
  'paid',
  'published',
  'rejected',
] as const

export interface FilaEstadoPrealerta {
  status?: string | null
  total?: number | string | bigint | null
}

export interface EtapaEmbudo {
  status: string
  count: number
  percent: number
}

export interface EmbudoPrealertas {
  total: number
  stages: EtapaEmbudo[]
  by_status: Record<string, number>
}

function numero(valor: unknown): number {
  const n = Number(valor)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

export function construirEmbudoPrealertas(filas: FilaEstadoPrealerta[]): EmbudoPrealertas {
  const by_status: Record<string, number> = {}
  for (const fila of filas) {
    const status = String(fila.status ?? 'sin_estado').trim() || 'sin_estado'
    by_status[status] = (by_status[status] ?? 0) + numero(fila.total)
  }

  const ordenados = [
    ...ESTADOS_EMBUDO,
    ...Object.keys(by_status)
      .filter((status) => !(ESTADOS_EMBUDO as readonly string[]).includes(status))
      .sort(),
  ]

  const total = Object.values(by_status).reduce((suma, n) => suma + n, 0)
  const stages = ordenados
    .filter((status) => status in by_status)
    .map((status) => {
      const count = by_status[status] ?? 0
      return {
        status,
        count,
        percent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      }
    })

  return { total, stages, by_status }
}
