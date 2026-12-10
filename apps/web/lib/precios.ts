// Créditos como gas (VISION.md §5 y §7, R-#72): precio de cada operación y valor
// del crédito según la banda de ingreso que publica learn.tg.
//
// La tabla es la fuente de verdad y su `GAS_VERSION` se guarda en cada asiento del
// libro mayor (`credit_ledger.gas_version`) junto con la `regla` aplicada, como el
// *gas schedule* de la EVM: sin eso no se puede auditar un cobro hecho con la tabla
// anterior. Un precio de 0 créditos es válido (beca o víctima acreditada) y también
// queda justificado por su `regla`.

export const GAS_VERSION = 1

export const GAS = {
  mapa: 0,
  ficha: 4,
  caso: 10,
  exportacion: 50,
  dia_consulta: 300,
  api_por_mil_llamadas: 500,
  prealerta: 100,
  extraccion_ia: 100,
  revision_humana: 100,
  detalle: 4,
} as const

/** Créditos gratis por billetera y mes; no se acumulan de un mes al otro. */
export const CUOTA_MENSUAL = 100

/** Puntos de la recompensa: una prealerta calificada 2-5 paga `score × 100`. */
export const CREDITOS_POR_PUNTO = 100

export type BandaIngreso = 1 | 2 | 3 | 4 | 5

/** Versión de los cortes de GNI PPP; si learn.tg la cambia, el sitio revisa su tabla. */
export const BANDAS_CORTES_VERSION = 1

/** Cortes fijos de GNI PPP (versión 1), tal como los publica learn.tg. */
export const CORTES_GNI: { banda: BandaIngreso; hasta: number | null }[] = [
  { banda: 1, hasta: 2_000 },
  { banda: 2, hasta: 5_000 },
  { banda: 3, hasta: 15_000 },
  { banda: 4, hasta: 40_000 },
  { banda: 5, hasta: null },
]

/** USDT por 100 créditos, por banda. */
export const USDT_POR_100_CREDITOS: Record<BandaIngreso, number> = {
  1: 0.1,
  2: 0.15,
  3: 0.4,
  4: 1.1,
  5: 2.95,
}

/** Billetera sin verificar: 10% sobre la banda más cara (7 §7 de VISION.md). */
export const USDT_POR_100_CREDITOS_SIN_VERIFICAR = 3.25

export function bandaValida(valor: unknown): BandaIngreso | null {
  const numero = Number(valor)
  return numero === 1 || numero === 2 || numero === 3 || numero === 4 || numero === 5
    ? (numero as BandaIngreso)
    : null
}

/** USDT que cuestan `creditos` en la banda dada; sin banda, tarifa sin verificar. */
export function usdtPorCreditos(creditos: number, banda: BandaIngreso | null): number {
  if (!Number.isFinite(creditos) || creditos < 0) return 0
  const por100 = banda ? USDT_POR_100_CREDITOS[banda] : USDT_POR_100_CREDITOS_SIN_VERIFICAR
  return Math.round(((por100 * creditos) / 100) * 100) / 100
}

export type RolPrecio = 'ciudadano' | 'documentador' | 'victima'

export interface PrecioPrealerta {
  creditos: number
  regla: string
  gasVersion: number
}

/**
 * Precio de comprar una prealerta. Las víctimas acreditadas están exentas de cuota y
 * de créditos (VISION.md §3.1 y §5); el precio por rol más fino sigue abierto en
 * R-#72 (pregunta 1), así que hoy todos los demás pagan el precio base.
 */
export function precioPrealerta(
  opciones: { rol?: RolPrecio; banda?: BandaIngreso | null } = {},
): PrecioPrealerta {
  const rol = opciones.rol ?? 'ciudadano'
  if (rol === 'victima') {
    return { creditos: 0, regla: 'prealerta:victima_exenta', gasVersion: GAS_VERSION }
  }
  return { creditos: GAS.prealerta, regla: 'prealerta:base', gasVersion: GAS_VERSION }
}

/** Recompensa por una prealerta verificada: `score × 100`; 0 y 1 no pagan. */
export function recompensaCreditos(score: number): number {
  if (!Number.isInteger(score) || score < 2 || score > 5) return 0
  return score * CREDITOS_POR_PUNTO
}
