import { Kysely } from 'kysely'

/**
 * Acreditación de víctimas (R-#74): una billetera acreditada por un documentador o
 * por el operador puede ver gratis el detalle de todos los casos donde figure
 * como víctima la `person_id` acreditada (VISION.md §3.1). No da compras ni otras
 * operaciones gratuitas. Se guarda sólo la billetera, la persona (`msip_persona.id`)
 * y la auditoría de quién/cómo la acreditó; nunca datos personales de la víctima.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('victim_accreditation')
    .addColumn('wallet', 'varchar(42)', (col) => col.primaryKey())
    .addColumn('person_id', 'integer', (col) => col.notNull())
    .addColumn('accredited_by', 'varchar(64)', (col) => col.notNull())
    .addColumn('accredited_via', 'varchar(20)', (col) => col.notNull())
    .addColumn('accredited_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .addColumn('revoked_at', 'timestamp')
    .addColumn('revoked_by', 'varchar(64)')
    .addColumn('updated_at', 'timestamp', (col) => col.notNull().defaultTo('now()'))
    .execute()

  await db.schema
    .createIndex('idx_victim_accreditation_person')
    .on('victim_accreditation')
    .column('person_id')
    .execute()
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_victim_accreditation_person').ifExists().execute()
  await db.schema.dropTable('victim_accreditation').ifExists().execute()
}
