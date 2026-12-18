import { Kysely } from 'kysely'

/**
 * Notas aportadas por ciudadanos (propuestas por notas y notas de enriquecimiento)
 * cifradas en la aplicación con XChaCha20-Poly1305 (libsodium) y `SIVEL3_NOTES_KEY` (32 bytes).
 *
 * - `ciphertext`, `iv`, `auth_tag`: partes separadas para permitir rotación de
 *   llave (`key_version`) sin guardar el texto plano en la base.
 * - `kind`: `proposal` para las notas del borrador; se deja extensible a
 *   `enrichment` cuando se migre `pre_alert.citizen_notes`.
 * - Una nota por `(pre_alert_id, kind)`.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('pre_alert_note')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('pre_alert_id', 'integer', (col) =>
      col.notNull().references('pre_alert.id').onDelete('cascade'),
    )
    .addColumn('kind', 'varchar(20)', (col) => col.notNull().defaultTo('proposal'))
    .addColumn('ciphertext', 'text', (col) => col.notNull())
    .addColumn('iv', 'varchar(32)', (col) => col.notNull())
    .addColumn('auth_tag', 'varchar(32)', (col) => col.notNull())
    .addColumn('key_version', 'integer', (col) => col.notNull().defaultTo(1))
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createIndex('uq_pre_alert_note_alert_kind')
    .unique()
    .on('pre_alert_note')
    .columns(['pre_alert_id', 'kind'])
    .execute()

  await db.schema
    .createIndex('idx_pre_alert_note_created_at')
    .on('pre_alert_note')
    .column('created_at')
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_pre_alert_note_created_at').ifExists().execute()
  await db.schema.dropIndex('uq_pre_alert_note_alert_kind').ifExists().execute()
  await db.schema.dropTable('pre_alert_note').ifExists().execute()
}
