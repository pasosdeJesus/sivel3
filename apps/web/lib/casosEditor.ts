/**
 * Lógica compartida del editor de casos de `sivel3` (R-#93).
 *
 * El motor `generated-sivel3_engine` aporta validación y persistencia de
 * `sivel2_gen`; aquí están las piezas propias del host: catálogos, precarga de
 * una prealerta, autorización por billetera, enlace `pre_alert.caso_id`, actos
 * (que el motor todavía no modela en `EntradaCaso`) y auditoría.
 */
import type { Kysely } from 'kysely'

import {
  crearCaso,
  actualizarCaso,
  casoPorId,
  type Caso,
  type EntradaCaso,
} from 'generated-sivel3_engine'

import { isOperatorWallet } from '@/lib/operator'
import { isDocumenterWallet } from '@/lib/documenter'

export interface ActoEntrada {
  id?: number
  categoriaId: number
  presponsableId: number
  personaId: number
}

export interface CatalogosCaso {
  departamentos: Array<{ id: number; nombre: string; paisId: number }>
  municipios: Array<{ id: number; nombre: string; departamentoId: number | null }>
  presponsables: Array<{ id: number; nombre: string }>
  categorias: Array<{ id: number; nombre: string }>
  contextos: Array<{ id: number; nombre: string }>
  fuentes: Array<{ id: number; nombre: string }>
  etiquetas: Array<{ id: number; nombre: string }>
  personas: Array<{ id: number; nombre: string; documento?: string }>
  usuarioId: number | null
}

export interface PrealertaEditor {
  id: number
  status: string
  origin: string
  caso_id: number | null
  buyer_wallet: string | null
  publisher_wallet: string
  conversion_deadline: Date | string | null
  citizen_notes: string | null
  price_rule: string | null
  price_credits: number | null
  json_data: Record<string, unknown>
  source_urls: unknown
  source_summary: string | null
}

export interface PrefillCaso {
  caso: EntradaCaso
  actos: ActoEntrada[]
  ubicacionSugerida: { departamento: string; municipio: string }
}

export type ModoEditor = 'comprador' | 'documenter' | 'operador'

export type AccesoPrealerta =
  | {
      ok: true
      modo: ModoEditor
      prealerta: PrealertaEditor
      yaCreado: boolean
    }
  | {
      ok: false
      status: number
      code: string
      error: string
      prealerta?: PrealertaEditor
    }

function texto(valor: unknown): string {
  if (typeof valor === 'string') return valor.trim()
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor)
  return ''
}

function textoOpcional(valor: unknown): string | undefined {
  const t = texto(valor)
  return t === '' ? undefined : t
}

function numeroPositivo(valor: unknown): number | undefined {
  const numero = typeof valor === 'number' ? valor : Number(valor)
  return Number.isInteger(numero) && numero > 0 ? numero : undefined
}

function fechaHoyISO(): string {
  return new Date().toISOString().slice(0, 10)
}

function fechaISOValida(valor: unknown): string | null {
  const t = texto(valor)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  if (!m) return null
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const fecha = new Date(Date.UTC(anio, mes - 1, dia))
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null
  }
  // El motor no admite fechas futuras; si la prealerta viene con una, se
  // precarga la fecha de hoy para que el editor sea guardable sin ocultar el
  // dato original (que sigue en `json_data`).
  return t.slice(0, 10) > fechaHoyISO() ? fechaHoyISO() : t.slice(0, 10)
}

export function normalizarNombre(valor: unknown): string {
  return texto(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase()
}

function parseJson(valor: unknown): Record<string, unknown> {
  if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
    return valor as Record<string, unknown>
  }
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      // ignorar JSON inválido heredado
    }
  }
  return {}
}

function parseLista(valor: unknown): unknown[] {
  if (Array.isArray(valor)) return valor
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor)
      return Array.isArray(parsed) ? parsed : [valor]
    } catch {
      return valor.trim() ? [valor] : []
    }
  }
  return []
}

export function comoPrealertaEditor(fila: any): PrealertaEditor {
  return {
    id: Number(fila.id),
    status: String(fila.status ?? ''),
    origin: String(fila.origin ?? 'agent'),
    caso_id: fila.caso_id == null ? null : Number(fila.caso_id),
    buyer_wallet: fila.buyer_wallet ? String(fila.buyer_wallet).toLowerCase() : null,
    publisher_wallet: String(fila.publisher_wallet ?? '').toLowerCase(),
    conversion_deadline: fila.conversion_deadline ?? null,
    citizen_notes: fila.citizen_notes ?? null,
    price_rule: fila.price_rule ?? null,
    price_credits: fila.price_credits == null ? null : Number(fila.price_credits),
    json_data: parseJson(fila.json_data),
    source_urls: fila.source_urls,
    source_summary: fila.source_summary ?? null,
  }
}

/** Primer usuario activo del host: se usa para la auditoría y etiquetas. */
export async function usuarioIdDeHost(db: Kysely<any>): Promise<number | null> {
  const fila = await db.selectFrom('usuario').select(['id']).orderBy('id').limit(1).executeTakeFirst()
  return fila?.id == null ? null : Number(fila.id)
}

/** Carga los catálogos que el editor y la precarga necesitan, en una sola pasada. */
export async function cargarCatalogosCaso(db: Kysely<any>): Promise<CatalogosCaso> {
  const [
    departamentos,
    municipios,
    presponsables,
    categorias,
    contextos,
    fuentes,
    etiquetas,
    personas,
    usuarios,
  ] = await Promise.all([
    db
      .selectFrom('msip_departamento')
      .select(['id', 'nombre', 'pais_id'])
      .where('fechadeshabilitacion', 'is', null)
      .orderBy('nombre')
      .execute(),
    db
      .selectFrom('msip_municipio')
      .select(['id', 'nombre', 'departamento_id'])
      .where('fechadeshabilitacion', 'is', null)
      .orderBy('nombre')
      .execute(),
    db
      .selectFrom('sivel2_gen_presponsable')
      .select(['id', 'nombre'])
      .where('fechadeshabilitacion', 'is', null)
      .orderBy('nombre')
      .execute(),
    db
      .selectFrom('sivel2_gen_categoria as c')
      .leftJoin('sivel2_gen_supracategoria as s', 's.id', 'c.supracategoria_id')
      .leftJoin('sivel2_gen_tviolencia as t', 't.id', 's.tviolencia_id')
      .select(['c.id as id', 'c.nombre as nombre', 't.nomcorto as nomcorto'])
      .where('c.fechadeshabilitacion', 'is', null)
      .orderBy('c.id')
      .execute(),
    db
      .selectFrom('sivel2_gen_contexto')
      .select(['id', 'nombre'])
      .where('fechadeshabilitacion', 'is', null)
      .orderBy('nombre')
      .execute(),
    db
      .selectFrom('msip_fuenteprensa')
      .select(['id', 'nombre'])
      .where('fechadeshabilitacion', 'is', null)
      .orderBy('nombre')
      .execute(),
    db
      .selectFrom('msip_etiqueta')
      .select(['id', 'nombre'])
      .where('fechadeshabilitacion', 'is', null)
      .orderBy('nombre')
      .execute(),
    db
      .selectFrom('msip_persona')
      .select(['id', 'nombres', 'apellidos', 'numerodocumento'])
      .orderBy('apellidos')
      .orderBy('nombres')
      .limit(300)
      .execute(),
    db.selectFrom('usuario').select(['id']).orderBy('id').limit(1).execute(),
  ])

  return {
    departamentos: departamentos.map((fila: any) => ({
      id: Number(fila.id),
      nombre: texto(fila.nombre),
      paisId: Number(fila.pais_id),
    })),
    municipios: municipios.map((fila: any) => ({
      id: Number(fila.id),
      nombre: texto(fila.nombre),
      departamentoId: fila.departamento_id == null ? null : Number(fila.departamento_id),
    })),
    presponsables: presponsables.map((fila: any) => ({
      id: Number(fila.id),
      nombre: texto(fila.nombre),
    })),
    categorias: categorias.map((fila: any) => ({
      id: Number(fila.id),
      nombre: [texto(fila.nomcorto), texto(fila.nombre)].filter(Boolean).join(' — '),
    })),
    contextos: contextos.map((fila: any) => ({
      id: Number(fila.id),
      nombre: texto(fila.nombre),
    })),
    fuentes: fuentes.map((fila: any) => ({
      id: Number(fila.id),
      nombre: texto(fila.nombre),
    })),
    etiquetas: etiquetas.map((fila: any) => ({
      id: Number(fila.id),
      nombre: texto(fila.nombre),
    })),
    personas: personas.map((fila: any) => ({
      id: Number(fila.id),
      nombre: [texto(fila.nombres), texto(fila.apellidos)].filter(Boolean).join(' '),
      documento: textoOpcional(fila.numerodocumento),
    })),
    usuarioId: usuarios.length > 0 ? Number(usuarios[0].id) : null,
  }
}

function buscarPorNombre<T extends { nombre: string }>(
  catalogo: T[],
  buscado: string,
): T | undefined {
  const objetivo = normalizarNombre(buscado)
  if (!objetivo) return undefined
  return (
    catalogo.find((item) => normalizarNombre(item.nombre) === objetivo) ??
    catalogo.find((item) => normalizarNombre(item.nombre).includes(objetivo)) ??
    catalogo.find((item) => objetivo.includes(normalizarNombre(item.nombre)))
  )
}

function resolverUbicacion(
  datos: Record<string, unknown>,
  catalogos: CatalogosCaso,
): { ubicaciones: EntradaCaso['ubicaciones']; sugerida: PrefillCaso['ubicacionSugerida'] } {
  const deptNombre =
    textoOpcional(datos.departamento) ??
    textoOpcional(datos.departamento_nombre) ??
    textoOpcional(datos.dpto) ??
    ''
  const munNombre =
    textoOpcional(datos.municipio) ??
    textoOpcional(datos.municipio_nombre) ??
    textoOpcional(datos.mun) ??
    ''
  const lugar = textoOpcional(datos.lugar) ?? textoOpcional(datos.vereda) ?? undefined
  let dept = buscarPorNombre(catalogos.departamentos, deptNombre)
  let mun = dept
    ? catalogos.municipios.find(
        (m) =>
          m.departamentoId === dept!.id &&
          (normalizarNombre(m.nombre) === normalizarNombre(munNombre) ||
            normalizarNombre(m.nombre).includes(normalizarNombre(munNombre))),
      )
    : undefined
  if (!dept && munNombre) {
    mun = buscarPorNombre(catalogos.municipios, munNombre)
    if (mun?.departamentoId) {
      dept = catalogos.departamentos.find((d) => d.id === mun!.departamentoId)
    }
  }
  const sugerida = { departamento: deptNombre, municipio: munNombre }
  if (!dept) return { ubicaciones: [], sugerida }
  const paisId = dept.paisId > 0 ? dept.paisId : 170
  return {
    ubicaciones: [
      {
        paisId,
        departamentoId: dept.id,
        municipioId: mun?.id ?? null,
        lugar: lugar ?? null,
        sitio: null,
        tsitioId: 1,
        latitud: typeof datos.latitud === 'number' ? datos.latitud : null,
        longitud: typeof datos.longitud === 'number' ? datos.longitud : null,
        principal: true,
      },
    ],
    sugerida,
  }
}

function extraerPresuntos(datos: Record<string, unknown>): string[] {
  const bruto =
    datos.presuntos_responsables ??
    datos.presponsables ??
    datos.presuntos ??
    datos.presunto_responsable
  const lista = parseLista(bruto)
  const nombres: string[] = []
  for (const item of lista) {
    if (typeof item === 'string') {
      for (const parte of item.split(/[,;]/)) {
        const nombre = parte.trim()
        if (nombre) nombres.push(nombre)
      }
      continue
    }
    if (item && typeof item === 'object') {
      const objeto = item as Record<string, unknown>
      const nombre = texto(
        objeto.nombre ?? objeto.name ?? objeto.presponsable ?? objeto.descripcion,
      )
      if (nombre) nombres.push(nombre)
    }
  }
  return [...new Set(nombres)]
}

function extraerFuentes(
  prealerta: PrealertaEditor,
  fecha: string,
): NonNullable<EntradaCaso['otrasFuentes']> {
  const urls = parseLista(prealerta.source_urls)
    .map((item) => {
      if (typeof item === 'string') return item.trim()
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>
        return texto(obj.url ?? obj.href ?? obj.nombre)
      }
      return ''
    })
    .filter(Boolean)
  const resumen = textoOpcional(prealerta.source_summary)
  return urls.slice(0, 30).map((url) => ({
    fecha,
    nombre: url.slice(0, 500),
    anotacion: resumen ? resumen.slice(0, 1024) : null,
    tfuente: 'Indirecta' as const,
  }))
}

function memoDesdePrealerta(
  datos: Record<string, unknown>,
  citizenNotes: string | null,
): string {
  const partes: string[] = []
  const vistos = new Set<string>()
  const agregar = (valor: unknown) => {
    const t = texto(valor)
    if (!t || vistos.has(t)) return
    vistos.add(t)
    partes.push(t)
  }
  agregar(datos.hechos)
  agregar(datos.descripcion)
  agregar(datos.memo)
  const relatos = parseLista(datos.relatos)
  if (partes.length === 0) {
    for (const relato of relatos) {
      if (typeof relato === 'string') agregar(relato)
      else if (relato && typeof relato === 'object') {
        const obj = relato as Record<string, unknown>
        agregar(obj.relato ?? obj.hechos ?? obj.descripcion ?? obj.texto)
      }
    }
  }
  const notas = texto(citizenNotes)
  if (notas) agregar(`Notas ciudadanas: ${notas}`)
  return partes.join('\n\n')
}

/** Arma el formulario precargado de una prealerta sin alterar sus datos originales. */
export function prefillDesdePrealerta(
  prealerta: PrealertaEditor,
  catalogos: CatalogosCaso,
): PrefillCaso {
  const datos = prealerta.json_data
  const fecha = fechaISOValida(datos.fecha ?? datos.fecha_hecho) ?? fechaHoyISO()
  const titulo = textoOpcional(datos.titulo)?.slice(0, 50) ?? undefined
  const { ubicaciones, sugerida } = resolverUbicacion(datos, catalogos)

  const presuntos = extraerPresuntos(datos)
    .map((nombre) => buscarPorNombre(catalogos.presponsables, nombre))
    .filter((item): item is { id: number; nombre: string } => Boolean(item))
    .map((item) => ({ presponsableId: item.id, tipo: 0 }))

  const victimas: NonNullable<EntradaCaso['victimas']> = []
  const victimasBrutas = parseLista(datos.victimas)
  for (const item of victimasBrutas) {
    if (!item || typeof item !== 'object') continue
    const personaId = numeroPositivo((item as Record<string, unknown>).personaId)
    if (personaId) victimas.push({ personaId })
  }

  const etiquetas: NonNullable<EntradaCaso['etiquetas']> = []
  for (const item of parseLista(datos.etiquetas)) {
    const id =
      typeof item === 'number' || typeof item === 'string'
        ? /^\d+$/.test(String(item))
          ? Number(item)
          : buscarPorNombre(catalogos.etiquetas, String(item))?.id
        : undefined
    if (id) etiquetas.push({ etiquetaId: id })
  }

  const contextos = parseLista(datos.contextos)
    .map((item) => {
      if (typeof item === 'number' || /^\d+$/.test(String(item))) return Number(item)
      return buscarPorNombre(catalogos.contextos, String(item))?.id
    })
    .filter((id): id is number => Boolean(id))

  return {
    caso: {
      fecha,
      titulo,
      hora: textoOpcional(datos.hora),
      memo: memoDesdePrealerta(datos, prealerta.citizen_notes),
      ubicaciones,
      victimas,
      victimasColectivas: [],
      presuntosResponsables: presuntos,
      contextos,
      regiones: [],
      fronteras: [],
      antecedentes: [],
      fuentesFrecuentes: [],
      otrasFuentes: extraerFuentes(prealerta, fecha),
      combatientes: [],
      etiquetas,
    },
    actos: [],
    ubicacionSugerida: sugerida,
  }
}

/** Autoriza abrir el editor de una prealerta para ciudadano comprador o documentador. */
export function evaluarAccesoPrealerta(
  prealerta: PrealertaEditor,
  wallet: string,
  ahora = new Date(),
): AccesoPrealerta {
  const w = wallet.toLowerCase()
  if (prealerta.caso_id) {
    const esComprador = prealerta.buyer_wallet === w
    const esDocumenter =
      isDocumenterWallet(w) && prealerta.publisher_wallet === w
    if (esComprador || esDocumenter || isOperatorWallet(w)) {
      return { ok: true, modo: esComprador ? 'comprador' : esDocumenter ? 'documenter' : 'operador', prealerta, yaCreado: true }
    }
    return { ok: false, status: 403, code: 'no_autorizado', error: 'Esta prealerta ya está vinculada a otro caso' }
  }

  const esComprador = prealerta.buyer_wallet === w
  if (esComprador) {
    if (prealerta.status !== 'reserved') {
      return {
        ok: false,
        status: 409,
        code: 'estado_invalido',
        error: `La prealerta no está reservada para convertirla (estado: ${prealerta.status})`,
      }
    }
    if (prealerta.conversion_deadline) {
      const limite = new Date(prealerta.conversion_deadline as any)
      if (!Number.isNaN(limite.getTime()) && limite.getTime() < ahora.getTime()) {
        return {
          ok: false,
          status: 410,
          code: 'plazo_vencido',
          error: 'El plazo para convertir esta prealerta venció',
        }
      }
    }
    return { ok: true, modo: 'comprador', prealerta, yaCreado: false }
  }

  const esDocumenter =
    isDocumenterWallet(w) && prealerta.publisher_wallet === w
  if (esDocumenter) {
    if (!['converted', 'paid'].includes(prealerta.status)) {
      return {
        ok: false,
        status: 409,
        code: 'estado_invalido',
        error: `La prealerta no está lista para crear el pre-caso (estado: ${prealerta.status})`,
      }
    }
    return { ok: true, modo: 'documenter', prealerta, yaCreado: false }
  }

  if (isOperatorWallet(w)) {
    return { ok: true, modo: 'operador', prealerta, yaCreado: false }
  }

  return {
    ok: false,
    status: 403,
    code: 'no_autorizado',
    error: 'Esta billetera no puede editar el caso de esta prealerta',
  }
}

/** Autoriza abrir/editar un caso existente desde la sesión del editor. */
export function puedeEditarCaso(
  prealerta: PrealertaEditor | null,
  wallet: string,
): boolean {
  if (isOperatorWallet(wallet)) return true
  if (!prealerta) return false
  const w = wallet.toLowerCase()
  if (prealerta.buyer_wallet === w) return true
  return isDocumenterWallet(w) && prealerta.publisher_wallet === w
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor)
}

function copiarArregloObjetos(valor: unknown): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(valor)) return undefined
  return valor.filter(esObjeto)
}

/** Copia sólo los campos conocidos de `EntradaCaso` (evita inyectar columnas ajenas). */
export function normalizarEntradaCaso(valor: unknown): EntradaCaso | null {
  if (!esObjeto(valor)) return null
  const v = valor
  const caso: EntradaCaso = {
    fecha: typeof v.fecha === 'string' ? v.fecha : '',
    memo: typeof v.memo === 'string' ? v.memo : '',
  }
  const textos: Array<keyof EntradaCaso> = [
    'titulo',
    'hora',
    'duracion',
    'grconfiabilidad',
    'gresclarecimiento',
    'grimpunidad',
    'grinformacion',
    'bienes',
  ]
  for (const campo of textos) {
    if (v[campo] === null) (caso as any)[campo] = null
    else if (typeof v[campo] === 'string') (caso as any)[campo] = v[campo]
  }
  for (const campo of ['intervaloId', 'ubicacionId', 'ubicacionpreprincipalId'] as const) {
    if (v[campo] === null) (caso as any)[campo] = null
    else if (Number.isInteger(v[campo])) (caso as any)[campo] = v[campo]
  }
  const arreglos = [
    'victimas',
    'victimasColectivas',
    'presuntosResponsables',
    'fuentesFrecuentes',
    'otrasFuentes',
    'combatientes',
    'ubicaciones',
    'etiquetas',
  ] as const
  for (const campo of arreglos) {
    const lista = copiarArregloObjetos(v[campo])
    if (lista) (caso as any)[campo] = lista
  }
  for (const campo of ['contextos', 'regiones', 'fronteras', 'antecedentes'] as const) {
    if (Array.isArray(v[campo])) {
      const numeros = v[campo]
        .map((x) => Number(x))
        .filter((x) => Number.isInteger(x) && x > 0)
      ;(caso as any)[campo] = numeros
    }
  }
  return caso
}

export function normalizarActos(
  valor: unknown,
): { ok: true; actos: ActoEntrada[] | undefined } | { ok: false; errores: Array<{ indice: number; errores: Record<string, string> }> } {
  if (valor === undefined) return { ok: true, actos: undefined }
  if (!Array.isArray(valor)) {
    return { ok: false, errores: [{ indice: -1, errores: { actos: 'invalido' } }] }
  }
  const actos: ActoEntrada[] = []
  const errores: Array<{ indice: number; errores: Record<string, string> }> = []
  for (const [indice, item] of valor.entries()) {
    if (!esObjeto(item)) {
      errores.push({ indice, errores: { acto: 'invalido' } })
      continue
    }
    const categoriaId = numeroPositivo(item.categoriaId)
    const presponsableId = numeroPositivo(item.presponsableId)
    const personaId = numeroPositivo(item.personaId)
    const err: Record<string, string> = {}
    if (!categoriaId) err.categoriaId = 'requerido'
    if (!presponsableId) err.presponsableId = 'requerido'
    if (!personaId) err.personaId = 'requerido'
    if (Object.keys(err).length > 0) {
      errores.push({ indice, errores: err })
      continue
    }
    const id = numeroPositivo(item.id)
    actos.push({ ...(id ? { id } : {}), categoriaId: categoriaId!, presponsableId: presponsableId!, personaId: personaId! })
  }
  return errores.length > 0 ? { ok: false, errores } : { ok: true, actos }
}

export async function cargarActos(db: Kysely<any>, casoId: number): Promise<ActoEntrada[]> {
  const filas = await db
    .selectFrom('sivel2_gen_acto')
    .select(['id', 'categoria_id', 'presponsable_id', 'persona_id'])
    .where('caso_id', '=', casoId)
    .orderBy('id')
    .execute()
  return filas.map((fila: any) => ({
    id: Number(fila.id),
    categoriaId: Number(fila.categoria_id),
    presponsableId: Number(fila.presponsable_id),
    personaId: Number(fila.persona_id),
  }))
}

export async function sincronizarActos(
  trx: Kysely<any>,
  casoId: number,
  actos: ActoEntrada[],
): Promise<void> {
  await trx.deleteFrom('sivel2_gen_acto').where('caso_id', '=', casoId).execute()
  if (actos.length === 0) return
  const ahora = new Date()
  await trx
    .insertInto('sivel2_gen_acto')
    .values(
      actos.map((acto) => ({
        caso_id: casoId,
        categoria_id: acto.categoriaId,
        presponsable_id: acto.presponsableId,
        persona_id: acto.personaId,
        created_at: ahora,
        updated_at: ahora,
      })),
    )
    .execute()
}

/**
 * Adapta una transacción Kysely para pasarla a las funciones del motor, que
 * abren su propia transacción. Las operaciones del motor se ejecutan en la
 * transacción exterior (el `.transaction()` del proxy reutiliza la misma), de
 * modo que caso, actos, enlace, cobro y auditoría se confirman o deshacen juntos.
 */
export function dbEnTransaccion(trx: Kysely<any>): Kysely<any> {
  let proxy: Kysely<any>
  proxy = new Proxy(trx as any, {
    get(target, prop) {
      if (prop === 'transaction') {
        return () => ({
          execute: async (callback: (t: any) => Promise<unknown>) => callback(proxy),
        })
      }
      const value = Reflect.get(target, prop, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  }) as Kysely<any>
  return proxy
}

export function dbMotor(db: Kysely<any>): Kysely<any> {
  return db as unknown as Kysely<any>
}

export async function crearCasoEnMotor(
  trx: Kysely<any>,
  datos: EntradaCaso,
  usuarioId: number | null,
): Promise<{ ok: true; id: number } | { ok: false; errores: unknown }> {
  const resultado = await crearCaso(dbEnTransaccion(trx) as any, datos, usuarioId ? { usuarioId } : {})
  if (!resultado.ok) {
    if ('noEncontrado' in resultado && resultado.noEncontrado) {
      return { ok: false, errores: { caso: 'no_encontrado' } }
    }
    return { ok: false, errores: resultado.errores }
  }
  return { ok: true, id: resultado.id }
}

export async function actualizarCasoEnMotor(
  trx: Kysely<any>,
  casoId: number,
  datos: EntradaCaso,
  usuarioId: number | null,
): Promise<{ ok: true; id: number } | { ok: false; errores: unknown; noEncontrado?: boolean }> {
  const resultado = await actualizarCaso(
    dbEnTransaccion(trx) as any,
    casoId,
    datos,
    usuarioId ? { usuarioId } : {},
  )
  if (!resultado.ok) {
    if ('noEncontrado' in resultado && resultado.noEncontrado) {
      return { ok: false, noEncontrado: true, errores: { caso: 'no_encontrado' } }
    }
    return { ok: false, errores: resultado.errores }
  }
  return { ok: true, id: resultado.id }
}

export { casoPorId }

export async function cargarCasoEditor(
  db: Kysely<any>,
  casoId: number,
): Promise<{ caso: Caso; actos: ActoEntrada[] } | null> {
  const caso = await casoPorId(dbMotor(db), casoId)
  if (!caso) return null
  const actos = await cargarActos(db, casoId)
  return { caso, actos }
}

/** Completa `usuarioId` de las etiquetas nuevas con el usuario del host. */
export function completarEtiquetas(datos: EntradaCaso, usuarioId: number | null): EntradaCaso {
  if (!datos.etiquetas || !usuarioId) return datos
  return {
    ...datos,
    etiquetas: datos.etiquetas.map((etiqueta) =>
      etiqueta.usuarioId ? etiqueta : { ...etiqueta, usuarioId },
    ),
  }
}

export async function registrarBitacoraCaso(
  trx: Kysely<any>,
  opciones: {
    casoId: number
    prealertaId?: number | null
    usuarioId: number | null
    wallet: string
    operacion: 'crear' | 'editar'
    url: string
    ip?: string | null
  },
): Promise<void> {
  const ahora = new Date()
  await trx
    .insertInto('msip_bitacora')
    .values({
      fecha: ahora,
      created_at: ahora,
      updated_at: ahora,
      ip: opciones.ip ?? null,
      usuario_id: opciones.usuarioId,
      url: opciones.url.slice(0, 1023),
      params: JSON.stringify({ prealerta_id: opciones.prealertaId ?? null }),
      modelo: 'Sivel2Gen::Caso',
      modelo_id: opciones.casoId,
      operacion: opciones.operacion,
      detalle: JSON.stringify({
        wallet: opciones.wallet.toLowerCase(),
        prealerta_id: opciones.prealertaId ?? null,
      }),
    } as any)
    .execute()
}

/** Busca la prealerta enlazada a un caso (o `null` si el caso es del corpus). */
export async function prealertaDeCaso(
  db: Kysely<any>,
  casoId: number,
): Promise<PrealertaEditor | null> {
  const fila = await db
    .selectFrom('pre_alert')
    .selectAll()
    .where('caso_id', '=', casoId)
    .executeTakeFirst()
  return fila ? comoPrealertaEditor(fila) : null
}
