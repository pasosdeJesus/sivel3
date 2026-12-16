import { Kysely } from 'kysely'

/**
 * Diezmo de ingresos por créditos y fondo de restauración (R-#18, R-#19,
 * VISION.md §6):
 *
 * - `tithe_transfer`: obligaciones/transferencias del 5% a la billetera del fondo
 *   de iglesias de learn.tg (`LEARNTG_CHURCH_FUND_ADDRESS`) y del 5% a la
 *   billetera del Fondo de Restauración, derivada de
 *   `RESTORATION_FUND_PRIVATE_KEY`. Una fila por `(source_tx_hash, kind)`: un
 *   reintento de la misma compra no paga dos veces.
 * - `victim_fund_payout`: desembolsos del Fondo de Restauración a víctimas
 *   acreditadas (R-#74): pago inmediato o fila de espera si no hay saldo/llave.
 *   Una fila por `wallet` para no duplicar el desembolso.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('tithe_transfer')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('source_tx_hash', 'varchar(66)', (col) => col.notNull())
    .addColumn('kind', 'varchar(20)', (col) => col.notNull())
    .addColumn('amount_micro', 'bigint', (col) => col.notNull())
    .addColumn('destination', 'varchar(42)')
    .addColumn('status', 'varchar(20)', (col) => col.notNull().defaultTo('pendiente'))
    .addColumn('tx_hash', 'varchar(66)')
    .addColumn('error', 'text')
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createIndex('uq_tithe_transfer_source_kind')
    .unique()
    .on('tithe_transfer')
    .columns(['source_tx_hash', 'kind'])
    .execute()

  await db.schema
    .createIndex('idx_tithe_transfer_status')
    .on('tithe_transfer')
    .column('status')
    .execute()

  await db.schema
    .createTable('victim_fund_payout')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('wallet', 'varchar(42)', (col) => col.unique().notNull())
    .addColumn('amount_micro', 'bigint', (col) => col.notNull())
    .addColumn('status', 'varchar(20)', (col) => col.notNull().defaultTo('pendiente'))
    .addColumn('tx_hash', 'varchar(66)')
    .addColumn('error', 'text')
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('paid_at', 'timestamp')
    .execute()

  await db.schema
    .createIndex('idx_victim_fund_payout_status')
    .on('victim_fund_payout')
    .column('status')
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_victim_fund_payout_status').ifExists().execute()
  await db.schema.dropTable('victim_fund_payout').ifExists().execute()
  await db.schema.dropIndex('idx_tithe_transfer_status').ifExists().execute()
  await db.schema.dropIndex('uq_tithe_transfer_source_kind').ifExists().execute()
  await db.schema.dropTable('tithe_transfer').ifExists().execute()
}
