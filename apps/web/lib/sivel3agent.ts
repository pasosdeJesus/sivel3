// Cliente del asistente de documentación (R-#20).
//
// El canal es servidor a servidor: el navegador nunca llama al agente. El proxy
// de `app/api/asistente` verifica al documentador y luego firma aquí el mensaje
// canónico con la llave dedicada del canal. La llave on-chain (`PRIVATE_KEY`) no
// se usa: si se filtra este canal no se puede mover valor.

import { randomNonce, sha256Hex } from '@pasosdejesus/m/auth/action'
import { channelHeaders, channelMessage } from '@pasosdejesus/m/auth/channel'
import { privateKeyToAccount } from 'viem/accounts'

export { sha256Hex }

export const DOMINIO_AGENTE = 'sivel3agent:1'

/** Tope por omisión de una llamada al agente. Medido: una noticia de ~3.000
 * caracteres tardó 56 s con el motor real, así que 120 s deja margen. */
export const TIMEOUT_MS = Number(process.env.SIVEL3AGENT_TIMEOUT_MS || 120_000)

/**
 * Mensaje canónico del canal (`sivel3agent:1`), una línea por campo: dominio,
 * método, ruta con query, `sha256(cuerpo)`, timestamp ISO, nonce y usuario.
 * El agente verifica exactamente este orden.
 */
export function mensajeServicio(s: {
  metodo: string
  ruta: string
  cuerpo: string
  timestamp: string
  nonce: string
  usuario?: string
}): string {
  return channelMessage({
    domain: DOMINIO_AGENTE,
    method: s.metodo,
    path: s.ruta,
    body: s.cuerpo,
    timestamp: s.timestamp,
    nonce: s.nonce,
    user: s.usuario,
  })
}

export class AgenteNoConfigurado extends Error {
  constructor() {
    super('Falta SIVEL3AGENT_API_URL o SIVEL3_MESSAGES_PRIVATE_KEY')
    this.name = 'AgenteNoConfigurado'
  }
}

export interface RespuestaAgente {
  status: number
  contentType: string
  /** Cabeceras en minúsculas: el proxy reenvía `Retry-After` y `Location`. */
  headers: Record<string, string>
  body: string
}

export function agenteConfigurado(): boolean {
  return Boolean(process.env.SIVEL3AGENT_API_URL && process.env.SIVEL3_MESSAGES_PRIVATE_KEY)
}

/**
 * Firma y envía una petición al agente. `ruta` es la del agente (incluye
 * `/api/revision/...` y la query, sin el host). `cuerpo` se envía tal cual: el
 * hash del mensaje canónico y el cuerpo deben ser el mismo texto.
 */
export async function llamarAgente(opciones: {
  metodo: 'GET' | 'POST' | 'DELETE'
  ruta: string
  cuerpo?: string
  usuario: string
  timeoutMs?: number
}): Promise<RespuestaAgente> {
  const base = process.env.SIVEL3AGENT_API_URL
  const llave = process.env.SIVEL3_MESSAGES_PRIVATE_KEY
  if (!base || !llave) throw new AgenteNoConfigurado()

  const cuerpo = opciones.cuerpo ?? ''
  const timestamp = new Date().toISOString()
  const nonce = randomNonce()
  const mensaje = mensajeServicio({
    metodo: opciones.metodo,
    ruta: opciones.ruta,
    cuerpo,
    timestamp,
    nonce,
    usuario: opciones.usuario,
  })

  const cuenta = privateKeyToAccount(llave as `0x${string}`)
  const firma = await cuenta.signMessage({ message: mensaje })

  const respuesta = await fetch(`${base.replace(/\/$/, '')}${opciones.ruta}`, {
    method: opciones.metodo,
    headers: {
      Accept: 'application/json, application/xml;q=0.9, */*;q=0.1',
      ...(opciones.metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      ...channelHeaders({
        channel: 'Sivel3',
        address: cuenta.address,
        signature: firma,
        timestamp,
        nonce,
        user: opciones.usuario,
      }),
    },
    body: opciones.metodo === 'POST' ? cuerpo : undefined,
    signal: AbortSignal.timeout(opciones.timeoutMs ?? TIMEOUT_MS),
  })

  const texto = await respuesta.text()
  const cabeceras: Record<string, string> = {}
  respuesta.headers.forEach((valor, clave) => {
    cabeceras[clave.toLowerCase()] = valor
  })
  return {
    status: respuesta.status,
    contentType: respuesta.headers.get('content-type') || 'application/json',
    headers: cabeceras,
    body: texto,
  }
}

/** Traduce el fallo del agente a un `code` estable para la UI. */
export function codigoDeError(status: number, cuerpo: string): string {
  try {
    const datos = JSON.parse(cuerpo)
    if (datos && typeof datos.code === 'string') return datos.code
  } catch {
    /* no era JSON */
  }
  // Sin `code` en el cuerpo sólo se traducen los estados inequívocos; inventar
  // 409→duplicada o 422→texto_corto mostraba mensajes equivocados.
  if (status === 401 || status === 403) return 'no_documenter'
  if (status === 429) return 'cuota'
  if (status === 503) return 'agente_ocupado'
  if (status === 504) return 'agente_tiempo'
  if (status >= 500) return 'agente_caido'
  return 'error'
}
