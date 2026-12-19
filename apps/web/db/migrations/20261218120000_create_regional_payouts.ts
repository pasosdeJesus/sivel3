import { Kysely } from 'kysely'

/**
 * Pagos de los fondos regionales (R-#78): recompensas ciudadanas y compensación
 * de documentadores en USDT desde `SIVeL3RegionalDonationV2`, con equivalente en
 * créditos cuando el fondo no tiene saldo o llave. Cada pago queda auditable por
 * `(kind, reference)` y no guarda datos personales de víctimas ni fuentes.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('regional_payout')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('kind', 'varchar(32)', (col) => col.notNull())
    .addColumn('reference', 'varchar(120)', (col) => col.notNull())
    .addColumn('region_id', 'integer', (col) => col.notNull())
    .addColumn('wallet', 'varchar(42)', (col) => col.notNull())
    .addColumn('pre_alert_id', 'integer')
    .addColumn('score', 'integer')
    .addColumn('amount_micro', 'bigint', (col) => col.notNull().defaultTo('0'))
    .addColumn('credits', 'integer')
    .addColumn('rule', 'varchar(80)', (col) => col.notNull())
    .addColumn('status', 'varchar(20)', (col) => col.notNull().defaultTo('pendiente'))
    .addColumn('tx_hash', 'varchar(66)')
    .addColumn('error', 'text')
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('paid_at', 'timestamp')
    .execute()

  await db.schema
    .createIndex('uq_regional_payout_kind_reference')
    .unique()
    .on('regional_payout')
    .columns(['kind', 'reference'])
    .execute()

  await db.schema
    .createIndex('idx_regional_payout_status')
    .on('regional_payout')
    .column('status')
    .execute()

  await db.schema
    .createIndex('idx_regional_payout_wallet_month')
    .on('regional_payout')
    .columns(['wallet', 'kind', 'created_at'])
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_regional_payout_wallet_month').ifExists().execute()
  await db.schema.dropIndex('idx_regional_payout_status').ifExists().execute()
  await db.schema.dropIndex('uq_regional_payout_kind_reference').ifExists().execute()
  await db.schema.dropTable('regional_payout').ifExists().execute()
}
