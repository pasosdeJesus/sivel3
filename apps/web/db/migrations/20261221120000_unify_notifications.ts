import { Kysely, sql } from 'kysely'

/**
 * Unifies the sivel3 `notifications` table with the canonical schema exported by
 * `@pasosdejesus/m/notifications` (R-#90): `type`, `ref_key`, `link`, `is_read`,
 * recipient opaque (`operator`, `wallet:<address>`, `user:<id>`) and idempotence
 * by `(recipient, type, ref_key)`. Existing rows keep their content and the
 * legacy `wallet` moves into `payload.wallet`.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE notifications RENAME COLUMN kind TO type`.execute(db)
  await sql`ALTER TABLE notifications RENAME COLUMN reference TO ref_key`.execute(db)
  await sql`ALTER TABLE notifications ALTER COLUMN recipient TYPE varchar(120)`.execute(db)
  await sql`ALTER TABLE notifications ADD COLUMN link varchar(500)`.execute(db)
  await sql`ALTER TABLE notifications ADD COLUMN is_read boolean NOT NULL DEFAULT false`.execute(db)
  await sql`
    UPDATE notifications
    SET is_read = (read_at IS NOT NULL),
        payload = CASE
          WHEN wallet IS NOT NULL AND (payload IS NULL OR NOT (payload ? 'wallet'))
            THEN COALESCE(payload, '{}'::jsonb) || jsonb_build_object('wallet', wallet)
          ELSE payload
        END
  `.execute(db)
  await sql`ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_reference_key`.execute(db)
  await sql`ALTER TABLE notifications DROP COLUMN IF EXISTS wallet`.execute(db)
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS notifications_recipient_type_ref_key_unique
    ON notifications (recipient, type, ref_key)
  `.execute(db)
  await sql`
    CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
    ON notifications (recipient, is_read)
  `.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_notifications_recipient_unread`.execute(db)
  await sql`DROP INDEX IF EXISTS notifications_recipient_type_ref_key_unique`.execute(db)
  await sql`ALTER TABLE notifications ADD COLUMN wallet varchar(42)`.execute(db)
  await sql`
    UPDATE notifications
    SET wallet = payload->>'wallet'
    WHERE payload ? 'wallet'
  `.execute(db)
  await sql`ALTER TABLE notifications DROP COLUMN IF EXISTS is_read`.execute(db)
  await sql`ALTER TABLE notifications DROP COLUMN IF EXISTS link`.execute(db)
  await sql`ALTER TABLE notifications RENAME COLUMN ref_key TO reference`.execute(db)
  await sql`ALTER TABLE notifications RENAME COLUMN type TO kind`.execute(db)
  await sql`ALTER TABLE notifications ALTER COLUMN recipient TYPE varchar(40)`.execute(db)
  await sql`
    ALTER TABLE notifications
    ADD CONSTRAINT notifications_reference_key UNIQUE (reference)
  `.execute(db)
}
