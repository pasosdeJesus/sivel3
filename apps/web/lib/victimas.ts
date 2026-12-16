import type { Kysely } from 'kysely'

// Acreditación de víctimas (R-#74, VISION.md §3.1). Una víctima o familiar
// acreditado por un documentador o por el operador puede ver gratis el detalle de
// todos los casos donde figure como víctima su `person_id` (msip_persona.id); no
// tiene compras ni otras operaciones gratuitas. La tabla guarda sólo la billetera,
// la persona y la auditoría; nunca nombres, documentos ni otros datos personales.

export type ViaAcreditacion = 'documenter' | 'operator'

export interface EstadoVictima {
  wallet: string
  accredited: boolean
  person_id: number | null
  accredited_by: string | null
  accredited_via: ViaAcreditacion | null
  accredited_at: Date | string | null
}

function normalizar(wallet: string): string {
  return wallet.trim().toLowerCase()
}

export function walletValida(wallet: unknown): wallet is string {
  return typeof wallet === 'string' && /^0x[0-9a-fA-F]{40}$/.test(wallet.trim())
}

export async function estadoVictima(
  db: Kysely<any>,
  wallet: string,
): Promise<EstadoVictima> {
  const direccion = normalizar(wallet)
  const fila = await db
    .selectFrom('victim_accreditation')
    .select([
      'wallet',
      'person_id',
      'accredited_by',
      'accredited_via',
      'accredited_at',
      'revoked_at',
    ])
    .where('wallet', '=', direccion)
    .executeTakeFirst()

  if (!fila || fila.revoked_at !== null && fila.revoked_at !== undefined) {
    return {
      wallet: direccion,
      accredited: false,
      person_id: null,
      accredited_by: null,
      accredited_via: null,
      accredited_at: null,
    }
  }

  return {
    wallet: direccion,
    accredited: true,
    person_id: fila.person_id ?? null,
    accredited_by: fila.accredited_by ?? null,
    accredited_via: (fila.accredited_via as ViaAcreditacion) ?? null,
    accredited_at: fila.accredited_at ?? null,
  }
}

export async function esVictimaAcreditada(
  db: Kysely<any>,
  wallet: string | null | undefined,
): Promise<boolean> {
  if (!walletValida(wallet)) return false
  return (await estadoVictima(db, wallet)).accredited
}

/**
 * ¿La billetera acreditada es víctima del caso concreto? Se compara la
 * `person_id` acreditada con las víctimas de `sivel2_gen_victima` del caso, así
 * que la misma persona queda exenta en todos los casos donde aparezca.
 */
export async function esVictimaDeCaso(
  db: Kysely<any>,
  wallet: string | null | undefined,
  casoId: number,
): Promise<boolean> {
  if (!walletValida(wallet)) return false
  const estado = await estadoVictima(db, wallet)
  if (!estado.accredited || estado.person_id === null) return false
  const victima = await db
    .selectFrom('sivel2_gen_victima')
    .select('id')
    .where('caso_id', '=', Number(casoId))
    .where('persona_id', '=', estado.person_id)
    .executeTakeFirst()
  return Boolean(victima)
}

export interface AcreditacionInput {
  wallet: string
  accredited_by: string
  accredited_via: ViaAcreditacion
  person_id: number
}

export async function acreditarVictima(
  db: Kysely<any>,
  input: AcreditacionInput,
): Promise<EstadoVictima> {
  const wallet = normalizar(input.wallet)
  const by = input.accredited_by.trim().toLowerCase()
  const ahora = new Date()
  const actualizacion: Record<string, unknown> = {
    person_id: input.person_id,
    accredited_by: by,
    accredited_via: input.accredited_via,
    accredited_at: ahora,
    revoked_at: null,
    revoked_by: null,
    updated_at: ahora,
  }

  await db
    .insertInto('victim_accreditation')
    .values({
      wallet,
      person_id: input.person_id,
      accredited_by: by,
      accredited_via: input.accredited_via,
      accredited_at: ahora,
      revoked_at: null,
      revoked_by: null,
      updated_at: ahora,
    })
    .onConflict((oc) => oc.column('wallet').doUpdateSet(actualizacion as any))
    .execute()

  return {
    wallet,
    accredited: true,
    person_id: input.person_id,
    accredited_by: by,
    accredited_via: input.accredited_via,
    accredited_at: ahora,
  }
}

export async function revocarVictima(
  db: Kysely<any>,
  wallet: string,
  revoked_by: string,
): Promise<boolean> {
  const resultado = await db
    .updateTable('victim_accreditation')
    .set({
      revoked_at: new Date() as any,
      revoked_by: revoked_by.trim().toLowerCase(),
      updated_at: new Date() as any,
    })
    .where('wallet', '=', normalizar(wallet))
    .where('revoked_at', 'is', null)
    .returning('wallet')
    .executeTakeFirst()
  return Boolean(resultado)
}
