import { Kysely } from 'kysely'

/**
 * Operaciones de crédito de R-#17 y R-#72: pase de día de consulta (24 h sin
 * contar por caso) y claves de API con llamadas prepagadas (500 créditos por
 * 1.000 llamadas). Cada tabla se apoya en el libro mayor `credit_ledger` para
 * que el gasto sea idempotente y auditable.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('credit_day_pass')
    .addColumn('wallet', 'varchar(42)', (col) => col.primaryKey())
    .addColumn('expires_at', 'timestamp', (col) => col.notNull())
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createTable('credit_api_key')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('key_hash', 'varchar(64)', (col) => col.notNull().unique())
    .addColumn('wallet', 'varchar(42)', (col) => col.notNull())
    .addColumn('calls_remaining', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('revoked_at', 'timestamp')
    .execute()

  await db.schema
    .createIndex('idx_credit_api_key_wallet')
    .on('credit_api_key')
    .column('wallet')
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_credit_api_key_wallet').ifExists().execute()
  await db.schema.dropTable('credit_api_key').ifExists().execute()
  await db.schema.dropTable('credit_day_pass').ifExists().execute()
}
