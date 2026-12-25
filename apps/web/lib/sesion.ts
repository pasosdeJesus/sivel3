// Sesión de sitio de sivel3 (m/REQ/82 §4.2 «sivel3»: la razón de la sesión).
//
// El navegador firma **una vez** un mensaje SIWE y el servidor emite su cookie firmada
// (`auth/siwe` + `auth/cookie` de `@pasosdejesus/m`): HttpOnly, Secure, SameSite=Lax, 12 h
// con renovación. La cookie guarda la billetera, la cuenta opaca (`sub`), la época de
// revocación (`epoch`), los reclamos booleanos, la banda de ingreso y `claimsAt`; **nunca**
// PII ni el token del emisor.
//
// Los reclamos viven 5 minutos. Pasado ese plazo se refrescan contra learn.tg; si el emisor
// no responde se conserva lo último bueno hasta 24 h (ventana de gracia, m/REQ/78 §2.3) y,
// pasada la gracia, lo público y lo que sólo pide billetera siguen funcionando mientras
// `claim:*` falla cerrado.
import { createSignedCookie, readSignedCookie } from '@pasosdejesus/m/auth/cookie'
import type { ClaimName } from '@pasosdejesus/m/auth'
import type { NextRequest } from 'next/server'

import { reclamosDeWallet } from '@/lib/claims'

export const COOKIE_SESION = 'sivel3_sesion'
/** Vida de la cookie de sesión. */
export const DURACION_SESION_S = 12 * 60 * 60
/** Vida del token de reclamos emitido por learn.tg. */
export const VIDA_RECLAMOS_MS = 5 * 60 * 1000
/** Gracia con la que se conservan los últimos reclamos buenos si el emisor no responde. */
export const GRACIA_RECLAMOS_MS = 24 * 60 * 60 * 1000

export type Reclamos = Partial<Record<ClaimName, boolean>>

export interface DatosSesion {
  wallet: string
  sub?: string | null
  epoch?: number | null
  claims?: Reclamos | null
  gniBand?: number | null
  bandCutsVersion?: number | null
  /** Momento (ms) en que se obtuvieron los reclamos; `null` si nunca se obtuvieron. */
  claimsAt?: number | null
}

/**
 * Secreto de la cookie: `SIVEL3_SESSION_SECRET` y, como respaldo **legado**, el viejo
 * `SIVEL3_PASS_SECRET` del pase de cuota (retirado el 2026-12-14; se conserva para no
 * romper un servidor que sólo tenga el nombre viejo). Menos de 32 caracteres no firma nada.
 */
export function secretoSesion(): string | null {
  for (const nombre of ['SIVEL3_SESSION_SECRET', 'SIVEL3_PASS_SECRET'] as const) {
    const valor = process.env[nombre]
    if (valor && valor.length >= 32) return valor
  }
  return null
}

export function cabeceraCookieSesion(valor: string, maxAge: number, secure = true): string {
  return [
    `${COOKIE_SESION}=${valor}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    ...(secure ? ['Secure'] : []),
    'SameSite=Lax',
  ].join('; ')
}

/** Crea la cookie firmada de sesión; `null` sin secreto usable. */
export function crearCookieSesion(
  datos: DatosSesion,
  ahora = Date.now(),
): { value: string; maxAge: number } | null {
  const secreto = secretoSesion()
  if (!secreto) return null
  return createSignedCookie({
    secret: secreto,
    ttlSeconds: DURACION_SESION_S,
    data: datos,
    now: ahora,
  })
}

/** Lee la sesión de la petición; `null` si no hay cookie válida o sin secreto. */
export function leerSesion(
  request: Pick<NextRequest, 'cookies'> | { cookies?: { get(nombre: string): { value: string } | undefined } },
  ahora = Date.now(),
): DatosSesion | null {
  const secreto = secretoSesion()
  if (!secreto) return null
  const valor = request.cookies?.get(COOKIE_SESION)?.value
  const datos = readSignedCookie<DatosSesion>({ secret: secreto, value: valor, now: ahora })
  if (!datos || typeof datos.wallet !== 'string') return null
  return { ...datos, wallet: datos.wallet.toLowerCase() }
}

/** ¿Los reclamos guardados sirven? Dentro de la vida del token o de la gracia. */
export function reclamosVigentes(sesion: DatosSesion | null, ahora = Date.now()): boolean {
  if (!sesion?.claims || !sesion.claimsAt) return false
  return ahora - sesion.claimsAt <= GRACIA_RECLAMOS_MS
}

/** ¿Los reclamos guardados siguen "frescos" (dentro de la vida del token)? */
export function reclamosFrescos(sesion: DatosSesion | null, ahora = Date.now()): boolean {
  if (!sesion?.claims || !sesion.claimsAt) return false
  return ahora - sesion.claimsAt <= VIDA_RECLAMOS_MS
}

/**
 * Refresca los reclamos si ya vencieron. Si el emisor no responde se conserva lo último
 * bueno (gracia); pasada la gracia los reclamos quedan nulos y `claim:*` falla cerrado.
 * Un `epoch` distinto del guardado reemplaza lo viejo (revocación global).
 */
export async function asegurarReclamos(
  sesion: DatosSesion,
  ahora = Date.now(),
  consultar?: (wallet: string) => Promise<Awaited<ReturnType<typeof reclamosDeWallet>>>,
): Promise<DatosSesion> {
  if (reclamosFrescos(sesion, ahora)) return sesion

  const pedir = consultar ?? ((wallet: string) => reclamosDeWallet(wallet))
  const reclamos = await pedir(sesion.wallet)
  if (reclamos.ok) {
    return {
      ...sesion,
      sub: reclamos.sub ?? sesion.sub ?? null,
      epoch: reclamos.epoch ?? null,
      claims: reclamos.reclamos ?? null,
      gniBand: reclamos.banda ?? sesion.gniBand ?? null,
      bandCutsVersion: reclamos.bandCutsVersion ?? sesion.bandCutsVersion ?? null,
      claimsAt: ahora,
    }
  }
  if (reclamosVigentes(sesion, ahora)) return sesion
  return { ...sesion, claims: null, claimsAt: null }
}

export type EstadoReclamo = 'si' | 'no' | 'stale'

/** Estado de un reclamo concreto: presente y verdadero, falso, o sin reclamos vigentes. */
export function estadoReclamo(
  sesion: DatosSesion | null,
  nombre: ClaimName,
  ahora = Date.now(),
): EstadoReclamo {
  if (!reclamosVigentes(sesion, ahora)) return 'stale'
  return sesion?.claims?.[nombre] === true ? 'si' : 'no'
}
