import type { Kysely } from 'kysely'

// Caso estructurado y exportación (R-#17, R-#72). Arma el caso con sus víctimas,
// actos, contexto y observaciones a partir del esquema compartido de sivel2.
// El documento de identidad nunca se incluye y los nombres de una víctima marcada
// como anonimizada en `anotaciones` se omiten.

export interface CasoEstructurado {
  id: string
  titulo: string | null
  hechos: string | null
  fecha: string | null
  hora: string | null
  departamento: string | null
  municipio: string | null
  centro_poblado: string | null
  lugar: string | null
  presuntos_responsables: string[]
  victimas: Array<Record<string, unknown>>
  victimas_colectivas: Array<Record<string, unknown>>
  actos: Array<Record<string, unknown>>
  contextos: string[]
  observaciones: Array<Record<string, unknown>>
}

function fechaTexto(value: unknown): string | null {
  if (!value) return null
  if (typeof value === 'string') return value.slice(0, 10)
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  return null
}

function esAnonima(anotaciones: unknown): boolean {
  return /anonim|anónim/i.test(String(anotaciones || ''))
}

export async function cargarCasoEstructurado(
  db: Kysely<any>,
  casoId: number,
): Promise<CasoEstructurado | null> {
  const caso = await db
    .selectFrom('sivel2_gen_caso as c')
    .leftJoin('msip_ubicacion as u', 'u.id', 'c.ubicacion_id')
    .leftJoin('msip_departamento as d', 'd.id', 'u.departamento_id')
    .leftJoin('msip_municipio as m', 'm.id', 'u.municipio_id')
    .leftJoin('msip_centropoblado as cp', 'cp.id', 'u.centropoblado_id')
    .select([
      'c.id as id',
      'c.titulo as titulo',
      'c.memo as hechos',
      'c.fecha as fecha',
      'c.hora as hora',
      'u.lugar as lugar',
      'u.tsitio_id as tsitio_id',
      'd.nombre as departamento',
      'm.nombre as municipio',
      'cp.nombre as centro_poblado',
    ])
    .where('c.id', '=', casoId)
    .executeTakeFirst()

  if (!caso) return null

  const [presponsablesRows, victimasRows, colectivasRows, actosRows, contextosRows, observacionesRows] =
    await Promise.all([
      db
        .selectFrom('sivel2_gen_caso_presponsable as cp')
        .innerJoin('sivel2_gen_presponsable as pr', 'pr.id', 'cp.presponsable_id')
        .select('pr.nombre as nombre')
        .where('cp.caso_id', '=', casoId)
        .execute(),
      db
        .selectFrom('sivel2_gen_victima as v')
        .innerJoin('msip_persona as p', 'p.id', 'v.persona_id')
        .leftJoin('sivel2_gen_filiacion as f', 'f.id', 'v.filiacion_id')
        .leftJoin('sivel2_gen_sectorsocial as ss', 'ss.id', 'v.sectorsocial_id')
        .leftJoin('sivel2_gen_profesion as pr', 'pr.id', 'v.profesion_id')
        .leftJoin('sivel2_gen_rangoedad as re', 're.id', 'v.rangoedad_id')
        .leftJoin('msip_etnia as e', 'e.id', 'p.etnia_id')
        .leftJoin('sivel2_gen_iglesia as ig', 'ig.id', 'v.iglesia_id')
        .leftJoin('sivel2_gen_organizacion as o', 'o.id', 'v.organizacion_id')
        .leftJoin('sivel2_gen_vinculoestado as ve', 've.id', 'v.vinculoestado_id')
        .select([
          'v.id as id',
          'v.anotaciones as anotaciones',
          'v.hijos as hijos',
          'v.orientacionsexual as orientacionsexual',
          'v.organizacionarmada as organizacionarmada',
          'p.nombres as nombres',
          'p.apellidos as apellidos',
          'p.sexo as sexo',
          'p.anionac as anionac',
          'p.mesnac as mesnac',
          'p.dianac as dianac',
          'f.nombre as filiacion',
          'ss.nombre as sector_social',
          'pr.nombre as profesion',
          're.nombre as rango_edad',
          'e.nombre as etnia',
          'ig.nombre as iglesia',
          'o.nombre as organizacion',
          've.nombre as vinculo_estado',
        ])
        .where('v.caso_id', '=', casoId)
        .execute(),
      db
        .selectFrom('sivel2_gen_victimacolectiva as vc')
        .leftJoin('msip_grupoper as gp', 'gp.id', 'vc.grupoper_id')
        .select([
          'vc.id as id',
          'vc.personasaprox as personasaprox',
          'vc.organizacionarmada as organizacionarmada',
          'gp.nombre as nombre',
        ])
        .where('vc.caso_id', '=', casoId)
        .execute(),
      db
        .selectFrom('sivel2_gen_acto as a')
        .leftJoin('sivel2_gen_categoria as cat', 'cat.id', 'a.categoria_id')
        .leftJoin('sivel2_gen_presponsable as pr', 'pr.id', 'a.presponsable_id')
        .select([
          'a.id as id',
          'a.persona_id as victima_id',
          'a.categoria_id as categoria_id',
          'cat.nombre as categoria',
          'a.presponsable_id as presponsable_id',
          'pr.nombre as presunto_responsable',
        ])
        .where('a.caso_id', '=', casoId)
        .execute(),
      db
        .selectFrom('sivel2_gen_caso_contexto as cc')
        .innerJoin('sivel2_gen_contexto as ctx', 'ctx.id', 'cc.contexto_id')
        .select('ctx.nombre as nombre')
        .where('cc.caso_id', '=', casoId)
        .execute(),
      db
        .selectFrom('sivel2_gen_caso_etiqueta as ce')
        .leftJoin('msip_etiqueta as e', 'e.id', 'ce.etiqueta_id')
        .select(['ce.observaciones as observaciones', 'e.nombre as etiqueta'])
        .where('ce.caso_id', '=', casoId)
        .execute(),
    ])

  const victimas = victimasRows.map((v: any) => {
    const anonima = esAnonima(v.anotaciones)
    return {
      id: v.id,
      nombres: anonima ? null : v.nombres ?? null,
      apellidos: anonima ? null : v.apellidos ?? null,
      anonimizado: anonima,
      sexo: v.sexo ?? null,
      fecha_nacimiento: v.anionac
        ? `${v.anionac}-${String(v.mesnac ?? 1).padStart(2, '0')}-${String(v.dianac ?? 1).padStart(2, '0')}`
        : null,
      filiacion: v.filiacion ?? null,
      sector_social: v.sector_social ?? null,
      profesion: v.profesion ?? null,
      rango_edad: v.rango_edad ?? null,
      orientacion_sexual: v.orientacionsexual ?? null,
      etnia: v.etnia ?? null,
      iglesia: v.iglesia ?? null,
      organizacion: v.organizacion ?? null,
      organizacion_armada_id: v.organizacionarmada ?? null,
      vinculo_estado: v.vinculo_estado ?? null,
      hijos: v.hijos ?? null,
      anotaciones: v.anotaciones ?? null,
    }
  })

  return {
    id: String(caso.id),
    titulo: caso.titulo ?? null,
    hechos: caso.hechos ?? null,
    fecha: fechaTexto(caso.fecha),
    hora: caso.hora ?? null,
    departamento: caso.departamento ?? null,
    municipio: caso.municipio ?? null,
    centro_poblado: caso.centro_poblado ?? null,
    lugar: caso.tsitio_id === 3 ? caso.lugar ?? null : null,
    presuntos_responsables: presponsablesRows
      .map((p: any) => p.nombre)
      .filter((nombre: unknown): nombre is string => typeof nombre === 'string' && nombre.length > 0),
    victimas,
    victimas_colectivas: colectivasRows.map((vc: any) => ({
      id: vc.id,
      nombre: vc.nombre ?? null,
      personas_aprox: vc.personasaprox ?? null,
      organizacion_armada_id: vc.organizacionarmada ?? null,
    })),
    actos: actosRows.map((a: any) => ({
      id: a.id,
      victima_id: a.victima_id,
      categoria_id: a.categoria_id,
      categoria: a.categoria ?? null,
      presunto_responsable_id: a.presponsable_id,
      presunto_responsable: a.presunto_responsable ?? null,
    })),
    contextos: contextosRows.map((c: any) => c.nombre).filter(Boolean) as string[],
    observaciones: observacionesRows.map((o: any) => ({
      etiqueta: o.etiqueta ?? null,
      observacion: o.observaciones ?? null,
    })),
  }
}

function escaparXml(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function etiquetaXml(nombre: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return ''
  return `<${nombre}>${escaparXml(valor)}</${nombre}>`
}

export function serializarCasoJson(caso: CasoEstructurado): string {
  return JSON.stringify({ formato: 'sivel3-caso-json', version: 1, licencia: 'CC BY', caso }, null, 2)
}

export function serializarCasoXrlat(caso: CasoEstructurado): string {
  const victimas = caso.victimas
    .map((v: any) => {
      const campos = [
        etiquetaXml('id_victima', v.id),
        etiquetaXml('nombre', v.nombres),
        etiquetaXml('apellido', v.apellidos),
        etiquetaXml('sexo', v.sexo),
        etiquetaXml('fecha_nacimiento', v.fecha_nacimiento),
        etiquetaXml('filiacion', v.filiacion),
        etiquetaXml('sector_social', v.sector_social),
        etiquetaXml('profesion', v.profesion),
        etiquetaXml('rango_edad', v.rango_edad),
        etiquetaXml('orientacion_sexual', v.orientacion_sexual),
        etiquetaXml('etnia', v.etnia),
        etiquetaXml('iglesia', v.iglesia),
        etiquetaXml('organizacion', v.organizacion),
        etiquetaXml('vinculo_estado', v.vinculo_estado),
        etiquetaXml('hijos', v.hijos),
        etiquetaXml('anotaciones', v.anotaciones),
      ].filter(Boolean)
      return `<persona>${campos.join('')}</persona>`
    })
    .join('')

  const actos = caso.actos
    .map((a: any) =>
      `<acto>${[
        etiquetaXml('id_acto', a.id),
        etiquetaXml('id_victima', a.victima_id),
        etiquetaXml('agresion', a.categoria),
        etiquetaXml('presunto_responsable', a.presunto_responsable),
      ]
        .filter(Boolean)
        .join('')}</acto>`,
    )
    .join('')

  const contextos = caso.contextos
    .map((c) => `<contexto>${escaparXml(c)}</contexto>`)
    .join('')

  const colectivas = caso.victimas_colectivas
    .map((v: any) =>
      `<grupo>${[
        etiquetaXml('id_grupo', v.id),
        etiquetaXml('nombre_grupo', v.nombre),
        etiquetaXml('personas_aprox', v.personas_aprox),
      ]
        .filter(Boolean)
        .join('')}</grupo>`,
    )
    .join('')

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<relatos>',
    '<relato>',
    etiquetaXml('id_relato', caso.id),
    etiquetaXml('titulo', caso.titulo),
    etiquetaXml('hechos', caso.hechos),
    etiquetaXml('fecha', caso.fecha),
    etiquetaXml('hora', caso.hora),
    etiquetaXml('departamento', caso.departamento),
    etiquetaXml('municipio', caso.municipio),
    etiquetaXml('centro_poblado', caso.centro_poblado),
    etiquetaXml('lugar', caso.lugar),
    `<grupos>${colectivas}</grupos>`,
    `<personas>${victimas}</personas>`,
    `<actos>${actos}</actos>`,
    `<contextos>${contextos}</contextos>`,
    '</relato>',
    '</relatos>',
  ]
    .filter((linea) => linea !== '')
    .join('\n')
}
