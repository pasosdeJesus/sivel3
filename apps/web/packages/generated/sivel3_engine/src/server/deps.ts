/**
 * Dependencias que el host inyecta en `sivel2`: base, sesión y autorización de
 * escritura. El motor no conoce la app ni decide permisos.
 *
 * https://gitlab.com/pasosdeJesus/si-jrscol2/-/work_items/5
 */
import type { Kysely } from 'kysely'

import type { GuardarPersonasCaso } from '../casos.js'
import type { DB } from '../model.js'

export type EngineHandler = (
  req: Request,
  ctx: { params: Record<string, string> },
) => Promise<Response>

export interface Usuario {
  id: number
  rol?: number | null
  etiquetaIds?: number[] | null
}

export interface Sivel2Deps {
  db: () => Kysely<DB>
  /** Usuario de la petición; sin esta dependencia todo responde 401. */
  usuarioActual?: (req: Request) => Promise<Usuario | null>
  /** Autoriza crear/editar/borrar casos; sin ella, 403. */
  puedeEscribir?: (usuario: Usuario, req: Request) => boolean | Promise<boolean>
  /** Autoriza poner/quitar etiquetas para compartir (`compartir`, REQ/14). */
  puedeCompartir?: (usuario: Usuario, req: Request) => boolean | Promise<boolean>
  /** Borra tablas dependientes (p. ej. el dominio `sivel2_sjr`) dentro de la misma transacción. */
  antesDeEliminarCaso?: (db: Kysely<DB>, id: number) => Promise<void>
  /** Valida y guarda personas (`msip_persona`) dentro de la transacción del caso. */
  guardarPersonasCaso?: GuardarPersonasCaso
  /** Registro de motores del host (`registerEngine`), opcional. */
  registerEngine?: (nombre: string, handlers: Record<string, () => Promise<EngineHandler>>) => void
}
