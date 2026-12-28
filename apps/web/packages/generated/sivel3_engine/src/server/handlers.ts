/**
 * Handlers HTTP del motor `sivel2` (`Request`/`Response` estándar): casos con
 * víctimas y presuntos responsables. Traducción mínima de `CasosController`.
 *
 * https://gitlab.com/pasosdeJesus/si-jrscol2/-/work_items/5
 */
import {
  actualizarCaso,
  casoPorId,
  contarCasos,
  crearCaso,
  eliminarCaso,
  listarCasos,
  normalizarFiltrosCasos,
  type EntradaCaso,
  type FiltrosCasos,
} from '../casos.js'
import type { EngineHandler, Sivel2Deps, Usuario } from './deps.js'

const CABECERAS = { 'content-type': 'application/json; charset=utf-8' }

function json(cuerpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: CABECERAS })
}

function idDe(params: Record<string, string>): number | null {
  const id = Number(params.id)
  return Number.isInteger(id) && id > 0 ? id : null
}

async function cuerpoJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const cuerpo = await req.json()
    if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return null
    return cuerpo as Record<string, unknown>
  } catch {
    return null
  }
}

type Sesion = { usuario: Usuario } | { error: Response }

async function exigirSesion(deps: Sivel2Deps, req: Request): Promise<Sesion> {
  if (!deps.usuarioActual) return { error: json({ error: 'no_autenticado' }, 401) }
  const usuario = await deps.usuarioActual(req)
  return usuario ? { usuario } : { error: json({ error: 'no_autenticado' }, 401) }
}

async function exigirEscritura(deps: Sivel2Deps, req: Request): Promise<Sesion> {
  const sesion = await exigirSesion(deps, req)
  if ('error' in sesion) return sesion
  if (!deps.puedeEscribir || !(await deps.puedeEscribir(sesion.usuario, req))) {
    return { error: json({ error: 'no_autorizado' }, 403) }
  }
  return sesion
}

/** Completa `usuarioId` de las etiquetas nuevas con el usuario de la sesión. */
function conUsuarioEnEtiquetas(
  cuerpo: Record<string, unknown>,
  usuario: Usuario,
): Record<string, unknown> {
  if (!Array.isArray(cuerpo.etiquetas)) return cuerpo
  return {
    ...cuerpo,
    etiquetas: (cuerpo.etiquetas as unknown[]).map((etiqueta) => {
      if (!etiqueta || typeof etiqueta !== 'object' || Array.isArray(etiqueta)) return etiqueta
      const fila = etiqueta as Record<string, unknown>
      if (fila.eliminar) return fila
      if (fila.usuarioId === undefined || fila.usuarioId === null || fila.usuarioId === '') {
        return { ...fila, usuarioId: usuario.id }
      }
      return fila
    }),
  }
}

async function puedeCambiarEtiquetas(
  deps: Sivel2Deps,
  req: Request,
  usuario: Usuario,
  cuerpo: Record<string, unknown>,
): Promise<Response | null> {
  if (cuerpo.etiquetas === undefined) return null
  if (!deps.puedeCompartir || !(await deps.puedeCompartir(usuario, req))) {
    return json({ error: 'no_autorizado' }, 403)
  }
  return null
}

function errorInterno(error: unknown): Response {
  const mensaje = error instanceof Error ? error.message : String(error)
  if (mensaje.includes('no existe')) return json({ error: 'no_encontrado' }, 404)
  return json({ error: 'error_interno' }, 500)
}

export function makeGetCasos(deps: Sivel2Deps): EngineHandler {
  return async function GET(req) {
    const sesion = await exigirSesion(deps, req)
    if ('error' in sesion) return sesion.error
    try {
      const url = new URL(req.url)
      const parametros: Record<string, string> = {}
      for (const [clave, valor] of url.searchParams.entries()) {
        if (clave !== 'limite' && clave !== 'desplazamiento') parametros[clave] = valor
      }
      const filtros: FiltrosCasos = normalizarFiltrosCasos(parametros)
      filtros.orden = filtros.orden ?? 'fecharec'
      // Rol 2 (Invitado Nacional): sólo casos con etiqueta de compartir del
      // usuario (`casos_controller.rb:206-218, 231-244`).
      if (sesion.usuario.rol === 2) {
        filtros.etiquetaIds = sesion.usuario.etiquetaIds ?? []
      }
      const limite = url.searchParams.get('limite')
      if (limite !== null) {
        const numero = Number(limite)
        if (!Number.isInteger(numero) || numero < 1) {
          return json({ error: 'filtro_invalido', filtro: 'limite' }, 400)
        }
        filtros.limite = numero
      }
      const desplazamiento = url.searchParams.get('desplazamiento')
      if (desplazamiento !== null) {
        const numero = Number(desplazamiento)
        if (!Number.isInteger(numero) || numero < 0) {
          return json({ error: 'filtro_invalido', filtro: 'desplazamiento' }, 400)
        }
        filtros.desplazamiento = numero
      }
      return json({
        casos: await listarCasos(deps.db(), filtros),
        total: await contarCasos(deps.db(), filtros),
      })
    } catch (error) {
      return errorInterno(error)
    }
  }
}

export function makePostCaso(deps: Sivel2Deps): EngineHandler {
  return async function POST(req) {
    const sesion = await exigirEscritura(deps, req)
    if ('error' in sesion) return sesion.error
    const cuerpo = await cuerpoJson(req)
    if (!cuerpo) return json({ error: 'faltan_datos' }, 400)
    const denegado = await puedeCambiarEtiquetas(deps, req, sesion.usuario, cuerpo)
    if (denegado) return denegado
    const datos = conUsuarioEnEtiquetas(cuerpo, sesion.usuario)
    try {
      const resultado = await crearCaso(
        deps.db(),
        datos as unknown as EntradaCaso,
        {
          usuarioId: sesion.usuario.id,
          guardarPersonas: deps.guardarPersonasCaso,
        },
      )
      if (resultado.ok) return json({ id: resultado.id }, 201)
      return json({ error: 'validacion', errores: resultado.errores }, 422)
    } catch (error) {
      return errorInterno(error)
    }
  }
}

export function makeGetCaso(deps: Sivel2Deps): EngineHandler {
  return async function GET(req, ctx) {
    const sesion = await exigirSesion(deps, req)
    if ('error' in sesion) return sesion.error
    const id = idDe(ctx.params)
    if (id === null) return json({ error: 'id_invalido' }, 400)
    try {
      const caso = await casoPorId(deps.db(), id)
      if (!caso) return json({ error: 'no_encontrado' }, 404)
      if (sesion.usuario.rol === 2) {
        const permitidas = new Set(sesion.usuario.etiquetaIds ?? [])
        if (!caso.etiquetas.some((etiqueta) => permitidas.has(etiqueta.etiquetaId))) {
          return json({ error: 'no_autorizado' }, 403)
        }
      }
      return json(caso)
    } catch (error) {
      return errorInterno(error)
    }
  }
}

export function makePutCaso(deps: Sivel2Deps): EngineHandler {
  return async function PUT(req, ctx) {
    const sesion = await exigirEscritura(deps, req)
    if ('error' in sesion) return sesion.error
    const id = idDe(ctx.params)
    if (id === null) return json({ error: 'id_invalido' }, 400)
    const cuerpo = await cuerpoJson(req)
    if (!cuerpo) return json({ error: 'faltan_datos' }, 400)
    const denegado = await puedeCambiarEtiquetas(deps, req, sesion.usuario, cuerpo)
    if (denegado) return denegado
    const datos = conUsuarioEnEtiquetas(cuerpo, sesion.usuario)
    try {
      const resultado = await actualizarCaso(
        deps.db(),
        id,
        datos as unknown as EntradaCaso,
        {
          usuarioId: sesion.usuario.id,
          guardarPersonas: deps.guardarPersonasCaso,
        },
      )
      if (resultado.ok) return json({ id: resultado.id })
      if (resultado.noEncontrado) return json({ error: 'no_encontrado' }, 404)
      return json({ error: 'validacion', errores: resultado.errores }, 422)
    } catch (error) {
      return errorInterno(error)
    }
  }
}

export function makeDeleteCaso(deps: Sivel2Deps): EngineHandler {
  return async function DELETE(req, ctx) {
    const sesion = await exigirEscritura(deps, req)
    if ('error' in sesion) return sesion.error
    const id = idDe(ctx.params)
    if (id === null) return json({ error: 'id_invalido' }, 400)
    try {
      const resultado = await eliminarCaso(deps.db(), id, deps.antesDeEliminarCaso)
      if (resultado.ok) return json({ id: resultado.id })
      return json({ error: 'no_encontrado' }, 404)
    } catch (error) {
      return errorInterno(error)
    }
  }
}
