import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cobrarOperacionEnTransaccion, respuestaSinCreditos } from '@/lib/cobros'
import {
  comoPrealertaEditor,
  completarEtiquetas,
  crearCasoEnMotor,
  evaluarAccesoPrealerta,
  normalizarActos,
  normalizarEntradaCaso,
  registrarBitacoraCaso,
  sincronizarActos,
  usuarioIdDeHost,
  type PrealertaEditor,
} from '@/lib/casosEditor'
import { PRECIO_AUTOR_REGLA } from '@/lib/prealerts'
import { precioConvertirPrealerta } from '@/lib/precios'
import { leerSesion } from '@/lib/sesion'

class ErrorCobro extends Error {
  constructor(
    readonly creditos: number,
    readonly saldo: number,
  ) {
    super('creditos_insuficientes')
  }
}

class ErrorConflicto extends Error {}

function errorJson(status: number, code: string, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, code, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function prealertaRespuesta(prealerta: PrealertaEditor, casoId: number | null) {
  return {
    id: prealerta.id,
    status: prealerta.status,
    caso_id: casoId,
    origen: prealerta.origin,
  }
}

/**
 * `POST /api/casos` — crea un caso `sivel2_gen` desde una prealerta/alertar
 * (R-#93). Requiere sesión de sitio SIWE.
 *
 * - Comprador con prealerta `reserved` propia y vigente: crea el caso, enlaza
 *   `pre_alert.caso_id`, cobra la conversión una sola vez y pasa la prealerta a
 *   `converted` (alerta en revisión).
 * - Documentador con prealerta/alerta adquirida (`origin='documenter'`,
 *   `publisher_wallet` propio): crea el caso, enlaza y pasa a `paid` (pre-caso)
 *   sin publicar.
 */
export async function POST(req: NextRequest) {
  const sesion = leerSesion(req)
  if (!sesion) return errorJson(401, 'sin_sesion', 'Conecta tu billetera e inicia sesión')
  const wallet = sesion.wallet

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return errorJson(400, 'json_invalido', 'El cuerpo no es JSON')
  }

  const prealertaId = Number(body.prealertaId ?? body.pre_alert_id)
  if (!Number.isInteger(prealertaId) || prealertaId <= 0) {
    return errorJson(400, 'prealerta_invalida', 'Falta la prealerta que origina el caso')
  }

  const entradaBase = normalizarEntradaCaso(body.caso ?? body.datos ?? body)
  if (!entradaBase) return errorJson(400, 'caso_invalido', 'Faltan los datos del caso')

  const actosNormalizados = normalizarActos(body.actos)
  if (!actosNormalizados.ok) {
    return NextResponse.json(
      { error: 'Revisa los actos del caso', code: 'validacion', errores: { actos: actosNormalizados.errores } },
      { status: 422, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  try {
    const db = newKyselyPostgresql()
    const resultado = await db.transaction().execute(async (trx) => {
      const fila = await trx
        .selectFrom('pre_alert')
        .selectAll()
        .where('id', '=', prealertaId)
        .forUpdate()
        .executeTakeFirst()
      if (!fila) return { tipo: 'no_encontrada' as const }

      const prealertaTx = comoPrealertaEditor(fila)
      const acceso = evaluarAccesoPrealerta(prealertaTx, wallet)
      if (!acceso.ok) return { tipo: 'acceso' as const, acceso }
      if (acceso.yaCreado) {
        return { tipo: 'ya_creado' as const, prealerta: prealertaTx }
      }

      const usuarioId = await usuarioIdDeHost(trx)
      const entrada = completarEtiquetas(entradaBase, usuarioId)
      const guardado = await crearCasoEnMotor(trx, entrada, usuarioId)
      if (!guardado.ok) return { tipo: 'errores' as const, errores: guardado.errores }
      const casoId = guardado.id

      await sincronizarActos(trx, casoId, actosNormalizados.actos ?? [])

      let creditosCobrados = 0
      if (acceso.modo === 'comprador') {
        const origen =
          fila.price_rule === PRECIO_AUTOR_REGLA ? 'borrador' : 'mercado'
        const precio = precioConvertirPrealerta(origen)
        creditosCobrados = precio.creditos
        const cobro = await cobrarOperacionEnTransaccion(trx, {
          wallet,
          creditos: precio.creditos,
          motivo: 'prealerta',
          referencia: `prealerta:convertir:${prealertaId}`,
          regla: precio.regla,
        })
        if (!cobro.ok) {
          throw new ErrorCobro(precio.creditos, cobro.saldo)
        }
      }

      const estadoEsperado = prealertaTx.status
      const nuevoEstado =
        acceso.modo === 'comprador'
          ? 'converted'
          : acceso.modo === 'documenter'
            ? 'paid'
            : estadoEsperado === 'reserved'
              ? 'converted'
              : 'paid'
      const cambios: Record<string, unknown> = {
        caso_id: casoId,
        status: nuevoEstado,
        updated_at: new Date(),
      }
      if (acceso.modo === 'comprador') {
        cambios.converted_at = new Date()
        if (typeof body.citizen_notes === 'string') {
          cambios.citizen_notes = body.citizen_notes.slice(0, 5000)
        }
      }
      const actualizada = await trx
        .updateTable('pre_alert')
        .set(cambios as any)
        .where('id', '=', prealertaId)
        .where('caso_id', 'is', null)
        .where('status', '=', estadoEsperado)
        .returning(['id', 'status', 'caso_id', 'origin'])
        .executeTakeFirst()
      if (!actualizada) throw new ErrorConflicto('prealerta_cambio')

      await registrarBitacoraCaso(trx, {
        casoId,
        prealertaId,
        usuarioId,
        wallet,
        operacion: 'crear',
        url: req.nextUrl?.pathname ?? '/api/casos',
        ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      })

      return {
        tipo: 'ok' as const,
        casoId,
        creditosCobrados,
        modo: acceso.modo,
        prealerta: {
          ...prealertaTx,
          status: String(actualizada.status),
          caso_id: actualizada.caso_id == null ? null : Number(actualizada.caso_id),
        },
      }
    })

    if (resultado.tipo === 'no_encontrada') {
      return errorJson(404, 'prealerta_no_encontrada', 'La prealerta no existe')
    }
    if (resultado.tipo === 'acceso') {
      const acceso = resultado.acceso
      if (!acceso.ok) {
        return errorJson(acceso.status, acceso.code, acceso.error)
      }
    }
    if (resultado.tipo === 'ya_creado' && resultado.prealerta) {
      return NextResponse.json(
        {
          ok: true,
          casoId: resultado.prealerta.caso_id,
          prealerta: prealertaRespuesta(resultado.prealerta, resultado.prealerta.caso_id),
          ya_creado: true,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    if (resultado.tipo === 'errores') {
      return NextResponse.json(
        { error: 'Revisa los datos del caso', code: 'validacion', errores: resultado.errores },
        { status: 422, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    if (resultado.tipo === 'ok') {
      return NextResponse.json(
        {
          ok: true,
          casoId: resultado.casoId,
          modo: resultado.modo,
          creditos_cobrados: resultado.creditosCobrados,
          prealerta: prealertaRespuesta(resultado.prealerta, resultado.casoId),
          editor_url: `/casos/${resultado.casoId}/editar`,
        },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    return errorJson(500, 'error_interno', 'No se pudo crear el caso')
  } catch (error) {
    if (error instanceof ErrorCobro) {
      return NextResponse.json(
        {
          ...respuestaSinCreditos('creditos_insuficientes', error.creditos, error.saldo),
          error: `Necesitas ${error.creditos} créditos para convertir esta prealerta en alerta`,
        },
        { status: 402, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    if (error instanceof ErrorConflicto) {
      return errorJson(409, 'estado_invalido', 'La prealerta cambió de estado; recarga antes de guardar')
    }
    console.error('POST /api/casos error:', error)
    return errorJson(500, 'error_interno', 'Error interno al crear el caso')
  }
}
