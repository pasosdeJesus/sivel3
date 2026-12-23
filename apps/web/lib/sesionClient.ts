'use client'

// Cliente de la sesión de sitio (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2).
//
// El navegador firma **una vez** un mensaje SIWE (EIP-4361) y el servidor emite la cookie
// firmada `sivel3_sesion`; desde ahí no se vuelve a pedir `personal_sign` al navegar. La
// cookie es HttpOnly: este módulo nunca la lee, sólo pregunta por el estado.
//
// El mensaje se construye con `buildSiweMessage` de `@pasosdejesus/m/auth/siwe`, el mismo
// que verifica el servidor, para que el texto sea idéntico byte a byte. El `nonce` lo emite
// `GET /api/session?nonce=1` y es de un solo uso.
import { buildSiweMessage } from '@pasosdejesus/m/auth/siwe'

export interface Eip1193Like {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>
}

export interface EstadoSesion {
  autenticado: boolean
  wallet: string | null
  operador?: boolean
  sub?: string | null
  epoch?: number | null
  claims?: Partial<Record<string, boolean>> | null
  gniBand?: number | null
  claimsAt?: number | null
}

/** Por qué no se pudo entrar; la UI lo traduce, no lo muestra crudo. */
export type MotivoFallo =
  | 'sin_proveedor'
  | 'rechazada'
  | 'sin_nonce'
  | 'no_verificada'
  | 'sin_secreto'
  | 'red'

export type ResultadoEntrada =
  | { ok: true; sesion: EstadoSesion }
  | { ok: false; motivo: MotivoFallo; code?: string; status?: number }

export const SESION_ANONIMA: EstadoSesion = { autenticado: false, wallet: null, operador: false }

function normalizar(datos: Record<string, unknown>): EstadoSesion {
  return {
    autenticado: !!datos.autenticado,
    wallet: typeof datos.wallet === 'string' ? datos.wallet.toLowerCase() : null,
    operador: datos.operador === true,
    sub: (datos.sub as string | null) ?? null,
    epoch: (datos.epoch as number | null) ?? null,
    claims: (datos.claims as Partial<Record<string, boolean>> | null) ?? null,
    gniBand: (datos.gniBand as number | null) ?? null,
    claimsAt: (datos.claimsAt as number | null) ?? null,
  }
}

/** Estado actual de la sesión; anónima si no hay cookie, secreto o red. */
export async function estadoSesion(): Promise<EstadoSesion> {
  try {
    const respuesta = await fetch('/api/session', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
    if (!respuesta.ok) return { ...SESION_ANONIMA }
    return normalizar((await respuesta.json()) as Record<string, unknown>)
  } catch {
    return { ...SESION_ANONIMA }
  }
}

/**
 * Entra con la billetera: pide el nonce, firma el mensaje SIWE con el proveedor efectivo
 * (in-app o externo, no importa cuál) y lo envía al servidor, que responde con la cookie.
 */
export async function entrarConBilletera(opciones: {
  provider: Eip1193Like | null
  address: string
  origin?: string
}): Promise<ResultadoEntrada> {
  const { provider, address } = opciones
  if (!provider) return { ok: false, motivo: 'sin_proveedor' }

  const origen =
    opciones.origin ?? (typeof window !== 'undefined' ? window.location.origin : '')

  let nonce: string
  let domain: string
  let chainId: number
  try {
    const respuesta = await fetch('/api/session?nonce=1', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
    if (!respuesta.ok) return { ok: false, motivo: 'sin_nonce', status: respuesta.status }
    const datos = (await respuesta.json()) as { nonce?: string; domain?: string; chainId?: number }
    if (!datos.nonce || !datos.domain || !datos.chainId) {
      return { ok: false, motivo: 'sin_nonce', status: respuesta.status }
    }
    nonce = datos.nonce
    domain = datos.domain
    chainId = datos.chainId
  } catch {
    return { ok: false, motivo: 'red' }
  }

  const message = buildSiweMessage({
    domain,
    address,
    uri: origen,
    chainId,
    nonce,
    issuedAt: new Date().toISOString(),
  })

  let signature: string
  try {
    signature = (await provider.request({
      method: 'personal_sign',
      params: [message, address],
    })) as string
  } catch {
    return { ok: false, motivo: 'rechazada' }
  }

  let respuesta: Response
  try {
    respuesta = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ message, signature }),
    })
  } catch {
    return { ok: false, motivo: 'red' }
  }

  const cuerpo = (await respuesta.json().catch(() => ({}))) as Record<string, unknown>
  if (respuesta.status === 503) {
    return { ok: false, motivo: 'sin_secreto', code: String(cuerpo.code ?? ''), status: 503 }
  }
  if (!respuesta.ok) {
    return {
      ok: false,
      motivo: 'no_verificada',
      code: String(cuerpo.code ?? ''),
      status: respuesta.status,
    }
  }
  return { ok: true, sesion: normalizar(cuerpo) }
}

/** Cierra la sesión en el servidor (borra la cookie). */
export async function salirDeSesion(): Promise<{ ok: boolean }> {
  try {
    const respuesta = await fetch('/api/session', {
      method: 'DELETE',
      credentials: 'same-origin',
    })
    return { ok: respuesta.ok }
  } catch {
    return { ok: false }
  }
}
