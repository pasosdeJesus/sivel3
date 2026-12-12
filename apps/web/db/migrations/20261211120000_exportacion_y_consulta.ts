import { Kysely, sql } from 'kysely'

/**
 * Créditos como gas, segunda parte (VISION.md §5, R-#72):
 *
 * - `pre_alert.exclusive_until`: las 24 h de ventana exclusiva de una propuesta de
 *   ciudadano. Al vencer, la prealerta entra al mercado y la compra cualquiera.
 * - `consulta_dia`: el pase de 24 h que compra el "día de consulta" (300 créditos); con
 *   el pase activo el detalle de casos no consume cuota ni créditos.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pre_alert')
    .addColumn('exclusive_until', 'timestamp')
    .execute()

  // Las prealertas existentes que siguen en borrador conservan su plazo original.
  await sql`
    UPDATE pre_alert
       SET exclusive_until = created_at + interval '24 hours'
     WHERE status = 'draft' AND exclusive_until IS NULL
  `.execute(db)

  await db.schema
    .createTable('consulta_dia')
    .addColumn('wallet', 'varchar(42)', (col) => col.primaryKey())
    .addColumn('expires_at', 'timestamp', (col) => col.notNull())
    .addColumn('created_at', 'timestamp', (col) => col.defaultTo('now()'))
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('consulta_dia').ifExists().execute()
  await db.schema.alterTable('pre_alert').dropColumn('exclusive_until').execute()
}
