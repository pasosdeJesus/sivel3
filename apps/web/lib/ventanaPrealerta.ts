// Ventana exclusiva de la propuesta de ciudadano (VISION.md §5, R-#72).
//
// Un borrador tiene 24 h para que lo compre quien lo propuso; después **entra al mercado**
// como `pending` y lo compra cualquiera. El cambio de estado es perezoso: se aplica al leer
// o comprar, así no hace falta un cron ni depende de la zona horaria del servidor.
import { sql, type Kysely } from 'kysely'

export const HORAS_EXCLUSIVAS = 24

/**
 * Pasa a `pending` los borradores cuya ventana exclusiva venció. Devuelve cuántos cambió.
 * Los borradores anteriores a la columna `exclusive_until` usan `created_at + 24 h`.
 */
export async function liberarBorradoresVencidos(db: Kysely<any>): Promise<number> {
  const resultado = await db
    .updateTable('pre_alert')
    .set({ status: 'pending', updated_at: sql`now()` as any })
    .where('status', '=', 'draft')
    .where(
      sql<boolean>`coalesce(exclusive_until, created_at + interval '24 hours') <= now()`,
    )
    .executeTakeFirst()
  return Number((resultado as any)?.numUpdatedRows ?? 0)
}
