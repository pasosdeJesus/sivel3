import { Kysely } from 'kysely'

/**
 * Preferencia de anonimización del nombre de una víctima (R-#74, VISION.md §3.1):
 * permanente o temporal (hasta una fecha). Se guarda por `person_id` y sin datos
 * personales, sólo la auditoría de quién la solicitó. Las vistas estructuradas y
 * de detalle omiten el nombre mientras esté vigente.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('victim_anonymization')
    .addColumn('person_id', 'integer', (col) => col.primaryKey())
    .addColumn('permanente', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('hasta', 'timestamp')
    .addColumn('requested_by_wallet', 'varchar(42)', (col) => col.notNull())
    .addColumn('requested_by_role', 'varchar(20)', (col) => col.notNull().defaultTo('victim'))
    .addColumn('revoked_at', 'timestamp')
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('victim_anonymization').ifExists().execute()
}
