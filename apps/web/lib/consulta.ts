// Pase de consulta del día (VISION.md §5, R-#72): 300 créditos compran 24 h en las que el
// detalle de casos no consume la cuota ni créditos. Caduca solo y no se acumula.
import { sql, type Kysely } from 'kysely'

export const HORAS_CONSULTA = 24

export interface ConsultaActiva {
  activa: boolean
  expires_at: Date | null
}

export async function consultaDe(db: Kysely<any>, wallet: string): Promise<ConsultaActiva> {
  const fila = await db
    .selectFrom('consulta_dia')
    .select('expires_at')
    .where('wallet', '=', wallet.toLowerCase())
    .executeTakeFirst()
  const expira = fila?.expires_at ? new Date(fila.expires_at as unknown as string) : null
  return { activa: Boolean(expira && expira.getTime() > Date.now()), expires_at: expira }
}

/** Activa (o renueva) el pase desde ahora. Devuelve la nueva caducidad. */
export async function activarConsulta(
  db: Kysely<any>,
  wallet: string,
  horas: number = HORAS_CONSULTA,
): Promise<Date> {
  const expira = new Date(Date.now() + horas * 60 * 60 * 1000)
  await db
    .insertInto('consulta_dia')
    .values({
      wallet: wallet.toLowerCase(),
      expires_at: expira as unknown as string,
      created_at: sql`now()` as any,
    })
    .onConflict((oc) =>
      oc.column('wallet').doUpdateSet({
        expires_at: expira as unknown as string,
        created_at: sql`now()` as any,
      }),
    )
    .execute()
  return expira
}
