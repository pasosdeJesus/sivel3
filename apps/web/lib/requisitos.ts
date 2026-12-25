// Matriz de requisitos por acción (https://gitlab.com/pasosdeJesus/m/-/work_items/78 §2.5).
//
// Cada acción declara qué identidad necesita: `none`, `wallet`, `documenter` o
// `claim:<nombre>`. La guarda real vive aquí, en el servidor; la UI sólo explica el faltante.
// Los códigos son estables porque los consume el navegador: `missing_wallet`,
// `missing_claim:<nombre>`, `claims_stale` y `no_documenter`.
//
// Migración sin cambiar la población (decisión 2026-12-13): el requisito de reclamo que
// sivel3 aplica hoy es `claim:passport_consistent` (comprar una prealerta y comprar
// créditos). Con sesión y reclamos vigentes se aplica el token; sin sesión se consulta el
// canal viejo (`GET /api/verify`), que sólo puede confirmar. Como ese canal colapsa «no
// verificado» y «no se pudo comprobar» en el mismo `false`, las acciones con reclamo
// fallan cerrado con `403 claims_stale` salvo que la matriz declare `alNoSaber: 'degradar'`
// (hoy ninguna entrada de `MATRIZ` lo hace).
import { NextResponse, type NextRequest } from 'next/server'
import type { ClaimName } from '@pasosdejesus/m/auth'

import { pasaporteConsistente } from '@/lib/claims'
import { isDocumenterWallet } from '@/lib/documenter'
import { verificarEnLearnTg } from '@/lib/learnTgPartner'
import {
  asegurarReclamos,
  leerSesion,
  reclamosFrescos,
  reclamosVigentes,
  type DatosSesion,
} from '@/lib/sesion'

export type Requisito = 'none' | 'wallet' | 'documenter' | `claim:${ClaimName}`

export type Accion =
  | 'casos:mapa'
  | 'casos:detalle'
  | 'casos:estructurado'
  | 'casos:exportar'
  | 'prealerta:listar'
  | 'prealerta:comprar'
  | 'prealerta:convertir'
  | 'prealerta:publicar'
  | 'prealerta:despublicar'
  | 'prealerta:revisar'
  | 'prealerta:calificar'
  | 'prealerta:tomar'
  | 'propuesta:crear'
  | 'creditos:comprar'
  | 'documenter:acreditar'

export interface EntradaMatriz {
  readonly requisitos: readonly Requisito[]
  /**
   * Qué hacer cuando un `claim:*` no se puede resolver con certeza: `degradar` deja pasar
   * (se registra) y `cerrar` responde `403`. Por omisión `cerrar`.
   */
  readonly alNoSaber?: 'degradar' | 'cerrar'
}

export const MATRIZ: Record<Accion, EntradaMatriz> = {
  'casos:mapa': { requisitos: ['none'] },
  'casos:detalle': { requisitos: ['wallet'] },
  'casos:estructurado': { requisitos: ['wallet'] },
  'casos:exportar': { requisitos: ['wallet'] },
  'prealerta:listar': { requisitos: ['none'] },
  'prealerta:comprar': {
    requisitos: ['wallet', 'claim:passport_consistent'],
  },
  'prealerta:convertir': { requisitos: ['wallet'] },
  'prealerta:publicar': { requisitos: ['documenter'] },
  'prealerta:despublicar': { requisitos: ['documenter'] },
  'prealerta:revisar': { requisitos: ['documenter'] },
  'prealerta:calificar': { requisitos: ['documenter'] },
  'prealerta:tomar': { requisitos: ['documenter'] },
  'propuesta:crear': { requisitos: ['wallet'] },
  'creditos:comprar': {
    requisitos: ['wallet', 'claim:passport_consistent'],
  },
  'documenter:acreditar': {
    requisitos: ['wallet', 'claim:passport_consistent'],
  },
}

export function requisitosDe(accion: Accion): readonly Requisito[] {
  return MATRIZ[accion].requisitos
}

/** Código estable que ve el navegador cuando falta un requisito. */
export function codigoDeFalta(requisito: Requisito): string {
  if (requisito === 'wallet') return 'missing_wallet'
  if (requisito === 'documenter') return 'no_documenter'
  if (requisito === 'none') return 'none'
  return `missing_claim:${requisito.slice('claim:'.length)}`
}

function mensajeDeFalta(codigo: string): string {
  if (codigo === 'missing_wallet') return 'A wallet is required for this action'
  if (codigo === 'no_documenter') return 'This wallet is not a documenter'
  if (codigo === 'claims_stale') {
    return 'We could not confirm your learn.tg verification. Sign in again or complete your profile on learn.tg'
  }
  const claim = codigo.slice('missing_claim:'.length)
  return `Missing the ${claim} claim: complete your profile on learn.tg`
}

export interface OpcionesGuardia {
  /** Billetera ya probada por firma o por el cuerpo de la petición. */
  wallet?: string | null
  /** ¿Ya se comprobó que es documentadora? Evita repetir la consulta. */
  documenter?: boolean
  /** Canal de respaldo para el pasaporte sin sesión; por omisión `GET /api/verify`. */
  pasaporte?: (wallet: string) => Promise<boolean>
  /** Sesión ya leída (pruebas); por omisión se lee de la petición. */
  sesion?: DatosSesion | null
}

export type ResultadoGuardia =
  | { ok: true; wallet: string | null; sesion: DatosSesion | null; degradados: Requisito[] }
  | {
      ok: false
      status: number
      code: string
      requisito: Requisito
      respuesta: NextResponse
    }

function falta(
  status: number,
  requisito: Requisito,
  code?: string,
): Extract<ResultadoGuardia, { ok: false }> {
  const codigo = code ?? codigoDeFalta(requisito)
  return {
    ok: false,
    status,
    code: codigo,
    requisito,
    respuesta: NextResponse.json(
      { error: mensajeDeFalta(codigo), code: codigo },
      { status, headers: { 'Cache-Control': 'no-store' } },
    ),
  }
}

type Veredicto = 'si' | 'no' | 'desconocido'

function reclamoEnSesion(sesion: DatosSesion, nombre: ClaimName): Veredicto {
  if (nombre === 'passport_consistent' || nombre === 'id_verified') {
    return pasaporteConsistente(sesion.claims) ? 'si' : 'no'
  }
  return sesion.claims?.[nombre] === true ? 'si' : 'no'
}

/**
 * ¿Se puede afirmar el reclamo? `si` cuando alguien autorizado lo dijo, `no` cuando lo negó
 * con datos vigentes, `desconocido` cuando no hay con qué decidir.
 */
async function veredictoDeReclamo(
  nombre: ClaimName,
  wallet: string | null,
  sesion: DatosSesion | null,
  opciones: OpcionesGuardia,
): Promise<Veredicto> {
  if (!wallet) return 'desconocido'

  if (sesion && sesion.wallet === wallet) {
    let actual = sesion
    if (!reclamosFrescos(actual)) {
      try {
        actual = await asegurarReclamos(actual)
      } catch {
        // Sin emisor se conserva lo último bueno (gracia); si ya venció, sigue desconocido.
      }
    }
    if (reclamosVigentes(actual)) return reclamoEnSesion(actual, nombre)
  }

  // Canal viejo: sólo sabe confirmar el pasaporte, nunca negarlo con certeza.
  if (nombre === 'passport_consistent' || nombre === 'id_verified') {
    const consultar = opciones.pasaporte ?? verificarEnLearnTg
    try {
      if (await consultar(wallet)) return 'si'
    } catch {
      // Falla cerrada del canal: para la guarda es «no se pudo comprobar».
    }
  }
  return 'desconocido'
}

/**
 * Aplica la matriz a una petición. Devuelve la billetera efectiva (la que se probó) o una
 * respuesta lista con el código estable del requisito que faltó.
 */
export async function exigirRequisito(
  req: NextRequest,
  accion: Accion,
  opciones: OpcionesGuardia = {},
): Promise<ResultadoGuardia> {
  const entrada = MATRIZ[accion]
  const sesion = opciones.sesion !== undefined ? opciones.sesion : leerSesion(req)
  const wallet = (opciones.wallet ?? sesion?.wallet ?? null)?.toLowerCase() || null
  const alNoSaber = entrada.alNoSaber ?? 'cerrar'
  const degradados: Requisito[] = []

  for (const requisito of entrada.requisitos) {
    if (requisito === 'none') continue

    if (requisito === 'wallet') {
      if (!wallet) return falta(401, requisito)
      continue
    }

    if (requisito === 'documenter') {
      const esDocumentadora = opciones.documenter ?? isDocumenterWallet(wallet)
      if (!esDocumentadora) return falta(403, requisito)
      continue
    }

    const nombre = requisito.slice('claim:'.length) as ClaimName
    const veredicto = await veredictoDeReclamo(nombre, wallet, sesion, opciones)
    if (veredicto === 'si') continue
    // Un «no» sólo sale de datos vigentes (token o canal autorizado): es definitivo.
    if (veredicto === 'no') return falta(403, requisito)
    if (alNoSaber === 'degradar') {
      console.warn(
        `[requisitos] ${accion}: ${requisito} sin resolver para ${wallet ?? 'anónimo'}; se deja pasar`,
      )
      degradados.push(requisito)
      continue
    }
    return falta(403, requisito, 'claims_stale')
  }

  return { ok: true, wallet, sesion, degradados }
}
