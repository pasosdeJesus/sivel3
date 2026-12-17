import { Kysely } from 'kysely'

/**
 * Guarda el monto en USDT recibido en las compras de créditos (R-#75): la
 * contabilidad del tope mensual necesita la base de ingresos en USDT, que no
 * se puede reconstruir con fidelidad desde los créditos acreditados.
 * Sólo las filas de compra lo llenan; el resto queda NULL.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('credit_ledger')
    .addColumn('usdt_micro', 'bigint')
    .execute()
  await db.schema
    .createIndex('idx_credit_ledger_reason_usdt')
    .on('credit_ledger')
    .columns(['reason', 'created_at'])
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_credit_ledger_reason_usdt').ifExists().execute()
  await db.schema.alterTable('credit_ledger').dropColumn('usdt_micro').execute()
}
