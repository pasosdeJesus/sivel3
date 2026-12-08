import { ACTION_WINDOW_SECONDS } from '@pasosdejesus/m/auth/action'
import { createSignedCookie, readSignedCookie } from '@pasosdejesus/m/auth/cookie'

// Pase de cuota de billetera (R-#22 P1). No es una sesión ni una cuenta: es una cookie
// firmada con `{wallet}` y su expiración, que permite al servidor contar la cuota por
// billetera en vez de por IP. Se emite tras un `personal_sign` de una sola vez.
//
// Firma con `SIVEL3_PASS_SECRET`; si no está, con la llave del canal del asistente
// (ambas son secretos del servidor y nunca llegan al navegador). El sobre y la
// verificación viven en `@pasosdejesus/m/auth/cookie` (https://gitlab.com/pasosDeJesus/m/-/work_items/82).

export const COOKIE_PASE = 'sivel3_pase'
export const DURACION_PASE_S = 12 * 60 * 60
/** Ventana del `personal_sign` que emite el pase. */
export const VENTANA_FIRMA_PASE_S = ACTION_WINDOW_SECONDS

function secreto(): string | null {
  const valor = process.env.SIVEL3_PASS_SECRET || process.env.SIVEL3_MESSAGES_PRIVATE_KEY
  return valor && valor.length >= 32 ? valor : null
}

export function mensajePase(address: string, timestamp: number): string {
  return `pase:${address.toLowerCase()}:${timestamp}`
}

/** @deprecated el sobre lo define `auth/cookie`; se conserva el tipo por compatibilidad. */
export interface Pase {
  wallet: string
  expira: number
}

export function crearPase(wallet: string, ahora = Date.now()): { valor: string; maxAge: number } | null {
  const cookie = createSignedCookie({
    secret: secreto() ?? '',
    ttlSeconds: DURACION_PASE_S,
    data: { wallet: wallet.toLowerCase() },
    now: ahora,
  })
  return cookie ? { valor: cookie.value, maxAge: cookie.maxAge } : null
}

/**
 * Billetera del pase válido, o `null` (cookie ausente, manipulada o vencida).
 * Acepta un `Request` cualquiera: `cookies` sólo existe en `NextRequest`, y así las
 * pruebas y los handlers que reciben un `Request` pelado no revientan.
 */
export function leerPase(req: Request, ahora = Date.now()): string | null {
  const cookies = (req as { cookies?: { get?: (nombre: string) => { value: string } | undefined } })
    .cookies
  const valor = cookies?.get?.(COOKIE_PASE)?.value
  if (!valor) return null
  const data = readSignedCookie<{ wallet?: unknown }>({
    secret: secreto() ?? '',
    value: valor,
    now: ahora,
  })
  if (!data || typeof data.wallet !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(data.wallet)) {
    return null
  }
  return data.wallet.toLowerCase()
}
