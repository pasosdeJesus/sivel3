import { Kysely, sql } from 'kysely'

/**
 * Enlace entre una prealerta y el caso `sivel2_gen_caso` que nace de ella
 * (R-#93). Una prealerta sólo puede apuntar a un caso y un caso no puede ser
 * reclamado por dos prealertas; `ON DELETE SET NULL` conserva la prealerta si
 * el caso se borra.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pre_alert')
    .addColumn('caso_id', 'integer')
    .execute()
  await sql`
    ALTER TABLE pre_alert
    ADD CONSTRAINT pre_alert_caso_id_fkey
    FOREIGN KEY (caso_id) REFERENCES sivel2_gen_caso(id) ON DELETE SET NULL
  `.execute(db)
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS pre_alert_caso_id_unique
    ON pre_alert (caso_id)
    WHERE caso_id IS NOT NULL
  `.execute(db)
  await db.schema
    .createIndex('idx_pre_alert_caso_id')
    .on('pre_alert')
    .column('caso_id')
    .ifNotExists()
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_pre_alert_caso_id').ifExists().execute()
  await sql`DROP INDEX IF EXISTS pre_alert_caso_id_unique`.execute(db)
  await sql`ALTER TABLE pre_alert DROP CONSTRAINT IF EXISTS pre_alert_caso_id_fkey`.execute(db)
  await db.schema.alterTable('pre_alert').dropColumn('caso_id').execute()
}
