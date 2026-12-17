// Caso estructurado y su exportación (VISION.md §5, R-#72).
//
// El "caso estructurado" (10 créditos) es el caso con víctimas, actos con su categoría,
// presuntos responsables, contextos y fuentes; la "exportación" (50 créditos) es ese mismo
// caso serializado, en JSON con el esquema `doc/relato.schema.json` (equivalente al DTD
// `relatos-099.dtd` del Banco de Datos) o en XRLAT (el XML de esa DTD).
//
// Los **nombres de las víctimas no salen**: PRINCIPLES.md §2 y la minimización de datos del
// proyecto los dejan fuera de toda lectura pública. Se publican los agregados (cuántas
// víctimas, cuántas colectivas y su grupo) y no los registros personales; incluir nombres
// exigiría el indicador de anonimato por víctima, que todavía no existe.
import { type Kysely, sql } from 'kysely'

export interface CasoEstructurado {
  id: number
  titulo?: string
  hechos?: string
  fecha?: string
  hora?: string
  duracion?: string
  ubicacion: {
    departamento?: string
    municipio?: string
    centro_poblado?: string
    lugar?: string
    latitud?: number | null
    longitud?: number | null
  }
  victimas: {
    total: number
    colectivas: { grupo: string; personas_aprox: number | null }[]
  }
  presuntos_responsables: string[]
  actos: { categoria: string; agresion?: string; presunto_responsable?: string }[]
  contextos: string[]
  fuentes: { nombre_fuente: string; fecha_fuente?: string; ubicacion_fuente?: string }[]
}

function fechaISO(valor: Date | string | null | undefined): string | undefined {
  if (!valor) return undefined
  if (typeof valor === 'string') return valor.slice(0, 10)
  return valor.toISOString().slice(0, 10)
}

/** Arma el caso estructurado a partir de las tablas de `sivel2` (sólo lectura). */
export async function casoEstructurado(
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
      'c.duracion as duracion',
      'u.lugar as lugar',
      'u.latitud as latitud',
      'u.longitud as longitud',
      'd.nombre as departamento',
      'm.nombre as municipio',
      'cp.nombre as centro_poblado',
    ])
    .where('c.id', '=', casoId)
    .executeTakeFirst()

  if (!caso) return null

  const victimas = await db
    .selectFrom('sivel2_gen_victima as v')
    .select(sql<string>`count(*)`.as('total'))
    .where('v.caso_id', '=', casoId)
    .executeTakeFirst()

  const colectivas = await db
    .selectFrom('sivel2_gen_victimacolectiva as vc')
    .leftJoin('msip_grupoper as g', 'g.id', 'vc.grupoper_id')
    .select(['g.nombre as grupo', 'vc.personasaprox as personas_aprox'])
    .where('vc.caso_id', '=', casoId)
    .execute()

  const presponsables = await db
    .selectFrom('sivel2_gen_caso_presponsable as cp')
    .innerJoin('sivel2_gen_presponsable as pr', 'pr.id', 'cp.presponsable_id')
    .select('pr.nombre as nombre')
    .where('cp.caso_id', '=', casoId)
    .execute()

  const actos = await db
    .selectFrom('sivel2_gen_acto as a')
    .leftJoin('sivel2_gen_categoria as cat', 'cat.id', 'a.categoria_id')
    .leftJoin('sivel2_gen_presponsable as pr', 'pr.id', 'a.presponsable_id')
    .select(['cat.nombre as categoria', 'pr.nombre as presunto_responsable'])
    .where('a.caso_id', '=', casoId)
    .execute()

  const contextos = await db
    .selectFrom('sivel2_gen_caso_contexto as cc')
    .innerJoin('sivel2_gen_contexto as co', 'co.id', 'cc.contexto_id')
    .select('co.nombre as nombre')
    .where('cc.caso_id', '=', casoId)
    .execute()

  const fuentes = await db
    .selectFrom('sivel2_gen_caso_fuenteprensa as cf')
    .innerJoin('msip_fuenteprensa as fp', 'fp.id', 'cf.fuenteprensa_id')
    .select([
      'fp.nombre as nombre_fuente',
      'cf.fecha as fecha_fuente',
      'cf.ubicacion as ubicacion_fuente',
    ])
    .where('cf.caso_id', '=', casoId)
    .execute()

  return {
    id: Number(caso.id),
    titulo: caso.titulo ?? undefined,
    hechos: caso.hechos ?? undefined,
    fecha: fechaISO(caso.fecha),
    hora: caso.hora ?? undefined,
    duracion: caso.duracion ?? undefined,
    ubicacion: {
      departamento: caso.departamento ?? undefined,
      municipio: caso.municipio ?? undefined,
      centro_poblado: caso.centro_poblado ?? undefined,
      lugar: caso.lugar ?? undefined,
      latitud: caso.latitud ?? null,
      longitud: caso.longitud ?? null,
    },
    victimas: {
      total: Number(victimas?.total ?? 0),
      colectivas: colectivas.map((c: any) => ({
        grupo: c.grupo ?? '',
        personas_aprox: c.personas_aprox ?? null,
      })),
    },
    presuntos_responsables: presuntosables(presponsables),
    actos: actos.map((a: any) => ({
      categoria: a.categoria ?? '',
      presunto_responsable: a.presunto_responsable ?? undefined,
    })),
    contextos: contextos.map((c: any) => c.nombre).filter(Boolean),
    fuentes: fuentes.map((f: any) => ({
      nombre_fuente: f.nombre_fuente ?? '',
      fecha_fuente: fechaISO(f.fecha_fuente),
      ubicacion_fuente: f.ubicacion_fuente ?? undefined,
    })),
  }
}

function presuntosables(filas: { nombre: string | null }[]): string[] {
  return filas.map((p) => p.nombre ?? '').filter((n) => n.length > 0)
}

/** Relato con las claves de `doc/relato.schema.json` (equivalente al DTD relatos-099). */
export function relatoDeCaso(caso: CasoEstructurado): Record<string, unknown> {
  return {
    organizacion_responsable: 'Banco de Datos del CINEP',
    derechos: 'Creative Commons Atribución 2.5 Colombia',
    id_relato: String(caso.id),
    forma_compartir: 'publico',
    titulo: caso.titulo,
    hechos: caso.hechos ?? '',
    fecha: caso.fecha,
    hora: caso.hora,
    duracion: caso.duracion,
    departamento: caso.ubicacion.departamento,
    municipio: caso.ubicacion.municipio,
    centro_poblado: caso.ubicacion.centro_poblado,
    longitud: caso.ubicacion.longitud,
    latitud: caso.ubicacion.latitud,
    actos: caso.actos.map((a) => ({
      agresion_particular: a.categoria,
      presunto_responsable: a.presunto_responsable,
    })),
    presuntos_responsables_individuales: [],
    victimas: caso.victimas.colectivas.map((c) => ({
      grupo: c.grupo,
      personas_aprox: c.personas_aprox,
    })),
    contextos: caso.contextos,
    fuentes: caso.fuentes.map((f) => ({
      nombre_fuente: f.nombre_fuente,
      fecha_fuente: f.fecha_fuente,
      ubicacion_fuente: f.ubicacion_fuente,
    })),
  }
}

/** Documento JSON exportable: `{ relatos: [relato] }`. */
export function aJson(caso: CasoEstructurado): string {
  return JSON.stringify({ relatos: [relatoDeCaso(caso)] }, null, 2)
}

function escaparXml(valor: unknown): string {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function etiqueta(nombre: string, valor: unknown, sangria: string): string | null {
  if (valor === undefined || valor === null || valor === '') return null
  return `${sangria}<${nombre}>${escaparXml(valor)}</${nombre}>`
}

/** Documento XRLAT (XML del DTD `relatos-099.dtd`) con los mismos datos. */
export function aXrlat(caso: CasoEstructurado): string {
  const relato = relatoDeCaso(caso)
  const lineas: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<relatos>', '  <relato>']
  for (const clave of [
    'organizacion_responsable',
    'derechos',
    'id_relato',
    'forma_compartir',
    'titulo',
    'hechos',
    'fecha',
    'hora',
    'duracion',
    'departamento',
    'municipio',
    'centro_poblado',
    'longitud',
    'latitud',
  ]) {
    const linea = etiqueta(clave, relato[clave], '    ')
    if (linea) lineas.push(linea)
  }

  const actos = relato.actos as { agresion_particular?: string; presunto_responsable?: string }[]
  if (actos.length > 0) {
    lineas.push('    <actos>')
    for (const acto of actos) {
      lineas.push('      <acto>')
      const agresion = etiqueta('agresion_particular', acto.agresion_particular, '        ')
      if (agresion) lineas.push(agresion)
      const presunto = etiqueta('presunto_responsable', acto.presunto_responsable, '        ')
      if (presunto) lineas.push(presunto)
      lineas.push('      </acto>')
    }
    lineas.push('    </actos>')
  }

  const victimas = relato.victimas as { grupo?: string; personas_aprox?: number | null }[]
  if (victimas.length > 0) {
    lineas.push('    <victimas>')
    for (const victima of victimas) {
      lineas.push('      <victima>')
      const grupo = etiqueta('grupo', victima.grupo, '        ')
      if (grupo) lineas.push(grupo)
      const personas = etiqueta('personas_aprox', victima.personas_aprox, '        ')
      if (personas) lineas.push(personas)
      lineas.push('      </victima>')
    }
    lineas.push('    </victimas>')
  }

  const fuentes = relato.fuentes as {
    nombre_fuente?: string
    fecha_fuente?: string
    ubicacion_fuente?: string
  }[]
  if (fuentes.length > 0) {
    lineas.push('    <fuentes>')
    for (const fuente of fuentes) {
      lineas.push('      <fuente>')
      for (const clave of ['nombre_fuente', 'fecha_fuente', 'ubicacion_fuente'] as const) {
        const linea = etiqueta(clave, fuente[clave], '        ')
        if (linea) lineas.push(linea)
      }
      lineas.push('      </fuente>')
    }
    lineas.push('    </fuentes>')
  }

  const contextos = relato.contextos as string[]
  if (contextos.length > 0) {
    lineas.push('    <contextos>')
    for (const contexto of contextos) lineas.push(`      <contexto>${escaparXml(contexto)}</contexto>`)
    lineas.push('    </contextos>')
  }

  lineas.push('  </relato>', '</relatos>', '')
  return lineas.join('\n')
}
