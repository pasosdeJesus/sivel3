import { Kysely } from 'kysely'

/**
 * `consulta_dia` era el pase del alias retirado `/api/credits/consulta`; el pase
 * vigente vive en `credit_day_pass` (`/api/credits/day-pass`). Se elimina la
 * tabla legada para no dejar dos fuentes de verdad.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('consulta_dia').ifExists().execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('consulta_dia')
    .addColumn('wallet', 'varchar(42)', (col) => col.primaryKey())
    .addColumn('expires_at', 'timestamp', (col) => col.notNull())
    .addColumn('created_at', 'timestamp', (col) => col.defaultTo('now()'))
    .execute()
}
