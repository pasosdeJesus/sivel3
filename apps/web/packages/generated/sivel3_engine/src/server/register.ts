/**
 * Registro del motor en el host (`registerEngine`). El motor aporta las rutas;
 * la base y la sesión las inyecta el host.
 *
 * Rutas (mount.api = `/api/sivel2`):
 *   GET  /casos                    listado con filtros (fecha, titulo)
 *   GET  /casos/:id                detalle con víctimas y presuntos responsables
 *   POST /casos                    alta
 *   PUT|PATCH /casos/:id           edición
 *   DELETE /casos/:id              borrado
 *
 * https://gitlab.com/pasosdeJesus/si-jrscol2/-/work_items/5
 */
import type { EngineHandler, Sivel2Deps } from './deps.js'

export const RUTAS = {
  casos: 'GET /casos',
  caso: 'GET /casos/:id',
  crearCaso: 'POST /casos',
  actualizarCaso: 'PUT /casos/:id',
  parchearCaso: 'PATCH /casos/:id',
  eliminarCaso: 'DELETE /casos/:id',
} as const

export function registerSivel2(deps: Sivel2Deps): void {
  if (!deps.registerEngine) return
  deps.registerEngine('sivel2', {
    [RUTAS.casos]: () =>
      import('./handlers.js').then((modulo) => modulo.makeGetCasos(deps)),
    [RUTAS.caso]: () =>
      import('./handlers.js').then((modulo) => modulo.makeGetCaso(deps)),
    [RUTAS.crearCaso]: () =>
      import('./handlers.js').then((modulo) => modulo.makePostCaso(deps)),
    [RUTAS.actualizarCaso]: () =>
      import('./handlers.js').then((modulo) => modulo.makePutCaso(deps)),
    [RUTAS.parchearCaso]: () =>
      import('./handlers.js').then((modulo) => modulo.makePutCaso(deps)),
    [RUTAS.eliminarCaso]: () =>
      import('./handlers.js').then((modulo) => modulo.makeDeleteCaso(deps)),
  })
}

export type { EngineHandler, Sivel2Deps }
