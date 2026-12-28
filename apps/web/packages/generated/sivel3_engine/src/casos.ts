/**
 * Casos de violencia de `sivel2`: listado, detalle, alta y edición con
 * víctimas individuales y colectivas y presuntos responsables.
 *
 * **Traducción de** `Sivel2Gen::Caso` y `CasosController` para el flujo mínimo
 * del port (REQ/5 §7, bloque B). Las respuestas de `mr519`, anexos y reportes
 * llegan en bloques posteriores; las etiquetas para compartir del caso se
 * guardan/leen aquí (`etiquetas`).
 *
 * https://gitlab.com/pasosdeJesus/si-jrscol2/-/work_items/5
 */
import { sql, type Kysely } from 'kysely'

import type { DB } from './model.js'

type K = any

export interface ResumenCaso {
  id: number
  fecha: string
  titulo: string | null
  memo: string | null
  fecharec?: string | null
  contacto?: string | null
  oficina?: string | null
  nusuario?: string | null
  expulsion?: string | null
  llegada?: string | null
  ultimaatencionFecha?: string | null
}

export interface ResumenCaso1612 {
  id: number
  fecha: string
  fecharec: string | null
  tipificacion: string | null
  victimas: string | null
  ubicaciones: string | null
  presponsables: string | null
  descripcion: string | null
  memo1612: string | null
}

export interface Caso extends ResumenCaso {
  hora: string | null
  duracion: string | null
  grconfiabilidad: string | null
  gresclarecimiento: string | null
  grimpunidad: string | null
  grinformacion: string | null
  bienes: string | null
  intervaloId: number | null
  ubicacionId: number | null
  ubicacionpreprincipalId: number | null
  victimas: Victima[]
  victimasColectivas: VictimaColectiva[]
  presuntosResponsables: CasoPresponsable[]
  contextos: number[]
  regiones: number[]
  fronteras: number[]
  antecedentes: number[]
  fuentesFrecuentes: CasoFuenteprensa[]
  otrasFuentes: CasoFotra[]
  combatientes: CombatienteCaso[]
  ubicaciones: CasoUbicacion[]
  etiquetas: CasoEtiqueta[]
}

export interface CasoFuenteprensa {
  id: number
  fecha: string
  fuenteprensaId: number | null
  ubicacion: string | null
  clasificacion: string | null
  ubicacionfisica: string | null
  anexoCasoId: number | null
}

export interface EntradaCasoFuenteprensa {
  id?: number
  fecha?: string | null
  fuenteprensaId?: number | null
  ubicacion?: string | null
  clasificacion?: string | null
  ubicacionfisica?: string | null
  anexoCasoId?: number | null
  eliminar?: boolean
}

export interface CasoFotra {
  id: number
  fecha: string
  nombre: string
  anotacion: string | null
  tfuente: string | null
  ubicacionfisica: string | null
  anexoCasoId: number | null
}

export interface EntradaCasoFotra {
  id?: number
  fecha?: string | null
  nombre?: string
  anotacion?: string | null
  tfuente?: string | null
  ubicacionfisica?: string | null
  anexoCasoId?: number | null
  eliminar?: boolean
}

export interface CombatienteCaso {
  id: number
  nombre: string
  alias: string | null
  edad: number | null
  sexo: string
  rangoedadId: number | null
  sectorsocialId: number | null
  vinculoestadoId: number | null
  filiacionId: number | null
  profesionId: number | null
  organizacionId: number | null
  organizacionarmada: number | null
  resagresionId: number | null
  antecedenteIds: number[]
}

export interface EntradaCasoCombatiente {
  id?: number
  nombre?: string
  alias?: string | null
  edad?: number | null
  sexo?: string
  rangoedadId?: number | null
  sectorsocialId?: number | null
  vinculoestadoId?: number | null
  filiacionId?: number | null
  profesionId?: number | null
  organizacionId?: number | null
  organizacionarmada?: number | null
  resagresionId?: number | null
  antecedenteIds?: number[]
  eliminar?: boolean
}

export interface CasoUbicacion {
  id: number
  paisId: number | null
  departamentoId: number | null
  municipioId: number | null
  centropobladoId: number | null
  lugar: string | null
  sitio: string | null
  tsitioId: number | null
  latitud: number | null
  longitud: number | null
  principal: boolean
}

export interface EntradaCasoUbicacion {
  id?: number
  paisId?: number | null
  departamentoId?: number | null
  municipioId?: number | null
  centropobladoId?: number | null
  lugar?: string | null
  sitio?: string | null
  tsitioId?: number | null
  latitud?: number | null
  longitud?: number | null
  principal?: boolean | null
  eliminar?: boolean
}

export interface CasoEtiqueta {
  id: number
  etiquetaId: number
  etiquetaNombre: string | null
  usuarioId: number
  fecha: string
  observaciones: string | null
}

export interface EntradaCasoEtiqueta {
  id?: number
  etiquetaId: number
  usuarioId?: number
  /** Fecha ISO; si se omite en una fila nueva se usa la fecha actual. */
  fecha?: string | null
  observaciones?: string | null
  eliminar?: boolean
}

export interface Victima {
  id: number
  personaId: number
  hijos: number | null
  profesionId: number
  rangoedadId: number
  filiacionId: number
  sectorsocialId: number
  organizacionId: number
  vinculoestadoId: number
  organizacionarmada: number
  iglesiaId: number | null
  orientacionsexual: string
  anotaciones: string | null
  contextosVictima: number[]
  antecedenteIds: number[]
  profesionsecIds: number[]
  sectorsocialsecIds: number[]
  otraorgaIds: number[]
}

export interface VictimaColectiva {
  id: number
  grupoperId: number
  grupoNombre: string | null
  personasaprox: number | null
  organizacionarmada: number | null
}

export interface CasoPresponsable {
  id: number
  presponsableId: number
  tipo: number
  bloque: string | null
  frente: string | null
  otro: string | null
  subdivision: string | null
}

export type DatosPersonaCaso = Record<string, unknown>

export interface EntradaVictima {
  id?: number
  personaId: number
  /**
   * Datos de `msip_persona` para actualizar a la persona de la víctima en la
   * misma transacción. El motor no interpreta su forma: los valida y guarda el
   * consumidor con el gancho `guardarPersonas` de `OpcionesGuardarCaso`.
   */
  persona?: DatosPersonaCaso
  hijos?: number | null
  profesionId?: number
  rangoedadId?: number
  filiacionId?: number
  sectorsocialId?: number
  organizacionId?: number
  vinculoestadoId?: number
  organizacionarmada?: number
  iglesiaId?: number | null
  orientacionsexual?: string
  anotaciones?: string | null
  contextosVictima?: number[]
  antecedenteIds?: number[]
  profesionsecIds?: number[]
  sectorsocialsecIds?: number[]
  otraorgaIds?: number[]
  eliminar?: boolean
}

export interface EntradaVictimaColectiva {
  id?: number
  grupoperId?: number
  /** Nombre para crear un `msip_grupoper` nuevo cuando no hay `grupoperId`. */
  grupoNombre?: string | null
  personasaprox?: number | null
  organizacionarmada?: number | null
  eliminar?: boolean
}

export interface EntradaCasoPresponsable {
  id?: number
  presponsableId: number
  tipo?: number
  bloque?: string | null
  frente?: string | null
  otro?: string | null
  subdivision?: string | null
  eliminar?: boolean
}

export interface EntradaCaso {
  fecha: string
  titulo?: string | null
  hora?: string | null
  duracion?: string | null
  memo: string
  grconfiabilidad?: string | null
  gresclarecimiento?: string | null
  grimpunidad?: string | null
  grinformacion?: string | null
  bienes?: string | null
  intervaloId?: number | null
  ubicacionId?: number | null
  ubicacionpreprincipalId?: number | null
  victimas?: EntradaVictima[]
  victimasColectivas?: EntradaVictimaColectiva[]
  presuntosResponsables?: EntradaCasoPresponsable[]
  contextos?: number[]
  regiones?: number[]
  fronteras?: number[]
  antecedentes?: number[]
  fuentesFrecuentes?: EntradaCasoFuenteprensa[]
  otrasFuentes?: EntradaCasoFotra[]
  combatientes?: EntradaCasoCombatiente[]
  ubicaciones?: EntradaCasoUbicacion[]
  etiquetas?: EntradaCasoEtiqueta[]
}

export type ErroresCaso = {
  caso?: Record<string, string>
  victimas?: Array<{ indice: number; errores: Record<string, string> }>
  victimasColectivas?: Array<{ indice: number; errores: Record<string, string> }>
  presuntosResponsables?: Array<{ indice: number; errores: Record<string, string> }>
  personas?: Array<{ indice: number; errores: Record<string, string> }>
  fuentesFrecuentes?: Array<{ indice: number; errores: Record<string, string> }>
  otrasFuentes?: Array<{ indice: number; errores: Record<string, string> }>
  combatientes?: Array<{ indice: number; errores: Record<string, string> }>
  ubicaciones?: Array<{ indice: number; errores: Record<string, string> }>
  etiquetas?: Array<{ indice: number; errores: Record<string, string> }>
}

export type ResultadoCaso =
  | { ok: true; id: number }
  | { ok: false; noEncontrado: true; errores?: undefined }
  | { ok: false; errores: ErroresCaso; noEncontrado?: undefined }

export type GuardarPersonasCaso = (
  trx: Kysely<DB>,
  datos: EntradaCaso,
  opciones: { usuarioId?: number },
) => Promise<
  | { ok: true }
  | { ok: false; errores: Array<{ indice: number; errores: Record<string, string> }> }
>

export interface OpcionesGuardarCaso {
  usuarioId?: number
  /**
   * Valida y guarda datos dependientes de otros motores dentro de la
   * transacción del caso (p. ej. `msip_persona`). Si devuelve error, el caso
   * se deshace completo.
   */
  guardarPersonas?: GuardarPersonasCaso
}

export type OrdenCasos = 'fecharec' | 'fecha' | 'codigo' | 'ultimaatencion_fecha'
export type PresentacionCasos = 'tabla' | 'tabla1612'

export interface FiltrosCasos {
  fechaIni?: string | null
  fechaFin?: string | null
  titulo?: string | null
  /** Paginación del listado; sin `limite` devuelve todo. */
  limite?: number | null
  desplazamiento?: number | null
  /**
   * Casos que tengan alguna de estas etiquetas (compartir del rol 2). Con un
   * arreglo vacío no hay casos permitidos, como el `where(false)` del legado.
   */
  etiquetaIds?: number[] | null
  /** Fecha de recepción (`sivel2_sjr_casosjr.fecharec`). */
  fecharecIni?: string | null
  fecharecFin?: string | null
  /** Contacto del caso (`nombressp` / `apellidossp`). */
  contactoNombres?: string | null
  contactoApellidos?: string | null
  tdocumentoId?: number | null
  numerodocumento?: string | null
  territorialId?: number | null
  oficinaId?: number | null
  asesorId?: number | null
  expulsionPaisId?: number | null
  expulsionDepartamentoId?: number | null
  expulsionMunicipioId?: number | null
  llegadaPaisId?: number | null
  llegadaDepartamentoId?: number | null
  llegadaMunicipioId?: number | null
  descripcion?: string | null
  nombres?: string | null
  apellidos?: string | null
  sexo?: string | null
  rangoedadId?: number | null
  categoriaId?: number | null
  etiqueta1Id?: number | null
  conetiqueta1?: boolean | null
  etiqueta2Id?: number | null
  conetiqueta2?: boolean | null
  codigo?: number[] | null
  ultimaatencionFechaIni?: string | null
  ultimaatencionFechaFin?: string | null
  atencionesFechaIni?: string | null
  atencionesFechaFin?: string | null
  departamentoId?: number | null
  orden?: OrdenCasos | null
  presentacion?: PresentacionCasos | null
}

const SEXOS_FILTRO = new Set(['M', 'H', 'O', 'S'])
const ORDENES_CASOS = new Set<OrdenCasos>([
  'fecharec',
  'fecha',
  'codigo',
  'ultimaatencion_fecha',
])

function textoFiltro(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null
  const texto = String(valor).trim()
  return texto === '' ? null : texto
}

function fechaFiltro(valor: unknown): string | null {
  const texto = textoFiltro(valor)
  return texto !== null && esFechaISO(texto) ? texto : null
}

function enteroFiltro(valor: unknown): number | null {
  const texto = textoFiltro(valor)
  if (texto === null) return null
  const numero = Number(texto)
  return Number.isInteger(numero) && numero > 0 ? numero : null
}

function booleanoFiltro(valor: unknown): boolean | null {
  if (valor === true || valor === false) return valor
  const texto = textoFiltro(valor)?.toLowerCase()
  if (!texto) return null
  if (['true', 't', '1', 'si', 'sí'].includes(texto)) return true
  if (['false', 'f', '0', 'no'].includes(texto)) return false
  return null
}

function listaCodigos(valor: unknown): number[] | null {
  if (valor === null || valor === undefined) return null
  const valores = Array.isArray(valor) ? valor : [valor]
  const numeros: number[] = []
  for (const item of valores) {
    for (const parte of String(item).split(/[^0-9]+/)) {
      if (parte === '') continue
      const numero = Number(parte)
      if (Number.isInteger(numero) && numero > 0) numeros.push(numero)
    }
  }
  const unicos = [...new Set(numeros)]
  return unicos.length > 0 ? unicos : null
}

/**
 * Normaliza los parámetros del listado de casos, con los mismos nombres que el
 * filtro avanzado del legado (`_filtro_avanzado.html.erb`).
 */
export function normalizarFiltrosCasos(
  parametros: Record<string, unknown> = {},
): FiltrosCasos {
  const sexo = textoFiltro(parametros.sexo)?.toUpperCase() ?? null
  const orden = textoFiltro(parametros.orden) as OrdenCasos | null
  return {
    fechaIni: fechaFiltro(parametros.fechaini),
    fechaFin: fechaFiltro(parametros.fechafin),
    titulo: textoFiltro(parametros.titulo),
    fecharecIni: fechaFiltro(parametros.fecharecini),
    fecharecFin: fechaFiltro(parametros.fecharecfin),
    contactoNombres: textoFiltro(parametros.nombressp),
    contactoApellidos: textoFiltro(parametros.apellidossp),
    tdocumentoId: enteroFiltro(parametros.tdocumento),
    numerodocumento: textoFiltro(parametros.numerodocumento),
    territorialId: enteroFiltro(parametros.territorial_id),
    oficinaId: enteroFiltro(parametros.oficina_id),
    asesorId: enteroFiltro(parametros.usuario_id),
    expulsionPaisId: enteroFiltro(parametros.expulsion_pais_id),
    expulsionDepartamentoId: enteroFiltro(parametros.expulsion_departamento_id),
    expulsionMunicipioId: enteroFiltro(parametros.expulsion_municipio_id),
    llegadaPaisId: enteroFiltro(parametros.llegada_pais_id),
    llegadaDepartamentoId: enteroFiltro(parametros.llegada_departamento_id),
    llegadaMunicipioId: enteroFiltro(parametros.llegada_municipio_id),
    descripcion: textoFiltro(parametros.descripcion),
    nombres: textoFiltro(parametros.nombres),
    apellidos: textoFiltro(parametros.apellidos),
    sexo: sexo && SEXOS_FILTRO.has(sexo) ? sexo : null,
    rangoedadId: enteroFiltro(parametros.rangoedad_id),
    categoriaId: enteroFiltro(parametros.categoria_id),
    etiqueta1Id: enteroFiltro(parametros.etiqueta1),
    conetiqueta1: booleanoFiltro(parametros.conetiqueta1) ?? true,
    etiqueta2Id: enteroFiltro(parametros.etiqueta2),
    conetiqueta2: booleanoFiltro(parametros.conetiqueta2) ?? true,
    codigo: listaCodigos(parametros.codigo),
    ultimaatencionFechaIni: fechaFiltro(parametros.ultimaatencion_fechaini),
    ultimaatencionFechaFin: fechaFiltro(parametros.ultimaatencion_fechafin),
    atencionesFechaIni: fechaFiltro(parametros.atenciones_fechaini),
    atencionesFechaFin: fechaFiltro(parametros.atenciones_fechafin),
    departamentoId: enteroFiltro(parametros.departamento_id),
    orden: orden && ORDENES_CASOS.has(orden) ? orden : null,
    presentacion: parametros.dispresenta === 'tabla1612' ? 'tabla1612' : 'tabla',
  }
}

const LIMITES = {
  titulo: 50,
  hora: 10,
  duracion: 10,
  grconfiabilidad: 5,
  gresclarecimiento: 5,
  grimpunidad: 8,
  grinformacion: 8,
  bloque: 50,
  frente: 50,
  otro: 500,
  subdivision: 500,
  anotaciones: 1000,
  memo: 100000,
} as const

const ORIENTACIONES = new Set(['B', 'G', 'H', 'I', 'L', 'O', 'S', 'T'])

function idsPositivos(valor: unknown): boolean {
  return Array.isArray(valor) && valor.every((id) => enteroPositivo(id))
}

function vacio(errores: Record<string, unknown>): boolean {
  return Object.keys(errores).length === 0
}

function enteroPositivo(valor: unknown): boolean {
  return Number.isInteger(valor) && (valor as number) > 0
}

function esFechaISO(valor: string | null | undefined): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor ?? '')
  if (!partes) return false
  const fecha = new Date(Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3])))
  return fecha.getUTCFullYear() === Number(partes[1]) &&
    fecha.getUTCMonth() === Number(partes[2]) - 1 &&
    fecha.getUTCDate() === Number(partes[3])
}

function fechaISO(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null
  if (typeof valor === 'string') return valor.slice(0, 10)
  if (valor instanceof Date) return valor.toISOString().slice(0, 10)
  return String(valor).slice(0, 10)
}

function hoyISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export function validarCaso(datos: EntradaCaso, hoy = hoyISO()): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos.fecha) errores.fecha = 'requerido'
  else if (!esFechaISO(datos.fecha)) errores.fecha = 'invalida'
  else if (datos.fecha > hoy) errores.fecha = 'futura'
  if ((datos.memo ?? '').trim() === '') errores.memo = 'requerido'
  else if ((datos.memo ?? '').length > LIMITES.memo) errores.memo = 'largo'
  if ((datos.titulo ?? '').length > LIMITES.titulo) errores.titulo = 'largo'
  if ((datos.hora ?? '').length > LIMITES.hora) errores.hora = 'largo'
  if ((datos.duracion ?? '').length > LIMITES.duracion) errores.duracion = 'largo'
  for (const campo of ['grconfiabilidad', 'gresclarecimiento', 'grimpunidad', 'grinformacion'] as const) {
    if ((datos[campo] ?? '').length > LIMITES[campo]) errores[campo] = 'largo'
  }
  if ((datos.bienes ?? '').length > LIMITES.memo) errores.bienes = 'largo'
  for (const campo of ['intervaloId', 'ubicacionId', 'ubicacionpreprincipalId'] as const) {
    const valor = datos[campo]
    if (valor !== undefined && valor !== null && !enteroPositivo(valor)) errores[campo] = 'invalido'
  }
  for (const campo of ['contextos', 'regiones', 'fronteras', 'antecedentes'] as const) {
    if (datos[campo] !== undefined && !idsPositivos(datos[campo] as number[])) {
      errores[campo] = 'invalido'
    }
  }
  if (datos.etiquetas !== undefined && !Array.isArray(datos.etiquetas)) {
    errores.etiquetas = 'invalido'
  }
  return errores
}

function validarEtiqueta(datos: EntradaCasoEtiqueta): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos || typeof datos !== 'object' || datos.eliminar) return errores
  if (!datos.etiquetaId || !enteroPositivo(datos.etiquetaId)) {
    errores.etiquetaId = 'requerido'
  }
  if (datos.usuarioId !== undefined && datos.usuarioId !== null && !enteroPositivo(datos.usuarioId)) {
    errores.usuarioId = 'invalido'
  }
  if (datos.fecha !== undefined && datos.fecha !== null && !esFechaISO(datos.fecha)) {
    errores.fecha = 'invalida'
  }
  if ((datos.observaciones ?? '').length > 5000) errores.observaciones = 'largo'
  return errores
}

function validarVictima(datos: EntradaVictima): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos.personaId || !enteroPositivo(datos.personaId)) errores.personaId = 'requerido'
  if (datos.hijos !== undefined && datos.hijos !== null) {
    if (!Number.isInteger(datos.hijos) || datos.hijos < 0 || datos.hijos > 100) {
      errores.hijos = 'invalido'
    }
  }
  for (const campo of [
    'profesionId', 'rangoedadId', 'filiacionId', 'sectorsocialId',
    'organizacionId', 'vinculoestadoId', 'organizacionarmada', 'iglesiaId',
  ] as const) {
    const valor = datos[campo]
    if (valor !== undefined && valor !== null && !enteroPositivo(valor)) errores[campo] = 'invalido'
  }
  if (
    datos.orientacionsexual !== undefined &&
    datos.orientacionsexual !== null &&
    !ORIENTACIONES.has(datos.orientacionsexual)
  ) {
    errores.orientacionsexual = 'invalida'
  }
  if ((datos.anotaciones ?? '').length > LIMITES.anotaciones) errores.anotaciones = 'largo'
  for (const campo of [
    'contextosVictima',
    'antecedenteIds',
    'profesionsecIds',
    'sectorsocialsecIds',
    'otraorgaIds',
  ] as const) {
    if (datos[campo] !== undefined && !idsPositivos(datos[campo] as number[])) {
      errores[campo] = 'invalido'
    }
  }
  return errores
}

function validarVictimaColectiva(
  datos: EntradaVictimaColectiva,
): Record<string, string> {
  const errores: Record<string, string> = {}
  const nombre = (datos.grupoNombre ?? '').trim()
  if (!datos.grupoperId) {
    if (nombre === '') errores.grupoperId = 'requerido'
  } else if (!enteroPositivo(datos.grupoperId)) {
    errores.grupoperId = 'invalido'
  }
  if ((datos.grupoNombre ?? '').length > 510) errores.grupoNombre = 'largo'
  if (datos.personasaprox !== undefined && datos.personasaprox !== null) {
    if (!Number.isInteger(datos.personasaprox) || datos.personasaprox < 0) {
      errores.personasaprox = 'invalido'
    }
  }
  if (datos.organizacionarmada !== undefined && datos.organizacionarmada !== null) {
    if (!enteroPositivo(datos.organizacionarmada)) errores.organizacionarmada = 'invalido'
  }
  return errores
}

function validarFuenteprensa(
  datos: EntradaCasoFuenteprensa,
): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos || typeof datos !== 'object' || datos.eliminar) return errores
  if (!datos.fecha) errores.fecha = 'requerido'
  else if (!esFechaISO(datos.fecha)) errores.fecha = 'invalida'
  if (!datos.fuenteprensaId || !enteroPositivo(datos.fuenteprensaId)) {
    errores.fuenteprensaId = 'requerido'
  }
  if ((datos.ubicacion ?? '').length > 1024) errores.ubicacion = 'largo'
  if ((datos.clasificacion ?? '').length > 100) errores.clasificacion = 'largo'
  if ((datos.ubicacionfisica ?? '').length > 1024) errores.ubicacionfisica = 'largo'
  return errores
}

function validarFotra(datos: EntradaCasoFotra): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos || typeof datos !== 'object' || datos.eliminar) return errores
  if (!datos.fecha) errores.fecha = 'requerido'
  else if (!esFechaISO(datos.fecha)) errores.fecha = 'invalida'
  const nombre = (datos.nombre ?? '').trim()
  if (nombre === '') errores.nombre = 'requerido'
  else if (nombre.length > 500) errores.nombre = 'largo'
  if ((datos.anotacion ?? '').length > 1024) errores.anotacion = 'largo'
  if ((datos.ubicacionfisica ?? '').length > 1024) errores.ubicacionfisica = 'largo'
  if ((datos.tfuente ?? '').length > 25) errores.tfuente = 'largo'
  if (
    datos.tfuente !== undefined &&
    datos.tfuente !== null &&
    datos.tfuente !== '' &&
    !['Directa', 'Indirecta'].includes(datos.tfuente)
  ) {
    errores.tfuente = 'invalida'
  }
  return errores
}

function validarCombatiente(
  datos: EntradaCasoCombatiente,
): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos || typeof datos !== 'object' || datos.eliminar) return errores
  const nombre = (datos.nombre ?? '').trim()
  if (nombre === '') errores.nombre = 'requerido'
  else if (nombre.length > 500) errores.nombre = 'largo'
  if ((datos.alias ?? '').length > 500) errores.alias = 'largo'
  if (datos.edad !== undefined && datos.edad !== null) {
    if (!Number.isInteger(datos.edad) || datos.edad < 0) errores.edad = 'invalido'
  }
  if (datos.sexo !== undefined && datos.sexo !== null && !SEXOS_FILTRO.has(datos.sexo)) {
    errores.sexo = 'invalido'
  }
  if (!datos.resagresionId || !enteroPositivo(datos.resagresionId)) {
    errores.resagresionId = 'requerido'
  }
  for (const campo of [
    'rangoedadId',
    'sectorsocialId',
    'vinculoestadoId',
    'filiacionId',
    'profesionId',
    'organizacionId',
    'organizacionarmada',
  ] as const) {
    const valor = datos[campo]
    if (valor !== undefined && valor !== null && !enteroPositivo(valor)) errores[campo] = 'invalido'
  }
  if (datos.antecedenteIds !== undefined && !idsPositivos(datos.antecedenteIds)) {
    errores.antecedenteIds = 'invalido'
  }
  return errores
}

function validarUbicacionCaso(
  datos: EntradaCasoUbicacion,
): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos || typeof datos !== 'object' || datos.eliminar) return errores
  if (!datos.paisId || !enteroPositivo(datos.paisId)) errores.paisId = 'requerido'
  const tsitioId = datos.tsitioId === undefined || datos.tsitioId === null ? 1 : datos.tsitioId
  if (!enteroPositivo(tsitioId)) errores.tsitioId = 'invalido'
  for (const campo of ['departamentoId', 'municipioId', 'centropobladoId'] as const) {
    const valor = datos[campo]
    if (valor !== undefined && valor !== null && !enteroPositivo(valor)) errores[campo] = 'invalido'
  }
  if ((datos.lugar ?? '').length > 500) errores.lugar = 'largo'
  if ((datos.sitio ?? '').length > 500) errores.sitio = 'largo'
  for (const campo of ['latitud', 'longitud'] as const) {
    const valor = datos[campo]
    if (valor !== undefined && valor !== null && typeof valor !== 'number') {
      errores[campo] = 'invalido'
    }
  }
  return errores
}

function validarPresponsable(
  datos: EntradaCasoPresponsable,
): Record<string, string> {
  const errores: Record<string, string> = {}
  if (!datos.presponsableId || !enteroPositivo(datos.presponsableId)) {
    errores.presponsableId = 'requerido'
  }
  if (datos.tipo !== undefined && (!Number.isInteger(datos.tipo) || datos.tipo < 0)) {
    errores.tipo = 'invalido'
  }
  if ((datos.bloque ?? '').length > LIMITES.bloque) errores.bloque = 'largo'
  if ((datos.frente ?? '').length > LIMITES.frente) errores.frente = 'largo'
  if ((datos.otro ?? '').length > LIMITES.otro) errores.otro = 'largo'
  if ((datos.subdivision ?? '').length > LIMITES.subdivision) errores.subdivision = 'largo'
  return errores
}

function aCaso(fila: any): Caso {
  return {
    id: fila.id,
    fecha: fechaISO(fila.fecha) ?? '',
    titulo: fila.titulo,
    memo: fila.memo,
    hora: fila.hora,
    duracion: fila.duracion,
    grconfiabilidad: fila.grconfiabilidad,
    gresclarecimiento: fila.gresclarecimiento,
    grimpunidad: fila.grimpunidad,
    grinformacion: fila.grinformacion,
    bienes: fila.bienes,
    intervaloId: fila.intervalo_id,
    ubicacionId: fila.ubicacion_id,
    ubicacionpreprincipalId: fila.ubicacionpreprincipal_id,
    victimas: [],
    victimasColectivas: [],
    presuntosResponsables: [],
    contextos: [],
    regiones: [],
    fronteras: [],
    antecedentes: [],
    fuentesFrecuentes: [],
    otrasFuentes: [],
    combatientes: [],
    ubicaciones: [],
    etiquetas: [],
  }
}

function unirY(condiciones: any[]): any {
  let resultado = condiciones[0]
  for (const condicion of condiciones.slice(1)) {
    resultado = sql`${resultado} AND ${condicion}`
  }
  return resultado
}

function consultaCasos(k: K, filtros: FiltrosCasos) {
  let consulta = k.selectFrom('sivel2_gen_caso')
  if (filtros.fechaIni) consulta = consulta.where('fecha', '>=', filtros.fechaIni)
  if (filtros.fechaFin) consulta = consulta.where('fecha', '<=', filtros.fechaFin)
  if (filtros.titulo) consulta = consulta.where('titulo', 'ilike', `%${filtros.titulo}%`)
  if (filtros.descripcion) {
    consulta = consulta.where('memo', 'ilike', `%${filtros.descripcion}%`)
  }
  if (filtros.codigo && filtros.codigo.length > 0) {
    consulta = consulta.where('id', 'in', filtros.codigo)
  }

  const contacto: any[] = []
  if (filtros.contactoNombres) {
    contacto.push(sql`p.nombres ILIKE ${`%${filtros.contactoNombres}%`}`)
  }
  if (filtros.contactoApellidos) {
    contacto.push(sql`p.apellidos ILIKE ${`%${filtros.contactoApellidos}%`}`)
  }
  if (contacto.length > 0) {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT cj.caso_id
        FROM sivel2_sjr_casosjr AS cj
        JOIN msip_persona AS p ON p.id = cj.contacto_id
       WHERE ${unirY(contacto)}
    )`)
  }

  const victimas: any[] = []
  if (filtros.tdocumentoId) victimas.push(sql`p.tdocumento_id = ${filtros.tdocumentoId}`)
  if (filtros.numerodocumento) {
    victimas.push(sql`p.numerodocumento = ${filtros.numerodocumento}`)
  }
  if (filtros.nombres) victimas.push(sql`p.nombres ILIKE ${`%${filtros.nombres}%`}`)
  if (filtros.apellidos) victimas.push(sql`p.apellidos ILIKE ${`%${filtros.apellidos}%`}`)
  if (filtros.sexo) victimas.push(sql`p.sexo = ${filtros.sexo}`)
  if (filtros.rangoedadId) victimas.push(sql`v.rangoedad_id = ${filtros.rangoedadId}`)
  if (victimas.length > 0) {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT v.caso_id
        FROM sivel2_gen_victima AS v
        JOIN msip_persona AS p ON p.id = v.persona_id
       WHERE ${unirY(victimas)}
    )`)
  }

  const casosjr: any[] = []
  if (filtros.fecharecIni) casosjr.push(sql`cj.fecharec >= ${filtros.fecharecIni}::date`)
  if (filtros.fecharecFin) casosjr.push(sql`cj.fecharec <= ${filtros.fecharecFin}::date`)
  if (filtros.oficinaId) casosjr.push(sql`cj.oficina_id = ${filtros.oficinaId}`)
  if (filtros.asesorId) casosjr.push(sql`cj.asesor = ${filtros.asesorId}`)
  if (filtros.territorialId) {
    casosjr.push(sql`o.territorial_id = ${filtros.territorialId}`)
  }
  if (casosjr.length > 0) {
    const joinOficina = filtros.territorialId
      ? sql`JOIN msip_oficina AS o ON o.id = cj.oficina_id`
      : sql``
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT cj.caso_id
        FROM sivel2_sjr_casosjr AS cj
        ${joinOficina}
       WHERE ${unirY(casosjr)}
    )`)
  }

  if (filtros.departamentoId) {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT m.caso_id
        FROM sivel2_sjr_migracion AS m
        JOIN msip_ubicacionpre AS up ON up.id = m.salidaubicacionpre_id
       WHERE up.departamento_id = ${filtros.departamentoId}
    )`)
  }

  const expulsion: any[] = []
  if (filtros.expulsionPaisId) {
    expulsion.push(sql`e.expulsionpais_id = ${filtros.expulsionPaisId}`)
  }
  if (filtros.expulsionDepartamentoId) {
    expulsion.push(sql`e.expulsiondepartamento_id = ${filtros.expulsionDepartamentoId}`)
  }
  if (filtros.expulsionMunicipioId) {
    expulsion.push(sql`e.expulsionmunicipio_id = ${filtros.expulsionMunicipioId}`)
  }
  if (filtros.llegadaPaisId) expulsion.push(sql`e.llegadapais_id = ${filtros.llegadaPaisId}`)
  if (filtros.llegadaDepartamentoId) {
    expulsion.push(sql`e.llegadadepartamento_id = ${filtros.llegadaDepartamentoId}`)
  }
  if (filtros.llegadaMunicipioId) {
    expulsion.push(sql`e.llegadamunicipio_id = ${filtros.llegadaMunicipioId}`)
  }
  if (expulsion.length > 0) {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT e.caso_id
        FROM (
          SELECT d.caso_id,
                 ue.pais_id AS expulsionpais_id,
                 ue.departamento_id AS expulsiondepartamento_id,
                 ue.municipio_id AS expulsionmunicipio_id,
                 ul.pais_id AS llegadapais_id,
                 ul.departamento_id AS llegadadepartamento_id,
                 ul.municipio_id AS llegadamunicipio_id
            FROM sivel2_sjr_desplazamiento AS d
            JOIN sivel2_gen_caso AS c
              ON d.caso_id = c.id AND d.fechaexpulsion = c.fecha
            LEFT JOIN msip_ubicacionpre AS ue
              ON ue.id = d.expulsionubicacionpre_id
            LEFT JOIN msip_ubicacionpre AS ul
              ON ul.id = d.llegadaubicacionpre_id
          UNION
          SELECT m.caso_id,
                 us.pais_id,
                 us.departamento_id,
                 us.municipio_id,
                 ul.pais_id,
                 ul.departamento_id,
                 ul.municipio_id
            FROM sivel2_sjr_migracion AS m
            JOIN sivel2_gen_caso AS c
              ON m.caso_id = c.id AND m.fechasalida = c.fecha
            LEFT JOIN msip_ubicacionpre AS us
              ON us.id = m.salidaubicacionpre_id
            LEFT JOIN msip_ubicacionpre AS ul
              ON ul.id = m.llegadaubicacionpre_id
        ) AS e
       WHERE ${unirY(expulsion)}
    )`)
  }

  if (filtros.categoriaId) {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT a.caso_id FROM sivel2_gen_acto AS a
       WHERE a.categoria_id = ${filtros.categoriaId}
    )`)
  }

  if (filtros.etiqueta1Id) {
    consulta = filtros.conetiqueta1 === false
      ? consulta.where(sql`sivel2_gen_caso.id NOT IN (
          SELECT ce.caso_id FROM sivel2_gen_caso_etiqueta AS ce
           WHERE ce.etiqueta_id = ${filtros.etiqueta1Id}
        )`)
      : consulta.where(sql`sivel2_gen_caso.id IN (
          SELECT ce.caso_id FROM sivel2_gen_caso_etiqueta AS ce
           WHERE ce.etiqueta_id = ${filtros.etiqueta1Id}
        )`)
  }
  if (filtros.etiqueta2Id) {
    consulta = filtros.conetiqueta2 === false
      ? consulta.where(sql`sivel2_gen_caso.id NOT IN (
          SELECT ce.caso_id FROM sivel2_gen_caso_etiqueta AS ce
           WHERE ce.etiqueta_id = ${filtros.etiqueta2Id}
        )`)
      : consulta.where(sql`sivel2_gen_caso.id IN (
          SELECT ce.caso_id FROM sivel2_gen_caso_etiqueta AS ce
           WHERE ce.etiqueta_id = ${filtros.etiqueta2Id}
        )`)
  }

  const ultima: any[] = []
  if (filtros.ultimaatencionFechaIni) {
    ultima.push(sql`MAX(a.fecha) >= ${filtros.ultimaatencionFechaIni}::date`)
  }
  if (filtros.ultimaatencionFechaFin) {
    ultima.push(sql`MAX(a.fecha) <= ${filtros.ultimaatencionFechaFin}::date`)
  }
  if (ultima.length > 0) {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT v.caso_id
        FROM sivel2_gen_victima AS v
        JOIN cor1440_gen_asistencia AS asi ON asi.persona_id = v.persona_id
        JOIN cor1440_gen_actividad AS a ON a.id = asi.actividad_id
       GROUP BY v.caso_id
      HAVING ${unirY(ultima)}
    )`)
  }

  const atenciones: any[] = []
  if (filtros.atencionesFechaIni) {
    atenciones.push(sql`a.fecha >= ${filtros.atencionesFechaIni}::date`)
  }
  if (filtros.atencionesFechaFin) {
    atenciones.push(sql`a.fecha <= ${filtros.atencionesFechaFin}::date`)
  }
  if (atenciones.length > 0) {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT v.caso_id
        FROM sivel2_gen_victima AS v
        JOIN cor1440_gen_asistencia AS asi ON asi.persona_id = v.persona_id
        JOIN cor1440_gen_actividad AS a ON a.id = asi.actividad_id
       WHERE ${unirY(atenciones)}
    )`)
  }

  if (filtros.presentacion === 'tabla1612') {
    consulta = consulta.where(sql`sivel2_gen_caso.id IN (
      SELECT a.caso_id FROM sivel2_gen_acto AS a
       WHERE a.categoria_id IN (3020, 3021)
    )`)
  }

  return consulta
}

function aplicarOrden(consulta: K, filtros: FiltrosCasos) {
  const orden = filtros.orden
  if (!orden) return consulta.orderBy('fecha', 'desc').orderBy('id', 'desc')
  if (orden === 'fecharec') {
    return consulta
      .orderBy(
        sql`COALESCE((SELECT cj.fecharec FROM sivel2_sjr_casosjr AS cj
                       WHERE cj.caso_id = sivel2_gen_caso.id),
                      sivel2_gen_caso.fecha)`,
        (ob: any) => ob.desc().nullsLast(),
      )
      .orderBy('id', 'asc')
  }
  if (orden === 'fecha') return consulta.orderBy('fecha', 'asc').orderBy('id', 'asc')
  if (orden === 'codigo') return consulta.orderBy('id', 'asc')
  return consulta
    .orderBy(
      sql`(SELECT MAX(a.fecha)
             FROM sivel2_gen_victima AS v
             JOIN cor1440_gen_asistencia AS asi ON asi.persona_id = v.persona_id
             JOIN cor1440_gen_actividad AS a ON a.id = asi.actividad_id
            WHERE v.caso_id = sivel2_gen_caso.id)`,
      (ob: any) => ob.desc().nullsLast(),
    )
    .orderBy('id', 'asc')
}

async function enriquecerCasos(k: K, filas: any[]): Promise<ResumenCaso[]> {
  const ids = filas.map((fila) => Number(fila.id))
  if (ids.length === 0) return []
  const [casosjrCrudo, emblematicasCrudas, ultimasCrudas] = await Promise.all([
    k
      .selectFrom('sivel2_sjr_casosjr')
      .select(['caso_id', 'fecharec', 'contacto_id', 'oficina_id', 'asesor'])
      .where('caso_id', 'in', ids)
      .execute(),
    k
      .selectFrom('emblematica')
      .select(['caso_id', 'expulsionubicacionpre', 'llegadaubicacionpre'])
      .where('caso_id', 'in', ids)
      .execute()
      .catch(() => []),
    k
      .selectFrom('sivel2_sjr_ultimaatencion')
      .select(['caso_id', 'fecha'])
      .where('caso_id', 'in', ids)
      .execute()
      .catch(() => []),
  ])
  const casosjr = casosjrCrudo as any[]
  const emblematicas = emblematicasCrudas as any[]
  const ultimas = ultimasCrudas as any[]
  const contactoIds = [
    ...new Set<number>(
      casosjr.map((fila: any) => Number(fila.contacto_id)).filter((id: number) => id > 0),
    ),
  ]
  const oficinaIds = [
    ...new Set<number>(
      casosjr.map((fila: any) => Number(fila.oficina_id)).filter((id: number) => id > 0),
    ),
  ]
  const asesorIds = [
    ...new Set<number>(
      casosjr.map((fila: any) => Number(fila.asesor)).filter((id: number) => id > 0),
    ),
  ]
  const [personasCrudas, oficinasCrudas, usuariosCrudos] = await Promise.all([
    contactoIds.length > 0
      ? k.selectFrom('msip_persona').select(['id', 'nombres', 'apellidos'])
          .where('id', 'in', contactoIds).execute()
      : [],
    oficinaIds.length > 0
      ? k.selectFrom('msip_oficina').select(['id', 'nombre'])
          .where('id', 'in', oficinaIds).execute()
      : [],
    asesorIds.length > 0
      ? k.selectFrom('usuario').select(['id', 'nusuario'])
          .where('id', 'in', asesorIds).execute()
      : [],
  ])
  const personas = personasCrudas as any[]
  const oficinas = oficinasCrudas as any[]
  const usuarios = usuariosCrudos as any[]
  const casoPorId = new Map<number, any>(
    casosjr.map((fila: any) => [Number(fila.caso_id), fila]),
  )
  const personaPorId = new Map<number, any>(
    personas.map((fila: any) => [Number(fila.id), fila]),
  )
  const oficinaPorId = new Map<number, any>(
    oficinas.map((fila: any) => [Number(fila.id), fila]),
  )
  const usuarioPorId = new Map<number, any>(
    usuarios.map((fila: any) => [Number(fila.id), fila]),
  )
  const emblematicaPorId = new Map<number, any>(
    emblematicas.map((fila: any) => [Number(fila.caso_id), fila]),
  )
  const ultimaPorId = new Map<number, any>(
    ultimas.map((fila: any) => [Number(fila.caso_id), fila]),
  )
  return filas.map((fila: any) => {
    const cj = casoPorId.get(Number(fila.id))
    const contacto = cj ? personaPorId.get(Number(cj.contacto_id)) : undefined
    const oficina = cj ? oficinaPorId.get(Number(cj.oficina_id)) : undefined
    const asesor = cj ? usuarioPorId.get(Number(cj.asesor)) : undefined
    const emblematica = emblematicaPorId.get(Number(fila.id))
    const ultima = ultimaPorId.get(Number(fila.id))
    return {
      id: fila.id,
      fecha: fechaISO(fila.fecha) ?? '',
      titulo: fila.titulo,
      memo: fila.memo,
      fecharec: cj ? fechaISO(cj.fecharec) : null,
      contacto: contacto
        ? `${contacto.nombres ?? ''} ${contacto.apellidos ?? ''}`.trim()
        : null,
      oficina: oficina?.nombre ?? null,
      nusuario: asesor?.nusuario ?? null,
      expulsion: emblematica?.expulsionubicacionpre ?? null,
      llegada: emblematica?.llegadaubicacionpre ?? null,
      ultimaatencionFecha: ultima ? fechaISO(ultima.fecha) : null,
    }
  })
}

async function idsCasosConEtiqueta(k: K, etiquetaIds: number[]): Promise<number[]> {
  if (etiquetaIds.length === 0) return []
  const filas = await k
    .selectFrom('sivel2_gen_caso_etiqueta')
    .select('caso_id')
    .where('etiqueta_id', 'in', etiquetaIds)
    .execute()
  return [...new Set<number>(filas.map((fila: any) => Number(fila.caso_id)))]
}

export async function listarCasos(
  db: Kysely<DB>,
  filtros: FiltrosCasos = {},
): Promise<ResumenCaso[]> {
  const k = db as K
  let permitidos: number[] | null = null
  if (filtros.etiquetaIds !== undefined && filtros.etiquetaIds !== null) {
    permitidos = await idsCasosConEtiqueta(k, filtros.etiquetaIds)
    if (permitidos.length === 0) return []
  }
  let consulta = consultaCasos(k, filtros)
    .select(['id', 'fecha', 'titulo', 'memo'])
  consulta = aplicarOrden(consulta, filtros)
  if (permitidos !== null) consulta = consulta.where('id', 'in', permitidos)
  if (filtros.limite && filtros.limite > 0) consulta = consulta.limit(filtros.limite)
  if (filtros.desplazamiento && filtros.desplazamiento > 0) {
    consulta = consulta.offset(filtros.desplazamiento)
  }
  const filas = await consulta.execute()
  return enriquecerCasos(k, filas)
}

export async function listarCasos1612(
  db: Kysely<DB>,
  filtros: FiltrosCasos = {},
): Promise<ResumenCaso1612[]> {
  const k = db as K
  let permitidos: number[] | null = null
  if (filtros.etiquetaIds !== undefined && filtros.etiquetaIds !== null) {
    permitidos = await idsCasosConEtiqueta(k, filtros.etiquetaIds)
    if (permitidos.length === 0) return []
  }
  let consulta = consultaCasos(k, { ...filtros, presentacion: 'tabla1612' })
    .leftJoin('sivel2_sjr_casosjr as cj', 'cj.caso_id', 'sivel2_gen_caso.id')
    .select([
      'sivel2_gen_caso.id',
      'sivel2_gen_caso.fecha',
      'sivel2_gen_caso.memo',
      'cj.fecharec',
      'cj.memo1612',
    ])
    .select(sql`(
      SELECT string_agg(
        supracategoria.tviolencia_id || ':' || categoria.supracategoria_id || ':' ||
        categoria.id || ' ' || categoria.nombre, ', ')
        FROM sivel2_gen_categoria AS categoria
        JOIN sivel2_gen_supracategoria AS supracategoria
          ON supracategoria.id = categoria.supracategoria_id
        JOIN sivel2_gen_acto AS acto ON categoria.id = acto.categoria_id
       WHERE acto.caso_id = sivel2_gen_caso.id
    )`.as('tipificacion'))
    .select(sql`(
      SELECT string_agg(p.nombres || ' ' || p.apellidos, ', ')
        FROM msip_persona AS p
        JOIN sivel2_gen_victima AS v ON v.persona_id = p.id
       WHERE v.caso_id = sivel2_gen_caso.id
    )`.as('victimas'))
    .select(sql`(
      SELECT string_agg(departamento.nombre || ' / ' || municipio.nombre, ', ')
        FROM msip_ubicacion AS ubicacion
        LEFT JOIN msip_departamento AS departamento
          ON ubicacion.departamento_id = departamento.id
        LEFT JOIN msip_municipio AS municipio
          ON ubicacion.municipio_id = municipio.id
       WHERE ubicacion.caso_id = sivel2_gen_caso.id
    )`.as('ubicaciones'))
    .select(sql`(
      SELECT string_agg(presponsable.nombre, ', ')
        FROM sivel2_gen_presponsable AS presponsable
        JOIN sivel2_gen_caso_presponsable AS caso_presponsable
          ON caso_presponsable.presponsable_id = presponsable.id
       WHERE caso_presponsable.caso_id = sivel2_gen_caso.id
    )`.as('presponsables'))
  consulta = aplicarOrden(consulta, filtros)
  if (permitidos !== null) consulta = consulta.where('id', 'in', permitidos)
  if (filtros.limite && filtros.limite > 0) consulta = consulta.limit(filtros.limite)
  if (filtros.desplazamiento && filtros.desplazamiento > 0) {
    consulta = consulta.offset(filtros.desplazamiento)
  }
  const filas = await consulta.execute()
  return filas.map((fila: any) => ({
    id: Number(fila.id),
    fecha: fechaISO(fila.fecha) ?? '',
    fecharec: fechaISO(fila.fecharec),
    tipificacion: fila.tipificacion ?? null,
    victimas: fila.victimas ?? null,
    ubicaciones: fila.ubicaciones ?? null,
    presponsables: fila.presponsables ?? null,
    descripcion: fila.memo ?? null,
    memo1612: fila.memo1612 ?? null,
  }))
}

/** Total de casos que cumplen los filtros, sin traer las filas. */
export async function contarCasos(
  db: Kysely<DB>,
  filtros: FiltrosCasos = {},
): Promise<number> {
  const k = db as K
  let permitidos: number[] | null = null
  if (filtros.etiquetaIds !== undefined && filtros.etiquetaIds !== null) {
    permitidos = await idsCasosConEtiqueta(k, filtros.etiquetaIds)
    if (permitidos.length === 0) return 0
  }
  let consulta = consultaCasos(k, filtros)
    .select((eb: any) => eb.fn.count('id').as('total'))
  if (permitidos !== null) consulta = consulta.where('id', 'in', permitidos)
  const fila = await consulta.executeTakeFirst()
  return Number(fila?.total ?? 0)
}

export async function casoPorId(
  db: Kysely<DB>,
  id: number,
): Promise<Caso | null> {
  const k = db as K
  const fila = await k
    .selectFrom('sivel2_gen_caso')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirst()
  if (!fila) return null

  const victimas = await k
    .selectFrom('sivel2_gen_victima')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const colectivas = await k
    .selectFrom('sivel2_gen_victimacolectiva')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const presponsables = await k
    .selectFrom('sivel2_gen_caso_presponsable')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const contextos = await k
    .selectFrom('sivel2_gen_caso_contexto')
    .select('contexto_id')
    .where('caso_id', '=', id)
    .execute()
  const regiones = await k
    .selectFrom('sivel2_gen_caso_region')
    .select('region_id')
    .where('caso_id', '=', id)
    .execute()
  const fronteras = await k
    .selectFrom('sivel2_gen_caso_frontera')
    .select('frontera_id')
    .where('caso_id', '=', id)
    .execute()
  const antecedentes = await k
    .selectFrom('sivel2_gen_antecedente_caso')
    .select('antecedente_id')
    .where('caso_id', '=', id)
    .execute()
  const fuentesFrecuentes = await k
    .selectFrom('sivel2_gen_caso_fuenteprensa')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const otrasFuentes = await k
    .selectFrom('sivel2_gen_caso_fotra')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const combatientes = await k
    .selectFrom('sivel2_gen_combatiente')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const idsCombatiente = combatientes.map((fila: any) => Number(fila.id))
  const antecedentesCombatiente = idsCombatiente.length > 0
    ? await k
        .selectFrom('sivel2_gen_antecedente_combatiente')
        .select(['combatiente_id', 'antecedente_id'])
        .where('combatiente_id', 'in', idsCombatiente)
        .execute()
    : []
  const antecedentesPorCombatiente = new Map<number, number[]>()
  for (const fila of antecedentesCombatiente as any[]) {
    const clave = Number(fila.combatiente_id)
    const lista = antecedentesPorCombatiente.get(clave) ?? []
    lista.push(Number(fila.antecedente_id))
    antecedentesPorCombatiente.set(clave, lista)
  }
  const ubicaciones = await k
    .selectFrom('msip_ubicacion')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const idsVictima = victimas.map((victima: any) => victima.id)
  const etiquetasFilas = await k
    .selectFrom('sivel2_gen_caso_etiqueta')
    .selectAll()
    .where('caso_id', '=', id)
    .orderBy('id')
    .execute()
  const idsEtiqueta = [
    ...new Set(
      etiquetasFilas
        .map((filaEtiqueta: any) => Number(filaEtiqueta.etiqueta_id))
        .filter((etiquetaId: number) => Number.isInteger(etiquetaId) && etiquetaId > 0),
    ),
  ]
  const etiquetasCatalogo = idsEtiqueta.length > 0
    ? await k
        .selectFrom('msip_etiqueta')
        .select(['id', 'nombre'])
        .where('id', 'in', idsEtiqueta)
        .execute()
    : []
  const nombreEtiqueta = new Map(
    etiquetasCatalogo.map((filaEtiqueta: any) => [
      Number(filaEtiqueta.id),
      filaEtiqueta.nombre ?? null,
    ]),
  )
  const contextosVictima = idsVictima.length > 0
    ? await k
        .selectFrom('sivel2_gen_contextovictima_victima')
        .select(['victima_id', 'contextovictima_id'])
        .where('victima_id', 'in', idsVictima)
        .execute()
    : []
  const contextosPorVictima = new Map<number, number[]>()
  for (const filaContexto of contextosVictima) {
    const lista = contextosPorVictima.get(Number(filaContexto.victima_id)) ?? []
    lista.push(Number(filaContexto.contextovictima_id))
    contextosPorVictima.set(Number(filaContexto.victima_id), lista)
  }
  const victimasJoin = async (
    tabla: string,
    columna: string,
  ): Promise<Map<number, number[]>> => {
    const mapa = new Map<number, number[]>()
    if (idsVictima.length === 0) return mapa
    const filas = await k
      .selectFrom(tabla)
      .select(['victima_id', columna])
      .where('victima_id', 'in', idsVictima)
      .execute()
    for (const fila of filas as any[]) {
      const clave = Number(fila.victima_id)
      const lista = mapa.get(clave) ?? []
      lista.push(Number(fila[columna]))
      mapa.set(clave, lista)
    }
    return mapa
  }
  const antecedentesVictima = await victimasJoin(
    'sivel2_gen_antecedente_victima',
    'antecedente_id',
  )
  const profesionsecVictima = await victimasJoin(
    'sivel2_gen_profesion_victima',
    'profesion_id',
  )
  const sectorsocialsecVictima = await victimasJoin(
    'sivel2_gen_sectorsocialsec_victima',
    'sectorsocial_id',
  )
  const otraorgaVictima = await victimasJoin(
    'sivel2_gen_otraorga_victima',
    'organizacion_id',
  )
  const idsGrupo = colectivas
    .map((colectiva: any) => Number(colectiva.grupoper_id))
    .filter((grupoId: number) => Number.isInteger(grupoId) && grupoId > 0)
  const grupos = idsGrupo.length > 0
    ? await k
        .selectFrom('msip_grupoper')
        .select(['id', 'nombre'])
        .where('id', 'in', idsGrupo)
        .execute()
    : []
  const nombreGrupo = new Map(
    grupos.map((grupo: any) => [Number(grupo.id), grupo.nombre ?? null]),
  )

  return {
    ...aCaso(fila),
    contextos: contextos.map((filaContexto: any) => Number(filaContexto.contexto_id)),
    regiones: regiones.map((filaRegion: any) => Number(filaRegion.region_id)),
    fronteras: fronteras.map((filaFrontera: any) => Number(filaFrontera.frontera_id)),
    antecedentes: antecedentes.map((filaAnt: any) => Number(filaAnt.antecedente_id)),
    fuentesFrecuentes: fuentesFrecuentes.map((filaFuente: any) => ({
      id: filaFuente.id,
      fecha: fechaISO(filaFuente.fecha) ?? '',
      fuenteprensaId: filaFuente.fuenteprensa_id,
      ubicacion: filaFuente.ubicacion,
      clasificacion: filaFuente.clasificacion,
      ubicacionfisica: filaFuente.ubicacionfisica,
      anexoCasoId: filaFuente.anexo_caso_id,
    })),
    otrasFuentes: otrasFuentes.map((filaFuente: any) => ({
      id: filaFuente.id,
      fecha: fechaISO(filaFuente.fecha) ?? '',
      nombre: filaFuente.nombre,
      anotacion: filaFuente.anotacion,
      tfuente: filaFuente.tfuente,
      ubicacionfisica: filaFuente.ubicacionfisica,
      anexoCasoId: filaFuente.anexo_caso_id,
    })),
    combatientes: combatientes.map((filaComb: any) => ({
      id: filaComb.id,
      nombre: filaComb.nombre,
      alias: filaComb.alias,
      edad: filaComb.edad,
      sexo: filaComb.sexo,
      rangoedadId: filaComb.rangoedad_id,
      sectorsocialId: filaComb.sectorsocial_id,
      vinculoestadoId: filaComb.vinculoestado_id,
      filiacionId: filaComb.filiacion_id,
      profesionId: filaComb.profesion_id,
      organizacionId: filaComb.organizacion_id,
      organizacionarmada: filaComb.organizacionarmada,
      resagresionId: filaComb.resagresion_id,
      antecedenteIds: antecedentesPorCombatiente.get(Number(filaComb.id)) ?? [],
    })),
    ubicaciones: ubicaciones.map((filaUbicacion: any) => ({
      id: filaUbicacion.id,
      paisId: filaUbicacion.pais_id,
      departamentoId: filaUbicacion.departamento_id,
      municipioId: filaUbicacion.municipio_id,
      centropobladoId: filaUbicacion.centropoblado_id,
      lugar: filaUbicacion.lugar,
      sitio: filaUbicacion.sitio,
      tsitioId: filaUbicacion.tsitio_id,
      latitud: filaUbicacion.latitud,
      longitud: filaUbicacion.longitud,
      principal: fila.ubicacion_id !== null && Number(fila.ubicacion_id) === Number(filaUbicacion.id),
    })),
    etiquetas: etiquetasFilas.map((filaEtiqueta: any) => ({
      id: filaEtiqueta.id,
      etiquetaId: filaEtiqueta.etiqueta_id,
      etiquetaNombre: nombreEtiqueta.get(Number(filaEtiqueta.etiqueta_id)) ?? null,
      usuarioId: filaEtiqueta.usuario_id,
      fecha: fechaISO(filaEtiqueta.fecha) ?? '',
      observaciones: filaEtiqueta.observaciones ?? null,
    })),
    victimas: victimas.map((victima: any) => ({
      id: victima.id,
      personaId: victima.persona_id,
      hijos: victima.hijos,
      profesionId: victima.profesion_id,
      rangoedadId: victima.rangoedad_id,
      filiacionId: victima.filiacion_id,
      sectorsocialId: victima.sectorsocial_id,
      organizacionId: victima.organizacion_id,
      vinculoestadoId: victima.vinculoestado_id,
      organizacionarmada: victima.organizacionarmada,
      iglesiaId: victima.iglesia_id,
      orientacionsexual: victima.orientacionsexual,
      anotaciones: victima.anotaciones,
      contextosVictima: contextosPorVictima.get(Number(victima.id)) ?? [],
      antecedenteIds: antecedentesVictima.get(Number(victima.id)) ?? [],
      profesionsecIds: profesionsecVictima.get(Number(victima.id)) ?? [],
      sectorsocialsecIds: sectorsocialsecVictima.get(Number(victima.id)) ?? [],
      otraorgaIds: otraorgaVictima.get(Number(victima.id)) ?? [],
    })),
    victimasColectivas: colectivas.map((colectiva: any) => ({
      id: colectiva.id,
      grupoperId: colectiva.grupoper_id,
      grupoNombre: nombreGrupo.get(Number(colectiva.grupoper_id)) ?? null,
      personasaprox: colectiva.personasaprox,
      organizacionarmada: colectiva.organizacionarmada,
    })),
    presuntosResponsables: presponsables.map((presponsable: any) => ({
      id: presponsable.id,
      presponsableId: presponsable.presponsable_id,
      tipo: presponsable.tipo,
      bloque: presponsable.bloque,
      frente: presponsable.frente,
      otro: presponsable.otro,
      subdivision: presponsable.subdivision,
    })),
  }
}

interface MapasCaso {
  victimas: Map<number, any>
  contextosVictima: Map<number, Set<number>>
  colectivas: Map<number, any>
  presponsables: Map<number, any>
  etiquetas: Map<number, any>
  fuentesFrecuentes: Map<number, any>
  otrasFuentes: Map<number, any>
  combatientes: Map<number, any>
  ubicaciones: Map<number, any>
}

async function mapasCaso(db: Kysely<DB>, id: number): Promise<MapasCaso> {
  const k = db as K
  const victimas = await k
    .selectFrom('sivel2_gen_victima')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  const idsVictimas = victimas.map((fila: any) => fila.id)
  const contextosFilas = idsVictimas.length > 0
    ? await k
        .selectFrom('sivel2_gen_contextovictima_victima')
        .select(['victima_id', 'contextovictima_id'])
        .where('victima_id', 'in', idsVictimas)
        .execute()
    : []
  const contextosVictima = new Map<number, Set<number>>()
  for (const fila of contextosFilas) {
    const victimaId = Number(fila.victima_id)
    const conjunto = contextosVictima.get(victimaId) ?? new Set<number>()
    conjunto.add(Number(fila.contextovictima_id))
    contextosVictima.set(victimaId, conjunto)
  }
  const colectivas = await k
    .selectFrom('sivel2_gen_victimacolectiva')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  const presponsables = await k
    .selectFrom('sivel2_gen_caso_presponsable')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  const etiquetas = await k
    .selectFrom('sivel2_gen_caso_etiqueta')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  const fuentesFrecuentes = await k
    .selectFrom('sivel2_gen_caso_fuenteprensa')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  const otrasFuentes = await k
    .selectFrom('sivel2_gen_caso_fotra')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  const combatientes = await k
    .selectFrom('sivel2_gen_combatiente')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  const ubicaciones = await k
    .selectFrom('msip_ubicacion')
    .selectAll()
    .where('caso_id', '=', id)
    .execute()
  return {
    victimas: new Map(victimas.map((fila: any) => [fila.id, fila])),
    contextosVictima,
    colectivas: new Map(colectivas.map((fila: any) => [fila.id, fila])),
    presponsables: new Map(presponsables.map((fila: any) => [fila.id, fila])),
    etiquetas: new Map(etiquetas.map((fila: any) => [fila.id, fila])),
    fuentesFrecuentes: new Map(fuentesFrecuentes.map((fila: any) => [fila.id, fila])),
    otrasFuentes: new Map(otrasFuentes.map((fila: any) => [fila.id, fila])),
    combatientes: new Map(combatientes.map((fila: any) => [fila.id, fila])),
    ubicaciones: new Map(ubicaciones.map((fila: any) => [fila.id, fila])),
  }
}

function limpiar(valores: Record<string, unknown>): Record<string, unknown> {
  for (const clave of Object.keys(valores)) {
    if (valores[clave] === undefined) delete valores[clave]
  }
  return valores
}

function valoresCaso(datos: EntradaCaso, actual?: any): Record<string, unknown> {
  const valor = (campo: keyof EntradaCaso, columna: string) =>
    datos[campo] === undefined ? actual?.[columna] : datos[campo]
  return limpiar({
    fecha: datos.fecha,
    titulo: valor('titulo', 'titulo'),
    hora: valor('hora', 'hora'),
    duracion: valor('duracion', 'duracion'),
    memo: (datos.memo ?? '').trim(),
    grconfiabilidad: valor('grconfiabilidad', 'grconfiabilidad'),
    gresclarecimiento: valor('gresclarecimiento', 'gresclarecimiento'),
    grimpunidad: valor('grimpunidad', 'grimpunidad'),
    grinformacion: valor('grinformacion', 'grinformacion'),
    bienes: valor('bienes', 'bienes'),
    intervalo_id: valor('intervaloId', 'intervalo_id'),
    ubicacion_id: valor('ubicacionId', 'ubicacion_id'),
    ubicacionpreprincipal_id: valor('ubicacionpreprincipalId', 'ubicacionpreprincipal_id'),
    updated_at: new Date(),
    ...(actual ? {} : { created_at: new Date() }),
  })
}

const CAMPOS_VICTIMA: Array<[keyof EntradaVictima, string]> = [
  ['personaId', 'persona_id'],
  ['hijos', 'hijos'],
  ['profesionId', 'profesion_id'],
  ['rangoedadId', 'rangoedad_id'],
  ['filiacionId', 'filiacion_id'],
  ['sectorsocialId', 'sectorsocial_id'],
  ['organizacionId', 'organizacion_id'],
  ['vinculoestadoId', 'vinculoestado_id'],
  ['organizacionarmada', 'organizacionarmada'],
  ['iglesiaId', 'iglesia_id'],
  ['orientacionsexual', 'orientacionsexual'],
  ['anotaciones', 'anotaciones'],
]

function valoresVictima(datos: EntradaVictima, actual?: any): Record<string, unknown> {
  const valores: Record<string, unknown> = { updated_at: new Date() }
  for (const [campo, columna] of CAMPOS_VICTIMA) {
    if (datos[campo] !== undefined) valores[columna] = datos[campo]
    else if (actual) valores[columna] = actual[columna]
  }
  if (!actual) valores.created_at = new Date()
  return limpiar(valores)
}

function valoresColectiva(
  datos: EntradaVictimaColectiva,
  actual?: any,
  grupoperId?: number,
): Record<string, unknown> {
  const valores: Record<string, unknown> = {
    grupoper_id: grupoperId ?? datos.grupoperId ?? actual?.grupoper_id,
    personasaprox: datos.personasaprox === undefined ? actual?.personasaprox : datos.personasaprox,
    organizacionarmada: datos.organizacionarmada === undefined
      ? actual?.organizacionarmada
      : datos.organizacionarmada,
    updated_at: new Date(),
  }
  if (!actual) valores.created_at = new Date()
  return limpiar(valores)
}

function valoresPresponsable(
  datos: EntradaCasoPresponsable,
  actual?: any,
): Record<string, unknown> {
  const valor = (campo: keyof EntradaCasoPresponsable, columna: string) =>
    datos[campo] === undefined ? actual?.[columna] : datos[campo]
  const valores: Record<string, unknown> = {
    presponsable_id: datos.presponsableId,
    tipo: valor('tipo', 'tipo'),
    bloque: valor('bloque', 'bloque'),
    frente: valor('frente', 'frente'),
    otro: valor('otro', 'otro'),
    subdivision: valor('subdivision', 'subdivision'),
    updated_at: new Date(),
  }
  if (!actual) valores.created_at = new Date()
  return limpiar(valores)
}

async function eliminarVictima(t: any, casoId: number, victima: any): Promise<void> {
  for (const tabla of [
    'sivel2_gen_antecedente_victima',
    'sivel2_gen_contextovictima_victima',
    'sivel2_gen_profesion_victima',
    'sivel2_gen_sectorsocialsec_victima',
    'sivel2_gen_otraorga_victima',
  ]) {
    await t
      .deleteFrom(tabla)
      .where('victima_id', '=', victima.id)
      .execute()
  }
  await t
    .deleteFrom('sivel2_gen_acto')
    .where('caso_id', '=', casoId)
    .where('persona_id', '=', victima.persona_id)
    .execute()
  await t.deleteFrom('sivel2_gen_victima').where('id', '=', victima.id).execute()
}

async function eliminarColectiva(t: any, colectiva: any): Promise<void> {
  for (const tabla of [
    'sivel2_gen_antecedente_victimacolectiva',
    'sivel2_gen_etnia_victimacolectiva',
    'sivel2_gen_filiacion_victimacolectiva',
    'sivel2_gen_organizacion_victimacolectiva',
    'sivel2_gen_profesion_victimacolectiva',
    'sivel2_gen_rangoedad_victimacolectiva',
    'sivel2_gen_sectorsocial_victimacolectiva',
    'sivel2_gen_victimacolectiva_vinculoestado',
  ]) {
    await t
      .deleteFrom(tabla)
      .where('victimacolectiva_id', '=', colectiva.id)
      .execute()
  }
  await t
    .deleteFrom('sivel2_gen_victimacolectiva')
    .where('id', '=', colectiva.id)
    .execute()
}

async function eliminarPresponsable(t: any, presponsable: any): Promise<void> {
  await t
    .deleteFrom('sivel2_gen_caso_categoria_presponsable')
    .where('caso_presponsable_id', '=', presponsable.id)
    .execute()
  await t
    .deleteFrom('sivel2_gen_caso_presponsable')
    .where('id', '=', presponsable.id)
    .execute()
}

function valoresEtiqueta(
  datos: EntradaCasoEtiqueta,
  actual: any,
  casoId: number,
): Record<string, unknown> {
  const fechaCruda = datos.fecha === undefined ? actual?.fecha : datos.fecha
  const fecha = fechaISO(fechaCruda ?? undefined) ?? hoyISO()
  const valores: Record<string, unknown> = {
    caso_id: casoId,
    etiqueta_id: datos.etiquetaId ?? actual?.etiqueta_id,
    usuario_id: datos.usuarioId ?? actual?.usuario_id,
    fecha,
    observaciones:
      datos.observaciones === undefined
        ? actual?.observaciones ?? null
        : datos.observaciones,
    updated_at: new Date(),
  }
  if (!actual) valores.created_at = new Date()
  return limpiar(valores)
}

class ErrorValidacionTransaccion extends Error {
  constructor(readonly errores: ErroresCaso) {
    super('validacion_transaccion')
  }
}

async function guardarCaso(
  db: Kysely<DB>,
  id: number | null,
  datos: EntradaCaso,
  opciones: OpcionesGuardarCaso = {},
): Promise<ResultadoCaso> {
  const k = db as K
  let actual: any = null
  if (id !== null) {
    actual = await k
      .selectFrom('sivel2_gen_caso')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()
    if (!actual) return { ok: false, noEncontrado: true }
  }
  const existentes = id === null
    ? {
        victimas: new Map<number, any>(),
        contextosVictima: new Map<number, Set<number>>(),
        colectivas: new Map<number, any>(),
        presponsables: new Map<number, any>(),
        etiquetas: new Map<number, any>(),
        fuentesFrecuentes: new Map<number, any>(),
        otrasFuentes: new Map<number, any>(),
        combatientes: new Map<number, any>(),
        ubicaciones: new Map<number, any>(),
      }
    : await mapasCaso(db, id)

  const errores: ErroresCaso = {}
  const erroresCaso = validarCaso(datos)
  if (!vacio(erroresCaso)) errores.caso = erroresCaso

  const victimas = datos.victimas ?? []
  const erroresVictimas: Array<{ indice: number; errores: Record<string, string> }> = []
  const personas = new Set<number>()
  const idsVictima = new Set(
    victimas.map((victima) => victima.id).filter((valor): valor is number => valor !== undefined),
  )
  const personasOcupadas = new Set(
    [...existentes.victimas.entries()]
      .filter(([victimaId]) => !idsVictima.has(victimaId))
      .map(([, victima]) => victima.persona_id),
  )
  for (const [indice, victima] of victimas.entries()) {
    if (victima.eliminar) {
      if (!victima.id) {
        erroresVictimas.push({ indice, errores: { id: 'requerido' } })
      } else if (!existentes.victimas.has(victima.id)) {
        erroresVictimas.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresVictima = validarVictima(victima)
    if (victima.id && !existentes.victimas.has(victima.id)) erroresVictima.id = 'no_encontrado'
    if (personas.has(victima.personaId) || personasOcupadas.has(victima.personaId)) {
      erroresVictima.personaId = 'duplicado'
    } else {
      personas.add(victima.personaId)
    }
    if (!vacio(erroresVictima)) erroresVictimas.push({ indice, errores: erroresVictima })
  }
  if (erroresVictimas.length > 0) errores.victimas = erroresVictimas

  const colectivas = datos.victimasColectivas ?? []
  const erroresColectivas: Array<{ indice: number; errores: Record<string, string> }> = []
  const grupos = new Set<number>()
  for (const [indice, colectiva] of colectivas.entries()) {
    if (colectiva.eliminar) {
      if (!colectiva.id) {
        erroresColectivas.push({ indice, errores: { id: 'requerido' } })
      } else if (!existentes.colectivas.has(colectiva.id)) {
        erroresColectivas.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresColectiva = validarVictimaColectiva(colectiva)
    if (colectiva.id && !existentes.colectivas.has(colectiva.id)) {
      erroresColectiva.id = 'no_encontrado'
    }
    if (colectiva.grupoperId) {
      if (grupos.has(colectiva.grupoperId)) erroresColectiva.grupoperId = 'duplicado'
      else grupos.add(colectiva.grupoperId)
    }
    if (!vacio(erroresColectiva)) erroresColectivas.push({ indice, errores: erroresColectiva })
  }
  if (erroresColectivas.length > 0) errores.victimasColectivas = erroresColectivas

  const presuntos = datos.presuntosResponsables ?? []
  const erroresPresuntos: Array<{ indice: number; errores: Record<string, string> }> = []
  const responsables = new Set<number>()
  for (const [indice, presunto] of presuntos.entries()) {
    if (presunto.eliminar) {
      if (!presunto.id) {
        erroresPresuntos.push({ indice, errores: { id: 'requerido' } })
      } else if (!existentes.presponsables.has(presunto.id)) {
        erroresPresuntos.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresPresunto = validarPresponsable(presunto)
    if (presunto.id && !existentes.presponsables.has(presunto.id)) {
      erroresPresunto.id = 'no_encontrado'
    }
    if (responsables.has(presponsableIdKey(presunto))) {
      erroresPresunto.presponsableId = 'duplicado'
    } else {
      responsables.add(presponsableIdKey(presunto))
    }
    if (!vacio(erroresPresunto)) erroresPresuntos.push({ indice, errores: erroresPresunto })
  }
  if (erroresPresuntos.length > 0) errores.presuntosResponsables = erroresPresuntos

  const etiquetas = datos.etiquetas ?? []
  const erroresEtiquetas: Array<{ indice: number; errores: Record<string, string> }> = []
  const etiquetaIds = new Set<number>()
  for (const [indice, etiqueta] of etiquetas.entries()) {
    if (etiqueta.eliminar) {
      if (!etiqueta.id) {
        erroresEtiquetas.push({ indice, errores: { id: 'requerido' } })
      } else if (!existentes.etiquetas.has(etiqueta.id)) {
        erroresEtiquetas.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresEtiqueta = validarEtiqueta(etiqueta)
    if (etiqueta.id && !existentes.etiquetas.has(etiqueta.id)) {
      erroresEtiqueta.id = 'no_encontrado'
    }
    if (!etiqueta.id && !enteroPositivo(etiqueta.usuarioId)) {
      erroresEtiqueta.usuarioId = 'requerido'
    }
    if (etiquetaIds.has(etiqueta.etiquetaId)) {
      erroresEtiqueta.etiquetaId = 'duplicado'
    } else {
      etiquetaIds.add(etiqueta.etiquetaId)
    }
    if (!vacio(erroresEtiqueta)) {
      erroresEtiquetas.push({ indice, errores: erroresEtiqueta })
    }
  }
  if (erroresEtiquetas.length > 0) errores.etiquetas = erroresEtiquetas

  const fuentesFrecuentes = datos.fuentesFrecuentes ?? []
  const erroresFuentes: Array<{ indice: number; errores: Record<string, string> }> = []
  const clavesFuentes = new Set<string>()
  for (const [indice, fuente] of fuentesFrecuentes.entries()) {
    if (fuente.eliminar) {
      if (!fuente.id) erroresFuentes.push({ indice, errores: { id: 'requerido' } })
      else if (!existentes.fuentesFrecuentes.has(fuente.id)) {
        erroresFuentes.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresFuente = validarFuenteprensa(fuente)
    if (fuente.id && !existentes.fuentesFrecuentes.has(fuente.id)) {
      erroresFuente.id = 'no_encontrado'
    }
    const clave = `${fuente.fecha ?? ''}:${fuente.fuenteprensaId ?? ''}`
    if (clavesFuentes.has(clave)) erroresFuente.fuenteprensaId = 'duplicado'
    else clavesFuentes.add(clave)
    if (!vacio(erroresFuente)) erroresFuentes.push({ indice, errores: erroresFuente })
  }
  if (erroresFuentes.length > 0) errores.fuentesFrecuentes = erroresFuentes

  const otrasFuentes = datos.otrasFuentes ?? []
  const erroresOtras: Array<{ indice: number; errores: Record<string, string> }> = []
  const clavesOtras = new Set<string>()
  for (const [indice, fuente] of otrasFuentes.entries()) {
    if (fuente.eliminar) {
      if (!fuente.id) erroresOtras.push({ indice, errores: { id: 'requerido' } })
      else if (!existentes.otrasFuentes.has(fuente.id)) {
        erroresOtras.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresFuente = validarFotra(fuente)
    if (fuente.id && !existentes.otrasFuentes.has(fuente.id)) {
      erroresFuente.id = 'no_encontrado'
    }
    const clave = `${fuente.fecha ?? ''}:${(fuente.nombre ?? '').trim()}`
    if (clavesOtras.has(clave)) erroresFuente.nombre = 'duplicado'
    else clavesOtras.add(clave)
    if (!vacio(erroresFuente)) erroresOtras.push({ indice, errores: erroresFuente })
  }
  if (erroresOtras.length > 0) errores.otrasFuentes = erroresOtras

  const combatientes = datos.combatientes ?? []
  const erroresCombatientes: Array<{ indice: number; errores: Record<string, string> }> = []
  for (const [indice, combatiente] of combatientes.entries()) {
    if (combatiente.eliminar) {
      if (!combatiente.id) erroresCombatientes.push({ indice, errores: { id: 'requerido' } })
      else if (!existentes.combatientes.has(combatiente.id)) {
        erroresCombatientes.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresCombatiente = validarCombatiente(combatiente)
    if (combatiente.id && !existentes.combatientes.has(combatiente.id)) {
      erroresCombatiente.id = 'no_encontrado'
    }
    if (!vacio(erroresCombatiente)) {
      erroresCombatientes.push({ indice, errores: erroresCombatiente })
    }
  }
  if (erroresCombatientes.length > 0) errores.combatientes = erroresCombatientes

  const ubicaciones = datos.ubicaciones ?? []
  const erroresUbicaciones: Array<{ indice: number; errores: Record<string, string> }> = []
  for (const [indice, ubicacion] of ubicaciones.entries()) {
    if (ubicacion.eliminar) {
      if (!ubicacion.id) erroresUbicaciones.push({ indice, errores: { id: 'requerido' } })
      else if (!existentes.ubicaciones.has(ubicacion.id)) {
        erroresUbicaciones.push({ indice, errores: { id: 'no_encontrado' } })
      }
      continue
    }
    const erroresUbicacion = validarUbicacionCaso(ubicacion)
    if (ubicacion.id && !existentes.ubicaciones.has(ubicacion.id)) {
      erroresUbicacion.id = 'no_encontrado'
    }
    if (!vacio(erroresUbicacion)) {
      erroresUbicaciones.push({ indice, errores: erroresUbicacion })
    }
  }
  if (erroresUbicaciones.length > 0) errores.ubicaciones = erroresUbicaciones

  if (
    (errores.caso && !vacio(errores.caso)) ||
    errores.victimas?.length ||
    errores.victimasColectivas?.length ||
    errores.presuntosResponsables?.length ||
    errores.fuentesFrecuentes?.length ||
    errores.otrasFuentes?.length ||
    errores.combatientes?.length ||
    errores.ubicaciones?.length ||
    errores.etiquetas?.length
  ) {
    return { ok: false, errores }
  }

  try {
    return await db.transaction().execute(async (trx) => {
    const t = trx as K
    if (
      opciones.guardarPersonas &&
      victimas.some((victima) => !victima.eliminar && victima.persona !== undefined)
    ) {
      const personas = await opciones.guardarPersonas(
        trx as unknown as Kysely<DB>,
        datos,
        { usuarioId: opciones.usuarioId },
      )
      if (!personas.ok) {
        throw new ErrorValidacionTransaccion({ personas: personas.errores })
      }
    }
    let casoId = id
    if (casoId === null) {
      const creado = await t
        .insertInto('sivel2_gen_caso')
        .values(valoresCaso(datos))
        .returning('id')
        .executeTakeFirstOrThrow()
      casoId = creado.id
      if (opciones.usuarioId && Number.isInteger(opciones.usuarioId)) {
        await t
          .insertInto('sivel2_gen_caso_usuario')
          .values({
            caso_id: casoId,
            usuario_id: opciones.usuarioId,
            fechainicio: hoyISO(),
            created_at: hoyISO(),
            updated_at: hoyISO(),
          } as any)
          .execute()
      }
    } else {
      await t
        .updateTable('sivel2_gen_caso')
        .set(valoresCaso(datos, actual))
        .where('id', '=', casoId)
        .execute()
    }

    const guardarListaCaso = async (
      valores: number[] | undefined,
      tabla: string,
      columna: string,
    ) => {
      if (valores === undefined) return
      await t.deleteFrom(tabla).where('caso_id', '=', casoId).execute()
      const unicos = [...new Set(valores)]
      if (unicos.length === 0) return
      await t
        .insertInto(tabla)
        .values(unicos.map((valorId) => ({ caso_id: casoId, [columna]: valorId })))
        .execute()
    }
    await guardarListaCaso(datos.contextos, 'sivel2_gen_caso_contexto', 'contexto_id')
    await guardarListaCaso(datos.regiones, 'sivel2_gen_caso_region', 'region_id')
    await guardarListaCaso(datos.fronteras, 'sivel2_gen_caso_frontera', 'frontera_id')
    await guardarListaCaso(datos.antecedentes, 'sivel2_gen_antecedente_caso', 'antecedente_id')

    const victimasEliminar = victimas.filter((victima) => victima.eliminar && victima.id)
    const victimasExistentes = victimas.filter((victima) => !victima.eliminar && victima.id)
    const victimasNuevas = victimas.filter((victima) => !victima.eliminar && !victima.id)
    for (const victima of victimasEliminar) {
      const actualVictima = existentes.victimas.get(victima.id as number)
      await eliminarVictima(t, casoId as number, {
        id: victima.id,
        persona_id: actualVictima?.persona_id ?? victima.personaId,
      })
    }
    for (const victima of victimasExistentes) {
      const fila = existentes.victimas.get(victima.id as number)
      await t
        .updateTable('sivel2_gen_victima')
        .set(valoresVictima(victima, fila))
        .where('id', '=', victima.id)
        .execute()
    }
    let idsNuevasPorPersona = new Map<number, number>()
    if (victimasNuevas.length > 0) {
      const creadas = await t
        .insertInto('sivel2_gen_victima')
        .values(victimasNuevas.map((victima) => ({
          ...valoresVictima(victima),
          caso_id: casoId,
        })))
        .returning(['id', 'persona_id'])
        .execute()
      idsNuevasPorPersona = new Map(
        creadas.map((fila: any) => [Number(fila.persona_id), Number(fila.id)]),
      )
    }
    const idsCambiarContextos: number[] = []
    const contextosInsertar: Array<{ victima_id: number; contextovictima_id: number }> = []
    for (const victima of victimas.filter((entrada) => !entrada.eliminar)) {
      const victimaId = victima.id ?? idsNuevasPorPersona.get(victima.personaId)
      if (!victimaId || victima.contextosVictima === undefined) continue
      const unicos = [...new Set(victima.contextosVictima)]
      if (victima.id) {
        const previos = existentes.contextosVictima.get(victima.id) ?? new Set<number>()
        const iguales = previos.size === unicos.length &&
          unicos.every((contextoId) => previos.has(contextoId))
        if (iguales) continue
        idsCambiarContextos.push(victima.id)
      }
      for (const contextoId of unicos) {
        contextosInsertar.push({ victima_id: victimaId, contextovictima_id: contextoId })
      }
    }
    if (idsCambiarContextos.length > 0) {
      await t
        .deleteFrom('sivel2_gen_contextovictima_victima')
        .where('victima_id', 'in', idsCambiarContextos)
        .execute()
    }
    if (contextosInsertar.length > 0) {
      await t
        .insertInto('sivel2_gen_contextovictima_victima')
        .values(contextosInsertar)
        .execute()
    }
    const guardarJoinVictima = async (
      campo: 'antecedenteIds' | 'profesionsecIds' | 'sectorsocialsecIds' | 'otraorgaIds',
      tabla: string,
      columna: string,
    ) => {
      for (const victima of victimas.filter((entrada) => !entrada.eliminar)) {
        if (victima[campo] === undefined) continue
        const victimaId = victima.id ?? idsNuevasPorPersona.get(victima.personaId)
        if (!victimaId) continue
        await t.deleteFrom(tabla).where('victima_id', '=', victimaId).execute()
        const unicos = [...new Set(victima[campo] as number[])]
        if (unicos.length === 0) continue
        await t
          .insertInto(tabla)
          .values(unicos.map((valorId) => ({ victima_id: victimaId, [columna]: valorId })))
          .execute()
      }
    }
    await guardarJoinVictima(
      'antecedenteIds',
      'sivel2_gen_antecedente_victima',
      'antecedente_id',
    )
    await guardarJoinVictima(
      'profesionsecIds',
      'sivel2_gen_profesion_victima',
      'profesion_id',
    )
    await guardarJoinVictima(
      'sectorsocialsecIds',
      'sivel2_gen_sectorsocialsec_victima',
      'sectorsocial_id',
    )
    await guardarJoinVictima('otraorgaIds', 'sivel2_gen_otraorga_victima', 'organizacion_id')

    const colectivasNuevas: Array<Record<string, unknown>> = []
    for (const colectiva of colectivas) {
      if (colectiva.eliminar && colectiva.id) {
        await eliminarColectiva(t, { id: colectiva.id })
        continue
      }
      let grupoperId = colectiva.grupoperId
      if (!grupoperId) {
        const nombre = (colectiva.grupoNombre ?? '').trim()
        const grupo = await t
          .insertInto('msip_grupoper')
          .values({
            nombre,
            anotaciones: null,
            created_at: new Date(),
            updated_at: new Date(),
          })
          .returning('id')
          .executeTakeFirstOrThrow()
        grupoperId = Number(grupo.id)
      }
      if (colectiva.id) {
        const fila = existentes.colectivas.get(colectiva.id)
        await t
          .updateTable('sivel2_gen_victimacolectiva')
          .set(valoresColectiva(colectiva, fila, grupoperId))
          .where('id', '=', colectiva.id)
          .execute()
      } else {
        colectivasNuevas.push({
          ...valoresColectiva(colectiva, undefined, grupoperId),
          caso_id: casoId,
        })
      }
    }
    if (colectivasNuevas.length > 0) {
      await t
        .insertInto('sivel2_gen_victimacolectiva')
        .values(colectivasNuevas)
        .execute()
    }

    const presuntosNuevos: Array<Record<string, unknown>> = []
    for (const presunto of presuntos) {
      if (presunto.eliminar && presunto.id) {
        await eliminarPresponsable(t, { id: presunto.id })
        continue
      }
      if (presunto.id) {
        const fila = existentes.presponsables.get(presunto.id)
        await t
          .updateTable('sivel2_gen_caso_presponsable')
          .set(valoresPresponsable(presunto, fila))
          .where('id', '=', presunto.id)
          .execute()
      } else {
        presuntosNuevos.push({
          ...valoresPresponsable(presunto),
          caso_id: casoId,
        })
      }
    }
    if (presuntosNuevos.length > 0) {
      await t
        .insertInto('sivel2_gen_caso_presponsable')
        .values(presuntosNuevos)
        .execute()
    }

    if (datos.etiquetas !== undefined) {
      const etiquetasNuevas: Array<Record<string, unknown>> = []
      for (const etiqueta of etiquetas) {
        if (etiqueta.eliminar && etiqueta.id) {
          await t
            .deleteFrom('sivel2_gen_caso_etiqueta')
            .where('id', '=', etiqueta.id)
            .execute()
          continue
        }
        if (etiqueta.id) {
          const fila = existentes.etiquetas.get(etiqueta.id)
          await t
            .updateTable('sivel2_gen_caso_etiqueta')
            .set(valoresEtiqueta(etiqueta, fila, casoId as number))
            .where('id', '=', etiqueta.id)
            .execute()
        } else {
          etiquetasNuevas.push(
            valoresEtiqueta(etiqueta, undefined, casoId as number),
          )
        }
      }
      if (etiquetasNuevas.length > 0) {
        await t
          .insertInto('sivel2_gen_caso_etiqueta')
          .values(etiquetasNuevas)
          .execute()
      }
    }

    const ahora = new Date()
    for (const fuente of fuentesFrecuentes) {
      if (fuente.eliminar && fuente.id) {
        await t.deleteFrom('sivel2_gen_caso_fuenteprensa').where('id', '=', fuente.id).execute()
        continue
      }
      const valores = {
        caso_id: casoId,
        fecha: fuente.fecha,
        fuenteprensa_id: fuente.fuenteprensaId,
        ubicacion: fuente.ubicacion ?? null,
        clasificacion: fuente.clasificacion ?? null,
        ubicacionfisica: fuente.ubicacionfisica ?? null,
        anexo_caso_id: fuente.anexoCasoId ?? null,
        updated_at: ahora,
      }
      if (fuente.id) {
        await t
          .updateTable('sivel2_gen_caso_fuenteprensa')
          .set(valores)
          .where('id', '=', fuente.id)
          .execute()
      } else {
        await t
          .insertInto('sivel2_gen_caso_fuenteprensa')
          .values({ ...valores, created_at: ahora })
          .execute()
      }
    }

    for (const fuente of otrasFuentes) {
      if (fuente.eliminar && fuente.id) {
        await t.deleteFrom('sivel2_gen_caso_fotra').where('id', '=', fuente.id).execute()
        continue
      }
      const valores = {
        caso_id: casoId,
        fecha: fuente.fecha,
        nombre: (fuente.nombre ?? '').trim(),
        anotacion: fuente.anotacion ?? null,
        tfuente: fuente.tfuente ?? null,
        ubicacionfisica: fuente.ubicacionfisica ?? null,
        anexo_caso_id: fuente.anexoCasoId ?? null,
        updated_at: ahora,
      }
      if (fuente.id) {
        await t
          .updateTable('sivel2_gen_caso_fotra')
          .set(valores)
          .where('id', '=', fuente.id)
          .execute()
      } else {
        await t
          .insertInto('sivel2_gen_caso_fotra')
          .values({ ...valores, created_at: ahora })
          .execute()
      }
    }

    for (const combatiente of combatientes) {
      if (combatiente.eliminar && combatiente.id) {
        await t
          .deleteFrom('sivel2_gen_antecedente_combatiente')
          .where('combatiente_id', '=', combatiente.id)
          .execute()
        await t.deleteFrom('sivel2_gen_combatiente').where('id', '=', combatiente.id).execute()
        continue
      }
      const valores = {
        caso_id: casoId,
        nombre: (combatiente.nombre ?? '').trim(),
        alias: combatiente.alias ?? null,
        edad: combatiente.edad ?? null,
        sexo: combatiente.sexo ?? 'S',
        rangoedad_id: combatiente.rangoedadId ?? null,
        sectorsocial_id: combatiente.sectorsocialId ?? null,
        vinculoestado_id: combatiente.vinculoestadoId ?? null,
        filiacion_id: combatiente.filiacionId ?? null,
        profesion_id: combatiente.profesionId ?? null,
        organizacion_id: combatiente.organizacionId ?? null,
        organizacionarmada: combatiente.organizacionarmada ?? null,
        resagresion_id: combatiente.resagresionId,
        updated_at: ahora,
      }
      let combatienteId = combatiente.id ?? null
      if (combatienteId) {
        await t
          .updateTable('sivel2_gen_combatiente')
          .set(valores)
          .where('id', '=', combatienteId)
          .execute()
      } else {
        const creado = await t
          .insertInto('sivel2_gen_combatiente')
          .values({ ...valores, created_at: ahora })
          .returning('id')
          .executeTakeFirstOrThrow()
        combatienteId = Number(creado.id)
      }
      await t
        .deleteFrom('sivel2_gen_antecedente_combatiente')
        .where('combatiente_id', '=', combatienteId)
        .execute()
      if (combatiente.antecedenteIds && combatiente.antecedenteIds.length > 0) {
        const unicos = [...new Set(combatiente.antecedenteIds)]
        await t
          .insertInto('sivel2_gen_antecedente_combatiente')
          .values(unicos.map((antecedenteId) => ({
            antecedente_id: antecedenteId,
            combatiente_id: combatienteId,
          })))
          .execute()
      }
    }

    let ubicacionPrincipalId: number | null = null
    for (const ubicacion of ubicaciones) {
      if (ubicacion.eliminar && ubicacion.id) {
        await t.deleteFrom('msip_ubicacion').where('id', '=', ubicacion.id).execute()
        continue
      }
      const valores = {
        caso_id: casoId,
        pais_id: ubicacion.paisId ?? null,
        departamento_id: ubicacion.departamentoId ?? null,
        municipio_id: ubicacion.municipioId ?? null,
        centropoblado_id: ubicacion.centropobladoId ?? null,
        lugar: ubicacion.lugar ?? null,
        sitio: ubicacion.sitio ?? null,
        tsitio_id: ubicacion.tsitioId ?? 1,
        latitud: ubicacion.latitud ?? null,
        longitud: ubicacion.longitud ?? null,
        updated_at: ahora,
      }
      let ubicacionId = ubicacion.id ?? null
      if (ubicacionId) {
        await t
          .updateTable('msip_ubicacion')
          .set(valores)
          .where('id', '=', ubicacionId)
          .execute()
      } else {
        const creada = await t
          .insertInto('msip_ubicacion')
          .values({ ...valores, created_at: ahora })
          .returning('id')
          .executeTakeFirstOrThrow()
        ubicacionId = Number(creada.id)
      }
      if (ubicacion.principal === true) ubicacionPrincipalId = ubicacionId
    }
    if (ubicacionPrincipalId !== null) {
      await t
        .updateTable('sivel2_gen_caso')
        .set({ ubicacion_id: ubicacionPrincipalId } as any)
        .where('id', '=', casoId)
        .execute()
    }

    return { ok: true as const, id: casoId as number }
    })
  } catch (error) {
    if (error instanceof ErrorValidacionTransaccion) {
      return { ok: false as const, errores: error.errores }
    }
    throw error
  }
}

function presponsableIdKey(presunto: EntradaCasoPresponsable): number {
  return presunto.presponsableId
}

export function crearCaso(
  db: Kysely<DB>,
  datos: EntradaCaso,
  opciones: OpcionesGuardarCaso = {},
): Promise<ResultadoCaso> {
  return guardarCaso(db, null, datos, opciones)
}

export function actualizarCaso(
  db: Kysely<DB>,
  id: number,
  datos: EntradaCaso,
  opciones: OpcionesGuardarCaso = {},
): Promise<ResultadoCaso> {
  return guardarCaso(db, id, datos, opciones)
}

const TABLAS_HIJAS_CASO = [
  'sivel2_gen_acto',
  'sivel2_gen_actocolectivo',
  'sivel2_gen_combatiente',
  'sivel2_gen_victima',
  'sivel2_gen_victimacolectiva',
  'sivel2_gen_caso_presponsable',
  'sivel2_gen_caso_contexto',
  'sivel2_gen_caso_etiqueta',
  'sivel2_gen_caso_fotra',
  'sivel2_gen_caso_frontera',
  'sivel2_gen_caso_fuenteprensa',
  'sivel2_gen_caso_region',
  'sivel2_gen_caso_respuestafor',
  'sivel2_gen_caso_solicitud',
  'sivel2_gen_caso_ubicacionpre',
  'sivel2_gen_caso_usuario',
  'sivel2_gen_anexo_caso',
  'sivel2_gen_antecedente_caso',
]

/**
 * Nombres de `tablas` que existen en el esquema `public`.
 *
 * Un volcado restaurado de `si_jrscol` conserva el esquema legado y no incluye
 * tablas que el motor agrego despues: hoy solo `sivel2_gen_caso_ubicacionpre`,
 * la unica hija del caso que falta en el volcado. `migrate` no puede
 * aplicarse sobre ese esquema (las tablas ya existen), asi que el borrado
 * consulta el catalogo *antes* de la transaccion: dentro de ella un error por
 * tabla ausente abortaria el borrado completo.
 */
async function tablasPresentes(db: any, tablas: string[]): Promise<Set<string>> {
  const filas: Array<{ tablename: string }> = await db
    .selectFrom('pg_tables')
    .select('tablename')
    .where('schemaname', '=', 'public')
    .where('tablename', 'in', tablas)
    .execute()
  return new Set(filas.map((fila) => fila.tablename))
}

export async function eliminarCaso(
  db: Kysely<DB>,
  id: number,
  antesDeEliminar?: (db: Kysely<DB>, id: number) => Promise<void>,
): Promise<{ ok: true; id: number } | { ok: false; noEncontrado: true }> {
  const k = db as K
  const existe = await k
    .selectFrom('sivel2_gen_caso')
    .select('id')
    .where('id', '=', id)
    .executeTakeFirst()
  if (!existe) return { ok: false, noEncontrado: true }
  const hijas = await tablasPresentes(k, TABLAS_HIJAS_CASO)
  return db.transaction().execute(async (trx) => {
    const t = trx as K
    if (antesDeEliminar) await antesDeEliminar(trx as unknown as Kysely<DB>, id)
    const victimas = await t
      .selectFrom('sivel2_gen_victima')
      .select('id')
      .where('caso_id', '=', id)
      .execute()
    const idsVictimas = victimas.map((victima: any) => Number(victima.id))
    if (idsVictimas.length > 0) {
      for (const tabla of [
        'sivel2_gen_antecedente_victima',
        'sivel2_gen_contextovictima_victima',
        'sivel2_gen_profesion_victima',
        'sivel2_gen_sectorsocialsec_victima',
        'sivel2_gen_otraorga_victima',
      ]) {
        await t.deleteFrom(tabla).where('victima_id', 'in', idsVictimas).execute()
      }
    }
    const combatientesCaso = await t
      .selectFrom('sivel2_gen_combatiente')
      .select('id')
      .where('caso_id', '=', id)
      .execute()
    const idsCombatientes = combatientesCaso.map((fila: any) => Number(fila.id))
    if (idsCombatientes.length > 0) {
      await t
        .deleteFrom('sivel2_gen_antecedente_combatiente')
        .where('combatiente_id', 'in', idsCombatientes)
        .execute()
    }
    const colectivas = await t
      .selectFrom('sivel2_gen_victimacolectiva')
      .select('id')
      .where('caso_id', '=', id)
      .execute()
    const idsColectivas = colectivas.map((colectiva: any) => Number(colectiva.id))
    if (idsColectivas.length > 0) {
      for (const tabla of [
        'sivel2_gen_antecedente_victimacolectiva',
        'sivel2_gen_etnia_victimacolectiva',
        'sivel2_gen_filiacion_victimacolectiva',
        'sivel2_gen_organizacion_victimacolectiva',
        'sivel2_gen_profesion_victimacolectiva',
        'sivel2_gen_rangoedad_victimacolectiva',
        'sivel2_gen_sectorsocial_victimacolectiva',
        'sivel2_gen_victimacolectiva_vinculoestado',
      ]) {
        await t
          .deleteFrom(tabla)
          .where('victimacolectiva_id', 'in', idsColectivas)
          .execute()
      }
    }
    const presuntos = await t
      .selectFrom('sivel2_gen_caso_presponsable')
      .select('id')
      .where('caso_id', '=', id)
      .execute()
    const idsPresuntos = presuntos.map((presunto: any) => Number(presunto.id))
    if (idsPresuntos.length > 0) {
      await t
        .deleteFrom('sivel2_gen_caso_categoria_presponsable')
        .where('caso_presponsable_id', 'in', idsPresuntos)
        .execute()
    }
    for (const tabla of TABLAS_HIJAS_CASO) {
      if (!hijas.has(tabla)) continue
      await t.deleteFrom(tabla).where('caso_id', '=', id).execute()
    }
    const ubicacionesCaso = await t
      .selectFrom('msip_ubicacion')
      .select('id')
      .where('caso_id', '=', id)
      .execute()
    const idsUbicaciones = ubicacionesCaso.map((fila: any) => Number(fila.id))
    if (idsUbicaciones.length > 0) {
      await t
        .updateTable('sivel2_gen_caso')
        .set({ ubicacion_id: null } as any)
        .where('id', '=', id)
        .execute()
      for (const columna of ['salida_id', 'llegada_id', 'salidam_id', 'llegadam_id']) {
        await t
          .updateTable('sivel2_sjr_casosjr')
          .set({ [columna]: null } as any)
          .where(columna, 'in', idsUbicaciones)
          .execute()
      }
      await t.deleteFrom('msip_ubicacion').where('id', 'in', idsUbicaciones).execute()
    }
    await t.deleteFrom('sivel2_gen_caso').where('id', '=', id).execute()
    return { ok: true as const, id }
  })
}
