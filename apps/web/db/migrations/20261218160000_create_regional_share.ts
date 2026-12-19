import { Kysely } from 'kysely'

/**
 * Participación regional del 30 % de cada compra de créditos (R-#78,
 * VISION.md §5): una fila idempotente por `(source_tx_hash, region_id)` que se
 * transfiere a la región en `SIVeL3RegionalDonationV2` y queda auditable.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('regional_share_transfer')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('source_tx_hash', 'varchar(66)', (col) => col.notNull())
    .addColumn('region_id', 'integer', (col) => col.notNull())
    .addColumn('amount_micro', 'bigint', (col) => col.notNull())
    .addColumn('status', 'varchar(20)', (col) => col.notNull().defaultTo('pendiente'))
    .addColumn('tx_hash', 'varchar(66)')
    .addColumn('error', 'text')
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createIndex('uq_regional_share_source_region')
    .unique()
    .on('regional_share_transfer')
    .columns(['source_tx_hash', 'region_id'])
    .execute()

  await db.schema
    .createIndex('idx_regional_share_status')
    .on('regional_share_transfer')
    .column('status')
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_regional_share_status').ifExists().execute()
  await db.schema.dropIndex('uq_regional_share_source_region').ifExists().execute()
  await db.schema.dropTable('regional_share_transfer').ifExists().execute()
}
