import { Kysely } from 'kysely'

/**
 * Nivel profesional verificado por el operador (R-#88): úslo para aplicar el
 * multiplicador de precio de compra de créditos sin confiar en un rol o país
 * declarado por el cliente. Un rol ausente equivale a `standard` (precio de la
 * banda de ingreso).
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('professional_tier')
    .addColumn('wallet', 'varchar(42)', (col) => col.primaryKey())
    .addColumn('tier', 'varchar(30)', (col) => col.notNull().defaultTo('standard'))
    .addColumn('approved_by', 'varchar(64)', (col) => col.notNull())
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('professional_tier').ifExists().execute()
}
