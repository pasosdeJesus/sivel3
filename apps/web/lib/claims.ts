// Reclamos de learn.tg para sivel3 (m/REQ/78 P1, learn.tg R-#313).
//
// El emisor es learn.tg: sivel3 pide un token de corta vida **servidor a servidor**,
// firmando la petición como socio, y lo verifica **offline** con su propio secreto
// (HS256, un secreto por sitio). El token trae la cuenta (`sub`, opaca y pairwise por
// sitio), la billetera como atributo, la época de revocación y unos pocos booleanos;
// nunca datos personales. La banda de ingreso también viaja (`gni_band` +
// `band_cuts_version`), pero el precio de los créditos se calcula con el **promedio** de
// la banda que publica `GET /api/verify`, así que ese endpoint sigue siendo la fuente de
// precio (ver `lib/precios.ts`).
//
// `iss` identifica la **instancia** que firmó (desarrollo `https://learn.tg:9001`,
// producción `https://learn.tg`); `emisorEsperado()` lo toma de `LEARNTG_ISSUER`, luego de
// `CLAIMS_ISSUER` y, si ninguno está definido, de la base de la API, que es la misma
// instancia. Siempre se compara: un `iss` de otro entorno da `bad-issuer` y no se acepta.
//
// El verificador vive en `@pasosdejesus/m` (`auth`, desde m 0.46.0; 0.46.1 ya conoce
// `passport_consistent`): aquí no se reimplementa criptografía. Sin `CLAIMS_SECRET_SIVEL3`
// o sin llave de socio el módulo falla cerrado y no inventa identidad.
import { verifyClaims, hasClaim, type ClaimName, type ClaimToken } from '@pasosdejesus/m/auth'

import { llaveDeSocio, mensajeDeVerificacion, urlDeLearnTg } from '@/lib/learnTgPartner'

/** Audiencia de sivel3 en el emisor de learn.tg. */
export const AUDIENCIA = 'sivel3'

const TIMEOUT_MS = Number(process.env.LEARNTG_TIMEOUT_MS || 5_000)

export function secretoDeReclamos(): string | null {
  const valor = process.env.CLAIMS_SECRET_SIVEL3
  return valor && valor.length >= 32 ? valor : null
}

/**
 * `iss` que debe traer el token: identifica la **instancia** de learn.tg que firmó, no la
 * plataforma, así que cada entorno usa el suyo (`https://learn.tg:9001` en desarrollo,
 * `https://learn.tg` en producción). Se lee de `LEARNTG_ISSUER` (nombre recomendado por
 * learn.tg R-#313) y, si no está, de `CLAIMS_ISSUER` (el nombre que usa el propio emisor);
 * sin ninguna de las dos se usa la base de la API, que es la misma instancia y evita
 * fijar un valor equivocado cuando se cambia de entorno.
 */
export function emisorEsperado(): string {
  const explicito = (process.env.LEARNTG_ISSUER || process.env.CLAIMS_ISSUER || '').trim()
  return explicito || urlDeLearnTg()
}

export interface ReclamosDeWallet {
  ok: boolean
  motivo?: 'sin_secreto' | 'sin_llave' | 'sin_token' | 'token_invalido' | 'error_emisor'
  /** Por qué el verificador rechazó el token (`bad-issuer`, `bad-signature`, …). */
  detalle?: string
  /** Cuenta opaca y pairwise de sivel3; nunca el correo ni el nombre. */
  sub?: string
  wallet?: string
  epoch?: number
  reclamos?: Partial<Record<ClaimName, boolean>>
  banda?: number | null
  bandCutsVersion?: number | null
}

/**
 * Pide a learn.tg el token de reclamos de una billetera y lo verifica offline.
 * `consultar` se inyecta sólo en pruebas.
 */
export async function reclamosDeWallet(
  wallet: string,
  consultar: (url: string, init: RequestInit) => Promise<Response> = (url, init) =>
    fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' }),
  ahora: Date = new Date(),
): Promise<ReclamosDeWallet> {
  const secreto = secretoDeReclamos()
  if (!secreto) return { ok: false, motivo: 'sin_secreto' }

  const llave = llaveDeSocio()
  if (!llave) return { ok: false, motivo: 'sin_llave' }

  const direccion = wallet.toLowerCase()
  const timestamp = Math.floor(ahora.getTime() / 1000)
  let firma: string
  try {
    firma = await llave.cuenta.signMessage({
      message: mensajeDeVerificacion(direccion, timestamp),
    })
  } catch (error) {
    console.error('[learn.tg] no se pudo firmar la petición de reclamos:', error)
    return { ok: false, motivo: 'sin_llave' }
  }

  let token: string
  try {
    const respuesta = await consultar(`${urlDeLearnTg()}/api/claims`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-partner-timestamp': String(timestamp),
        'x-partner-signature': firma,
      },
      body: JSON.stringify({ aud: AUDIENCIA, wallet: direccion }),
    })
    if (!respuesta.ok) {
      console.warn(`[learn.tg] /api/claims respondió ${respuesta.status}`)
      return { ok: false, motivo: 'error_emisor' }
    }
    const cuerpo = (await respuesta.json()) as { token?: unknown }
    if (typeof cuerpo?.token !== 'string' || cuerpo.token.length === 0) {
      return { ok: false, motivo: 'sin_token' }
    }
    token = cuerpo.token
  } catch (error) {
    console.error('[learn.tg] la petición de reclamos falló:', error)
    return { ok: false, motivo: 'error_emisor' }
  }

  const verificado = await verifyClaims(token, {
    audience: AUDIENCIA,
    secret: secreto,
    issuer: emisorEsperado(),
    leewaySeconds: 30,
    now: ahora,
  })
  if (!verificado.ok) {
    // El motivo del verificador se devuelve para operación (nunca incluye el token):
    // `bad-issuer` apunta a LEARNTG_ISSUER/CLAIMS_ISSUER, `bad-signature` al secreto.
    console.warn(`[learn.tg] token de reclamos rechazado: ${verificado.reason}`)
    return { ok: false, motivo: 'token_invalido', detalle: verificado.reason }
  }

  return reclamosDeToken(verificado.token)
}

/**
 * Nombre del reclamo de pasaporte, en orden de preferencia. learn.tg emite los dos,
 * `passport_consistent` y su alias `id_verified`; desde `m` 0.46.1 ambos están en
 * `KNOWN_CLAIMS`. El orden mantiene vivo un token de un emisor que todavía sólo mande el
 * alias y no hay que tocar nada el día que deje de emitirlo.
 */
export const RECLAMO_PASAPORTE = ['passport_consistent', 'id_verified'] as const

/**
 * ¿El pasaporte es consistente con el perfil? Acepta cualquiera de los dos nombres, así
 * que funciona con `m` 0.46.0 (sólo alias) y con 0.46.1 o superior (nombre nuevo).
 */
export function pasaporteConsistente(
  reclamos: Partial<Record<string, boolean>> | null | undefined,
): boolean {
  if (!reclamos) return false
  return RECLAMO_PASAPORTE.some((nombre) => reclamos[nombre] === true)
}

/** Proyección de un token ya verificado a lo que sivel3 conserva. */
export function reclamosDeToken(token: ClaimToken): ReclamosDeWallet {
  return {
    ok: true,
    sub: token.sub,
    wallet: token.wallet?.toLowerCase(),
    epoch: token.epoch,
    reclamos: token.claims,
    banda: typeof token.gni_band === 'number' ? token.gni_band : null,
    bandCutsVersion: token.band_cuts_version ?? null,
  }
}

/** ¿El token verificado trae el reclamo en verdadero? Ausente no es verdadero. */
export function tieneReclamo(token: ClaimToken, nombre: ClaimName): boolean {
  return hasClaim(token, nombre)
}
