import { Kysely } from 'kysely'

/**
 * Tope mensual de ingresos por créditos (R-#75, VISION.md §5): registra el
 * cálculo del periodo (ingresos base, 30 % de PdJ, tope de 1.500 USD y excedente)
 * y el reparto idempotente del excedente entre Restauración, Iglesias y cada
 * región activa.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('income_cap_period')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('period', 'varchar(7)', (col) => col.notNull().unique())
    .addColumn('base_income_micro', 'bigint', (col) => col.notNull())
    .addColumn('pdj_share_micro', 'bigint', (col) => col.notNull())
    .addColumn('cap_micro', 'bigint', (col) => col.notNull())
    .addColumn('surplus_micro', 'bigint', (col) => col.notNull())
    .addColumn('status', 'varchar(20)', (col) => col.notNull().defaultTo('calculado'))
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createTable('income_cap_transfer')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('period', 'varchar(7)', (col) => col.notNull())
    .addColumn('reference', 'varchar(80)', (col) => col.notNull().unique())
    .addColumn('destination_kind', 'varchar(20)', (col) => col.notNull())
    .addColumn('region_id', 'integer')
    .addColumn('amount_micro', 'bigint', (col) => col.notNull())
    .addColumn('destination', 'varchar(42)')
    .addColumn('status', 'varchar(20)', (col) => col.notNull().defaultTo('pendiente'))
    .addColumn('tx_hash', 'varchar(66)')
    .addColumn('error', 'text')
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createIndex('idx_income_cap_transfer_period')
    .on('income_cap_transfer')
    .column('period')
    .execute()

  await db.schema
    .createIndex('idx_income_cap_transfer_status')
    .on('income_cap_transfer')
    .column('status')
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_income_cap_transfer_status').ifExists().execute()
  await db.schema.dropIndex('idx_income_cap_transfer_period').ifExists().execute()
  await db.schema.dropTable('income_cap_transfer').ifExists().execute()
  await db.schema.dropTable('income_cap_period').ifExists().execute()
}
