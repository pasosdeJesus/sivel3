// Créditos como gas (VISION.md §5 y §7, R-#72): precio de cada operación y valor
// del crédito según la banda de ingreso que publica learn.tg.
//
// La tabla es la fuente de verdad y su `GAS_VERSION` se guarda en cada asiento del
// libro mayor (`credit_ledger.gas_version`) junto con la `regla` aplicada, como el
// *gas schedule* de la EVM: sin eso no se puede auditar un cobro hecho con la tabla
// anterior. Un precio de 0 créditos es válido (beca o víctima acreditada) y también
// queda justificado por su `regla`.

export const GAS_VERSION = 2

export const GAS = {
  mapa: 0,
  filtro: 2,
  ficha: 4,
  caso: 10,
  exportacion: 50,
  dia_consulta: 300,
  api_por_mil_llamadas: 500,
  propuesta_analisis: 20,
  prealerta_autor: 20,
  prealerta_mercado: 60,
  revision_humana: 100,
  detalle: 4,
} as const

/** Créditos gratis por billetera; se recargan hasta 100 tras un mes desde la última recarga. */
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

/** USDT por 100 créditos, por banda. Respaldo cuando learn.tg no publica el promedio. */
export const USDT_POR_100_CREDITOS: Record<BandaIngreso, number> = {
  1: 0.1,
  2: 0.15,
  3: 0.35,
  4: 1.0,
  5: 2.75,
}

/**
 * Factor del precio: GNI per cápita PPP de la banda ÷ `GNI_ANCLA_CREDITO100`. Se aplica al
 * **promedio de GNI de la banda** que publica learn.tg (`gniBandAverage`), un agregado que
 * no revela el país de la persona.
 *
 * El ancla es el promedio de la banda 4 con los datos de 2026-11 (25.541,21 US$), elegido
 * para que **Colombia** (GNI PPP 22.250, banda 4) pague 1,00 USDT por 100 créditos, que es
 * el precio de `VISION.md` §7. Si se usara el GNI de Colombia como divisor, al aplicar el
 * promedio de la banda el país pagaría 1,15.
 */
export const GNI_ANCLA_CREDITO100 = 25_541.21

/** Piso del precio: por debajo, el gas de una transacción cuesta más que el servicio. */
export const PRECIO_CREDITO100_PISO = 0.1

/** El precio se redondea a múltiplos de 0,05 USDT. */
export const PRECIO_CREDITO100_PASO = 0.05

/** Billetera sin verificar: 10% sobre la banda más cara (2,75 ⇒ 3,05; VISION.md §7). */
export const USDT_POR_100_CREDITOS_SIN_VERIFICAR = 3.05

/** `promedio ÷ 25.541,21`, redondeado a 0,05 y con piso 0,10. */
export function precioDesdePromedioGni(promedioBanda: number): number {
  if (!Number.isFinite(promedioBanda) || promedioBanda <= 0) {
    return USDT_POR_100_CREDITOS_SIN_VERIFICAR
  }
  const crudo = promedioBanda / GNI_ANCLA_CREDITO100
  const pasos = Math.round(crudo / PRECIO_CREDITO100_PASO)
  const redondeado = Math.round(pasos * PRECIO_CREDITO100_PASO * 100) / 100
  return Math.max(PRECIO_CREDITO100_PISO, redondeado)
}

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

/**
 * USDT por 100 créditos según la banda que publica learn.tg (`gniBand` +
 * `bandCutsVersion`, learn.tg R-#312/R-#313). El precio sale de `promedioBanda ÷ 25.541,21`
 * cuando learn.tg publica el promedio de la banda; si no, se usa la tabla de respaldo.
 * Si la versión de los cortes no es la que esta tabla conoce, **no se aplica una banda
 * vieja en silencio**: se cobra la tarifa sin verificar hasta revisar la tabla
 * (VISION.md §7, R-#72).
 */
export function precioCredito100(
  banda: BandaIngreso | null,
  bandCutsVersion: number | null | undefined,
  promedioBanda: number | null | undefined = null,
): number {
  if (!banda || bandCutsVersion !== BANDAS_CORTES_VERSION) {
    return USDT_POR_100_CREDITOS_SIN_VERIFICAR
  }
  if (typeof promedioBanda === 'number' && promedioBanda > 0) {
    return precioDesdePromedioGni(promedioBanda)
  }
  return USDT_POR_100_CREDITOS[banda]
}

/**
 * Créditos que se acreditan por un pago de `montoUSDT`. Se redondea hacia abajo: el
 * sistema nunca entrega más créditos de los que el pago cubre.
 */
export function creditosPorUsdt(
  montoUSDT: number,
  banda: BandaIngreso | null,
  bandCutsVersion: number | null | undefined,
  promedioBanda: number | null | undefined = null,
): number {
  if (!Number.isFinite(montoUSDT) || montoUSDT <= 0) return 0
  const por100 = precioCredito100(banda, bandCutsVersion, promedioBanda)
  return Math.floor((montoUSDT / por100) * 100)
}

/** Regla que se guarda en el libro mayor al acreditar una compra. */
export function reglaCompra(
  banda: BandaIngreso | null,
  bandCutsVersion: number | null | undefined,
): string {
  if (!banda) return 'compra:sin_verificar'
  if (bandCutsVersion !== BANDAS_CORTES_VERSION) {
    return `compra:sin_verificar:cortes:${bandCutsVersion ?? 'desconocidos'}`
  }
  return `compra:banda:${banda}@${BANDAS_CORTES_VERSION}`
}

export interface PrecioPrealerta {
  creditos: number
  regla: string
  gasVersion: number
}

/**
 * Precio de adquirir una prealerta: 20 créditos adicionales para el autor que la
 * propuso y la mantiene el modelo dentro de su ventana de 24 h (tras pagar los
 * 20 del análisis, su costo total es 40 frente a 60 del mercado); 60 créditos en
 * el mercado general. Las víctimas acreditadas no tienen compras gratis (R-#74).
 */
export function precioPrealerta(
  opciones: { ambito?: 'autor' | 'mercado'; banda?: BandaIngreso | null } = {},
): PrecioPrealerta {
  if (opciones.ambito === 'autor') {
    return { creditos: GAS.prealerta_autor, regla: 'prealerta:autor:20', gasVersion: GAS_VERSION }
  }
  return { creditos: GAS.prealerta_mercado, regla: 'prealerta:mercado:60', gasVersion: GAS_VERSION }
}

/** Recompensa por una prealerta verificada: `score × 100`; 0 y 1 no pagan. */
export function recompensaCreditos(score: number): number {
  if (!Number.isInteger(score) || score < 2 || score > 5) return 0
  return score * CREDITOS_POR_PUNTO
}
