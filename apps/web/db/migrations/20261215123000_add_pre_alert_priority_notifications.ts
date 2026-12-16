import { Kysely, sql } from 'kysely'

/**
 * Prioridad de 24 h para quien propone una prealerta (R-#72) y notificaciones
 * para el operador (apelaciones de `sin_caso`). `priority_until` marca el fin de
 * la ventana exclusiva del autor; al vencer el borrador pasa al mercado.
 * `notifications` guarda avisos internos mínimos (sin datos personales de víctimas).
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pre_alert')
    .addColumn('priority_until', 'timestamp')
    .execute()

  await sql`
    UPDATE pre_alert
    SET priority_until = created_at + interval '24 hours'
    WHERE status = 'draft' AND priority_until IS NULL
  `.execute(db)

  await db.schema
    .createTable('notifications')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('kind', 'varchar(40)', (col) => col.notNull())
    .addColumn('recipient', 'varchar(40)', (col) => col.notNull().defaultTo('operator'))
    .addColumn('wallet', 'varchar(42)')
    .addColumn('title', 'text', (col) => col.notNull())
    .addColumn('body', 'text')
    .addColumn('payload', 'jsonb')
    .addColumn('reference', 'varchar(150)', (col) => col.unique())
    .addColumn('read_at', 'timestamp')
    .addColumn('created_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createIndex('idx_notifications_recipient_created')
    .on('notifications')
    .columns(['recipient', 'created_at'])
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_notifications_recipient_created').ifExists().execute()
  await db.schema.dropTable('notifications').ifExists().execute()
  await db.schema.alterTable('pre_alert').dropColumn('priority_until').execute()
}
