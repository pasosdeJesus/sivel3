"use server"

import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { sql } from 'kysely'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { recordEvent } from '@/lib/web-analytics'
import { checkRateLimit, clientIp, rateLimitResponse } from '@/lib/rateLimit'
import { CREDITO_DETALLE, saldoDe } from '@/lib/creditos'
import { cobrarOperacion } from '@/lib/cobros'
import { leerSesion } from '@/lib/sesion'
import { consumirVista, LIMITES, periodoDe, sujetoDe } from '@/lib/quota'
import { esVictimaDeCaso, personasAnonimizadas } from '@/lib/victimas'
import { construirPresentacionCaso, type FilaPresentacionCaso } from '@/lib/presentacionCaso'
import { fueraDeVentana, ventanaPublica } from '@/lib/ventanaPublica'

/**
 * Acceso al detalle del caso y su cobro (R-#22 P1, números de R-#17):
 * - anónimo: 3 vistas/día por IP (cuota en `view_quota`), sin créditos;
 * - con sesión de billetera: cada ficha cuesta 10 créditos (salvo víctima acreditada
 *   de ese caso);
 * - si la tabla de cuota o el cobro no se pueden consultar (migración sin aplicar, base
 *   caída), la lectura sigue y se registra el incidente: el mapa y los casos son bien
 *   público y no deben caerse.
 */
async function aplicarCuota(
  db: ReturnType<typeof newKyselyPostgresql>,
  request: NextRequest,
  casoId: number,
): Promise<
  | { permitido: true; restantes: number | null; creditos: number | null }
  | {
      permitido: false
      code: 'cuota_detalle' | 'creditos_insuficientes'
    }
> {
  const wallet = leerSesion(request)?.wallet ?? null
  try {
    if (wallet) {
      // La víctima acreditada ve gratis el detalle de todo caso donde figure su person_id (R-#74).
      if (await esVictimaDeCaso(db, wallet, casoId)) {
        return { permitido: true, restantes: null, creditos: null }
      }
      // Con billetera no hay vistas gratuitas: cada ficha se cobra en créditos.
      const cobro = await cobrarOperacion(db, {
        wallet,
        creditos: CREDITO_DETALLE,
        motivo: 'detalle',
        referencia: `detalle:${casoId}:${request.headers.get('idempotency-key') || randomUUID()}`,
        regla: 'ficha:base',
      })
      if (!cobro.ok) return { permitido: false, code: 'creditos_insuficientes' }
      return { permitido: true, restantes: null, creditos: cobro.saldo }
    }

    const { sujeto } = sujetoDe(clientIp(request))
    const cuota = await consumirVista(db, sujeto, periodoDe('anonimo'), LIMITES.anonimo)
    if (cuota.permitido) return { permitido: true, restantes: cuota.restantes, creditos: null }
    return { permitido: false, code: 'cuota_detalle' }
  } catch (error) {
    console.error('cuota de detalle no disponible:', error)
    return { permitido: true, restantes: null, creditos: null }
  }
}

function formatDate(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined
  if (typeof value === 'string') return value.slice(0, 10)
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const limited = checkRateLimit(request, { scope: 'case-detail', limit: 120, windowMs: 60_000 })
  if (!limited.ok) return rateLimitResponse(limited.retryAfter)

  try {
    const { id } = await params
    const casoId = Number(id)
    if (!Number.isInteger(casoId) || casoId <= 0) {
      return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
    }

    const db = newKyselyPostgresql()

    // Same shape as the Rails _caso.json.jbuilder: caso + its main location.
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

    if (!caso) {
      return NextResponse.json({ error: 'Caso no encontrado' }, { status: 404 })
    }

    // Ventana pública (R-#22): el detalle no puede abrir lo que el mapa no muestra.
    const fechaCaso = formatDate(caso.fecha)
    const ventana = ventanaPublica()
    if (fueraDeVentana(fechaCaso, ventana)) {
      return NextResponse.json(
        {
          error: 'Ese caso está fuera de la ventana pública del archivo',
          code: 'fuera_de_ventana',
          ventana: ventana.activa ? { desde: ventana.desde, hasta: ventana.hasta } : null,
        },
        { status: 404 },
      )
    }

    const cuota = await aplicarCuota(db, request, casoId)
    if (!cuota.permitido) {
      const wallet = leerSesion(request)?.wallet ?? null
      return NextResponse.json(
        {
          error:
            cuota.code === 'cuota_detalle'
              ? 'Alcanzaste los detalles gratuitos de hoy. Conecta tu billetera para ver más.'
              : 'No te quedan créditos para más detalles. Vuelve el próximo periodo.',
          code: cuota.code,
          ...(cuota.code === 'cuota_detalle' ? { limite: LIMITES.anonimo } : {}),
          billetera: wallet ?? undefined,
          saldo: wallet ? await saldoDe(db, wallet) : undefined,
        },
        { status: 402 },
      )
    }

    // Victim names are personal data (PRINCIPLES.md §2): the **anonymous** read only gets
    // the count (R-#69, REQ/17). With a session wallet the names and each victim's violence
    // categories are returned (decisión del operador, 2026-12-14): the categories come from
    // the acts of that person in this case.
    const victimasCountRow = await db
      .selectFrom('sivel2_gen_victima as v')
      .select(sql<string>`count(*)`.as('count'))
      .where('v.caso_id', '=', casoId)
      .executeTakeFirst()

    const wallet = leerSesion(request)?.wallet ?? null
    const nombresVictimas = new Map<number, string>()
    let victimas: { nombre: string; categorias: string[] }[] | undefined
    if (wallet) {
      const filas = await db
        .selectFrom('sivel2_gen_victima as v')
        .innerJoin('msip_persona as p', 'p.id', 'v.persona_id')
        .leftJoin('sivel2_gen_acto as a', (join) =>
          join.onRef('a.caso_id', '=', 'v.caso_id').onRef('a.persona_id', '=', 'v.persona_id'),
        )
        .leftJoin('sivel2_gen_categoria as cat', 'cat.id', 'a.categoria_id')
        .select([
          'v.persona_id as persona_id',
          sql<string>`trim(both ' ' from p.apellidos || ' ' || p.nombres)`.as('nombre'),
          sql<string>`coalesce(string_agg(distinct cat.nombre, ', ' order by cat.nombre), '')`.as(
            'categorias',
          ),
        ])
        .where('v.caso_id', '=', casoId)
        .groupBy(['v.persona_id', 'p.id', 'p.nombres', 'p.apellidos'])
        .orderBy('p.apellidos')
        .orderBy('p.nombres')
        .execute()
      const ids = filas
        .map((f) => Number((f as any).persona_id))
        .filter((id) => Number.isInteger(id) && id > 0)
      const anonimizadas = ids.length > 0 ? await personasAnonimizadas(db, ids) : new Set<number>()
      victimas = []
      for (const f of filas) {
        const personaId = Number((f as any).persona_id)
        const nombre = anonimizadas.has(personaId) ? '' : f.nombre ?? ''
        if (Number.isInteger(personaId) && personaId > 0) nombresVictimas.set(personaId, nombre)
        victimas.push({
          nombre,
          categorias: String(f.categorias || '')
            .split(', ')
            .map((c) => c.trim())
            .filter(Boolean),
        })
      }
    }

    const victimas_count = Number(victimasCountRow?.count ?? 0)

    const presponsablesRows = await db
      .selectFrom('sivel2_gen_caso_presponsable as cp')
      .innerJoin('sivel2_gen_presponsable as pr', 'pr.id', 'cp.presponsable_id')
      .select('pr.nombre as nombre')
      .where('cp.caso_id', '=', casoId)
      .execute()

    const presponsables = presponsablesRows
      .map((p) => p.nombre ?? '')
      .filter((nombre) => nombre.length > 0)

    const actosRows = await db
      .selectFrom('sivel2_gen_acto as a')
      .leftJoin('sivel2_gen_categoria as cat', 'cat.id', 'a.categoria_id')
      .leftJoin('sivel2_gen_supracategoria as sup', 'sup.id', 'cat.supracategoria_id')
      .leftJoin('sivel2_gen_tviolencia as tv', 'tv.id', 'sup.tviolencia_id')
      .leftJoin('sivel2_gen_presponsable as pr', 'pr.id', 'a.presponsable_id')
      .select([
        'a.persona_id as persona_id',
        'a.presponsable_id as presponsable_id',
        'a.categoria_id as categoria_id',
        sql<string>`coalesce(cat.nombre, '')`.as('categoria'),
        'sup.id as supracategoria_id',
        sql<string>`coalesce(sup.nombre, '')`.as('supracategoria'),
        'tv.id as tipo_violencia_id',
        sql<string>`coalesce(tv.nombre, '')`.as('tipo_violencia'),
        sql<string>`coalesce(pr.nombre, '')`.as('presunto_responsable'),
      ])
      .where('a.caso_id', '=', casoId)
      .orderBy('a.id')
      .execute()

    const actos = (Array.isArray(actosRows) ? actosRows : [])
      .map((a: any) => ({
        categoria: String(a.categoria || '').trim(),
        presunto_responsable: String(a.presunto_responsable || '').trim(),
      }))
      .filter((a) => a.categoria.length > 0 || a.presunto_responsable.length > 0)

    const actosColectivosRows = await db
      .selectFrom('sivel2_gen_actocolectivo as ac')
      .leftJoin('sivel2_gen_categoria as cat', 'cat.id', 'ac.categoria_id')
      .leftJoin('sivel2_gen_supracategoria as sup', 'sup.id', 'cat.supracategoria_id')
      .leftJoin('sivel2_gen_tviolencia as tv', 'tv.id', 'sup.tviolencia_id')
      .leftJoin('sivel2_gen_presponsable as pr', 'pr.id', 'ac.presponsable_id')
      .leftJoin('msip_grupoper as gp', 'gp.id', 'ac.grupoper_id')
      .select([
        'ac.presponsable_id as presponsable_id',
        'ac.categoria_id as categoria_id',
        'ac.grupoper_id as grupoper_id',
        sql<string>`coalesce(cat.nombre, '')`.as('categoria'),
        'sup.id as supracategoria_id',
        sql<string>`coalesce(sup.nombre, '')`.as('supracategoria'),
        'tv.id as tipo_violencia_id',
        sql<string>`coalesce(tv.nombre, '')`.as('tipo_violencia'),
        sql<string>`coalesce(pr.nombre, '')`.as('presunto_responsable'),
        sql<string>`coalesce(gp.nombre, '')`.as('victima_nombre'),
      ])
      .where('ac.caso_id', '=', casoId)
      .orderBy('ac.id')
      .execute()

    const categoriasPresponsableRows = await db
      .selectFrom('sivel2_gen_caso_presponsable as cp')
      .innerJoin('sivel2_gen_presponsable as pr', 'pr.id', 'cp.presponsable_id')
      .innerJoin(
        'sivel2_gen_caso_categoria_presponsable as ccp',
        'ccp.caso_presponsable_id',
        'cp.id',
      )
      .leftJoin('sivel2_gen_categoria as cat', 'cat.id', 'ccp.categoria_id')
      .leftJoin('sivel2_gen_supracategoria as sup', 'sup.id', 'cat.supracategoria_id')
      .leftJoin('sivel2_gen_tviolencia as tv', 'tv.id', 'sup.tviolencia_id')
      .select([
        'cp.presponsable_id as presponsable_id',
        'ccp.categoria_id as categoria_id',
        sql<string>`coalesce(cat.nombre, '')`.as('categoria'),
        'sup.id as supracategoria_id',
        sql<string>`coalesce(sup.nombre, '')`.as('supracategoria'),
        'tv.id as tipo_violencia_id',
        sql<string>`coalesce(tv.nombre, '')`.as('tipo_violencia'),
        sql<string>`coalesce(pr.nombre, '')`.as('presunto_responsable'),
      ])
      .where('cp.caso_id', '=', casoId)
      .execute()

    const incluirNombres = Boolean(wallet)
    const filasPresentacion: FilaPresentacionCaso[] = [
      ...(Array.isArray(actosRows) ? actosRows : []).map((a: any) => ({
        tipo_violencia_id: a.tipo_violencia_id ?? null,
        tipo_violencia: a.tipo_violencia ?? '',
        supracategoria_id: a.supracategoria_id ?? null,
        supracategoria: a.supracategoria ?? '',
        categoria_id: a.categoria_id ?? null,
        categoria: a.categoria ?? '',
        presponsable_id: a.presponsable_id ?? null,
        presponsable: a.presunto_responsable ?? '',
        victima_tipo: 'individual' as const,
        victima_id: a.persona_id != null ? String(a.persona_id) : null,
        victima_nombre: incluirNombres
          ? nombresVictimas.get(Number(a.persona_id)) ?? ''
          : null,
      })),
      ...(Array.isArray(actosColectivosRows) ? actosColectivosRows : []).map((a: any) => ({
        tipo_violencia_id: a.tipo_violencia_id ?? null,
        tipo_violencia: a.tipo_violencia ?? '',
        supracategoria_id: a.supracategoria_id ?? null,
        supracategoria: a.supracategoria ?? '',
        categoria_id: a.categoria_id ?? null,
        categoria: a.categoria ?? '',
        presponsable_id: a.presponsable_id ?? null,
        presponsable: a.presunto_responsable ?? '',
        victima_tipo: 'colectiva' as const,
        victima_id: a.grupoper_id != null ? String(a.grupoper_id) : null,
        victima_nombre: incluirNombres ? a.victima_nombre ?? '' : null,
      })),
      ...(Array.isArray(categoriasPresponsableRows) ? categoriasPresponsableRows : []).map(
        (a: any) => ({
          tipo_violencia_id: a.tipo_violencia_id ?? null,
          tipo_violencia: a.tipo_violencia ?? '',
          supracategoria_id: a.supracategoria_id ?? null,
          supracategoria: a.supracategoria ?? '',
          categoria_id: a.categoria_id ?? null,
          categoria: a.categoria ?? '',
          presponsable_id: a.presponsable_id ?? null,
          presponsable: a.presunto_responsable ?? '',
          victima_tipo: null,
          victima_id: null,
          victima_nombre: null,
        }),
      ),
    ]
    const presentacion = construirPresentacionCaso(filasPresentacion, { incluirNombres })

    return NextResponse.json(
      {
        cuota: { restantes: cuota.restantes, creditos: cuota.creditos },
        caso: {
          id: String(caso.id),
          titulo: caso.titulo ?? undefined,
          hechos: caso.hechos ?? undefined,
          fecha: formatDate(caso.fecha),
          hora: caso.hora ?? undefined,
          departamento: caso.departamento ?? undefined,
          municipio: caso.municipio ?? undefined,
          centro_poblado: caso.centro_poblado ?? undefined,
          // Rails only exposed "lugar" for "otro sitio" (tsitio_id == 3)
          lugar: caso.tsitio_id === 3 ? (caso.lugar ?? undefined) : undefined,
          victimas_count,
          ...(victimas ? { victimas } : {}),
          actos,
          presponsables,
          presentacion,
        },
      },
      {
        status: 200,
        headers: {
          ...(cuota.restantes !== null ? { 'X-Cuota-Restante': String(cuota.restantes) } : {}),
          ...(cuota.creditos !== null ? { 'X-Credito-Saldo': String(cuota.creditos) } : {}),
        },
      },
    )
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('GET /api/cases/[id] error:', errorMessage)
    recordEvent({ event_type: 'api_error', metadata: { route: '/api/cases/[id]', status: 500 } })
    return NextResponse.json(
      { error: 'Error al obtener detalle del caso', details: errorMessage },
      { status: 500 },
    )
  }
}
