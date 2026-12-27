import { sql, type Kysely } from 'kysely'

// Cuota anónima de detalle de caso (R-#22 P1, R-#17).
//
// Anónimo: 3 por día y por IP (decisión del operador, 2026-12-13; antes 1). Con
// sesión de billetera no hay vistas gratuitas: cada detalle se cobra en créditos
// (`CREDITO_DETALLE`, 10) en `/api/cases/:id`; sólo las víctimas acreditadas del caso
// están exentas.
//
// El filtro del mapa tiene su propia cuota anónima diaria (`LIMITES_FILTRO`): pasada, el
// sitio pide billetera y la billetera paga `GAS.filtro` por cambio (VISION.md §5). El zoom
// y el desplazamiento no se limitan.
export const LIMITES = {
  anonimo: 3,
} as const

export const LIMITES_FILTRO = {
  anonimo: 5,
} as const

export type TipoCuota = keyof typeof LIMITES

/** `YYYY-MM-DD` del periodo de la cuota anónima (diaria). */
export function periodoDe(_tipo: TipoCuota, fecha = new Date()): string {
  const anio = fecha.getUTCFullYear()
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0')
  return `${anio}-${mes}-${String(fecha.getUTCDate()).padStart(2, '0')}`
}

export function sujetoDe(ip: string): { sujeto: string; tipo: TipoCuota } {
  return { sujeto: `ip:${ip}`, tipo: 'anonimo' }
}

export function decidir(usado: number, limite: number): { permitido: boolean; restantes: number } {
  const permitido = usado < limite
  return { permitido, restantes: Math.max(0, limite - usado) }
}

export interface ResultadoCuota {
  permitido: boolean
  restantes: number
}

/**
 * Consume una vista del sujeto en el periodo, sin pasar del límite. Una sola sentencia
 * con `ON CONFLICT`: el `UPDATE` no aplica cuando el contador llegó al límite, así que
 * dos peticiones simultáneas no pueden colarse por encima.
 */
export async function consumirVista(
  db: Kysely<any>,
  sujeto: string,
  periodo: string,
  limite: number,
): Promise<ResultadoCuota> {
  const fila = await sql<{ count: number }>`
    INSERT INTO view_quota (subject, period, count, updated_at)
    VALUES (${sujeto}, ${periodo}, 1, now())
    ON CONFLICT (subject, period) DO UPDATE
      SET count = view_quota.count + 1, updated_at = now()
      WHERE view_quota.count < ${limite}
    RETURNING count
  `.execute(db)

  const nuevo = fila.rows[0]?.count
  if (nuevo === undefined) {
    // El `WHERE` bloqueó el incremento: la cuota ya estaba agotada.
    return { permitido: false, restantes: 0 }
  }
  return { permitido: true, restantes: Math.max(0, limite - Number(nuevo)) }
}
