import { sql, type Kysely } from 'kysely'

/**
 * La referencia del libro mayor pasa a ser idempotente por billetera, no global.
 *
 * Las referencias como `cuota:2026-12:0x...`, `prealerta:<id>` o
 * `exportacion:<caso>:<formato>` son por billetera: con la unicidad global, la
 * primera billetera que usa una referencia hacía que otra recibiera un cobro como
 * "duplicado" y no pagara (R-#17, R-#72). Se cambia la restricción única de
 * `reference` por la clave compuesta `(wallet, reference)`.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE credit_ledger DROP CONSTRAINT IF EXISTS credit_ledger_reference_key`.execute(db)
  await sql`DROP INDEX IF EXISTS credit_ledger_reference_key`.execute(db)
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_credit_ledger_wallet_reference
    ON credit_ledger (wallet, reference)
  `.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP INDEX IF EXISTS uq_credit_ledger_wallet_reference`.execute(db)
  await sql`
    ALTER TABLE credit_ledger
    ADD CONSTRAINT credit_ledger_reference_key UNIQUE (reference)
  `.execute(db)
}
