import type { Kysely } from 'kysely'

// Niveles profesionales verificados (R-#88, VISION.md §3.3). El nivel lo asigna
// el operador en base de datos; el cliente nunca lo declara. El multiplicador se
// aplica al precio de compra de créditos (en USDT) y queda en la `regla` del
// asiento; las operaciones siguen costando los mismos créditos en todo el mundo.

export type TierProfesional = 'standard' | 'basic_researcher' | 'professional' | 'institutional'

export const MULTIPLICADOR_TIER: Record<TierProfesional, number> = {
  standard: 1,
  basic_researcher: 1,
  professional: 1.25,
  institutional: 1.5,
}

export function tierValido(valor: unknown): TierProfesional | null {
  return typeof valor === 'string' && valor in MULTIPLICADOR_TIER
    ? (valor as TierProfesional)
    : null
}

export function multiplicadorTier(tier: TierProfesional): number {
  return MULTIPLICADOR_TIER[tier] ?? 1
}

/** Precio por 100 créditos con el multiplicador del nivel, redondeado a 0,05. */
export function precioConTier(precioBase: number, tier: TierProfesional): number {
  const multiplicado = precioBase * multiplicadorTier(tier)
  const pasos = Math.round(multiplicado / 0.05 + 1e-9)
  const redondeado = Math.round(pasos * 0.05 * 100) / 100
  return Math.max(0.1, redondeado)
}

/** Créditos que corresponden a `montoUSDT` al precio por 100 ya calculado. */
export function creditosConPrecio(montoUSDT: number, precio100: number): number {
  if (!Number.isFinite(montoUSDT) || montoUSDT <= 0) return 0
  if (!Number.isFinite(precio100) || precio100 <= 0) return 0
  return Math.floor((montoUSDT / precio100) * 100)
}

/** Nivel vigente de una billetera; `standard` si no hay fila o no se puede leer. */
export async function tierDeWallet(
  db: Kysely<any>,
  wallet: string,
): Promise<TierProfesional> {
  try {
    const fila = await db
      .selectFrom('professional_tier')
      .select('tier')
      .where('wallet', '=', wallet.trim().toLowerCase())
      .executeTakeFirst()
    return tierValido(fila?.tier) ?? 'standard'
  } catch {
    return 'standard'
  }
}

export async function asignarTier(
  db: Kysely<any>,
  wallet: string,
  tier: TierProfesional,
  approvedBy: string,
): Promise<void> {
  const direccion = wallet.trim().toLowerCase()
  const ahora = new Date()
  await db
    .insertInto('professional_tier')
    .values({
      wallet: direccion,
      tier,
      approved_by: approvedBy.trim().toLowerCase(),
      created_at: ahora,
      updated_at: ahora,
    } as any)
    .onConflict((oc) =>
      oc.column('wallet').doUpdateSet({
        tier,
        approved_by: approvedBy.trim().toLowerCase(),
        updated_at: ahora,
      } as any),
    )
    .execute()
}

export async function revocarTier(
  db: Kysely<any>,
  wallet: string,
): Promise<boolean> {
  const resultado = await db
    .updateTable('professional_tier')
    .set({ tier: 'standard', updated_at: new Date() as any } as any)
    .where('wallet', '=', wallet.trim().toLowerCase())
    .returning('wallet')
    .executeTakeFirst()
  return Boolean(resultado)
}
