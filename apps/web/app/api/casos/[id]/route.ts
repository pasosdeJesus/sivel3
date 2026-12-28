import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import {
  actualizarCasoEnMotor,
  cargarCasoEditor,
  comoPrealertaEditor,
  completarEtiquetas,
  normalizarActos,
  normalizarEntradaCaso,
  prealertaDeCaso,
  puedeEditarCaso,
  registrarBitacoraCaso,
  sincronizarActos,
  usuarioIdDeHost,
} from '@/lib/casosEditor'
import { leerSesion } from '@/lib/sesion'

function errorJson(status: number, code: string, error: string) {
  return NextResponse.json({ error, code }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function casoIdDe(valor: string): number | null {
  const id = Number(valor)
  return Number.isInteger(id) && id > 0 ? id : null
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const sesion = leerSesion(req)
  if (!sesion) return errorJson(401, 'sin_sesion', 'Conecta tu billetera e inicia sesión')
  const { id: crudo } = await ctx.params
  const casoId = casoIdDe(crudo)
  if (!casoId) return errorJson(400, 'caso_invalido', 'Caso inválido')

  try {
    const db = newKyselyPostgresql()
    const cargado = await cargarCasoEditor(db, casoId)
    if (!cargado) return errorJson(404, 'no_encontrado', 'Caso no encontrado')
    const prealerta = await prealertaDeCaso(db, casoId)
    if (!puedeEditarCaso(prealerta, sesion.wallet)) {
      return errorJson(403, 'no_autorizado', 'Esta billetera no puede editar el caso')
    }
    return NextResponse.json(
      { caso: cargado.caso, actos: cargado.actos, prealerta },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('GET /api/casos/[id] error:', error)
    return errorJson(500, 'error_interno', 'Error interno al leer el caso')
  }
}

export async function PUT(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const sesion = leerSesion(req)
  if (!sesion) return errorJson(401, 'sin_sesion', 'Conecta tu billetera e inicia sesión')
  const { id: crudo } = await ctx.params
  const casoId = casoIdDe(crudo)
  if (!casoId) return errorJson(400, 'caso_invalido', 'Caso inválido')

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return errorJson(400, 'json_invalido', 'El cuerpo no es JSON')
  }
  const entradaBase = normalizarEntradaCaso(body.caso ?? body.datos ?? body)
  if (!entradaBase) return errorJson(400, 'caso_invalido', 'Faltan los datos del caso')
  const actosNormalizados = normalizarActos(body.actos)
  if (!actosNormalizados.ok) {
    return NextResponse.json(
      {
        error: 'Revisa los actos del caso',
        code: 'validacion',
        errores: { actos: actosNormalizados.errores },
      },
      { status: 422, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  const wallet = sesion.wallet
  try {
    const db = newKyselyPostgresql()
    const prealerta = await prealertaDeCaso(db, casoId)
    if (!prealerta) {
      const existe = await db
        .selectFrom('sivel2_gen_caso')
        .select('id')
        .where('id', '=', casoId)
        .executeTakeFirst()
      if (!existe) return errorJson(404, 'no_encontrado', 'Caso no encontrado')
    }
    if (!puedeEditarCaso(prealerta, wallet)) {
      return errorJson(403, 'no_autorizado', 'Esta billetera no puede editar el caso')
    }

    const resultado = await db.transaction().execute(async (trx) => {
      const usuarioId = await usuarioIdDeHost(trx)
      const entrada = completarEtiquetas(entradaBase, usuarioId)
      const guardado = await actualizarCasoEnMotor(trx, casoId, entrada, usuarioId)
      if (!guardado.ok) {
        return {
          tipo: guardado.noEncontrado ? ('no_encontrado' as const) : ('errores' as const),
          errores: guardado.errores,
        }
      }
      if (actosNormalizados.actos !== undefined) {
        await sincronizarActos(trx, casoId, actosNormalizados.actos)
      }
      if (prealerta) {
        const cambios: Record<string, unknown> = {}
        const esDocumenter =
          prealerta.publisher_wallet === wallet.toLowerCase() && prealerta.status === 'converted'
        if (esDocumenter) {
          cambios.status = 'paid'
          cambios.updated_at = new Date()
        }
        if (Object.keys(cambios).length > 0) {
          await trx
            .updateTable('pre_alert')
            .set(cambios as any)
            .where('caso_id', '=', casoId)
            .execute()
        }
      }
      await registrarBitacoraCaso(trx, {
        casoId,
        prealertaId: prealerta?.id ?? null,
        usuarioId,
        wallet,
        operacion: 'editar',
        url: new URL(req.url).pathname,
        ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      })
      return { tipo: 'ok' as const }
    })

    if (resultado.tipo === 'no_encontrado') {
      return errorJson(404, 'no_encontrado', 'Caso no encontrado')
    }
    if (resultado.tipo === 'errores') {
      return NextResponse.json(
        { error: 'Revisa los datos del caso', code: 'validacion', errores: resultado.errores },
        { status: 422, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    return NextResponse.json(
      { ok: true, casoId },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    console.error('PUT /api/casos/[id] error:', error)
    return errorJson(500, 'error_interno', 'Error interno al guardar el caso')
  }
}
