import { Kysely, sql } from 'kysely'

/**
 * Créditos como gas (VISION.md §5, R-#72): el precio de una prealerta deja de ser
 * 1 USDT fijo y pasa a créditos, así que la reserva guarda qué se cobró y con qué
 * regla, y cada asiento del libro mayor guarda la versión de la tabla de precios
 * (`gas_version`) y la `rule` aplicada, para poder auditar un cobro hecho con la
 * tabla anterior.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pre_alert')
    .addColumn('price_credits', 'integer')
    .addColumn('price_rule', 'varchar(80)')
    .execute()

  await db.schema
    .alterTable('credit_ledger')
    .addColumn('gas_version', 'integer')
    .addColumn('rule', 'varchar(80)')
    .execute()

  // Los asientos anteriores siguen siendo válidos: la 1 es la tabla vigente al
  // momento de la migración.
  await sql`UPDATE credit_ledger SET gas_version = 1 WHERE gas_version IS NULL`.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('credit_ledger').dropColumn('rule').execute()
  await db.schema.alterTable('credit_ledger').dropColumn('gas_version').execute()
  await db.schema.alterTable('pre_alert').dropColumn('price_rule').execute()
  await db.schema.alterTable('pre_alert').dropColumn('price_credits').execute()
}
