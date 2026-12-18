import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import path from 'node:path'

/**
 * Cifrado en reposo de notas aportadas por ciudadanos con XChaCha20-Poly1305
 * (libsodium del sistema vía addon N-API, nonce de 24 bytes).
 *
 * La llave se configura sólo en el servidor en `SIVEL3_NOTES_KEY` (32 bytes en
 * base64 o 64 caracteres hexadecimales). Sin llave o sin el addon el sitio falla
 * cerrado: no guarda notas en texto plano ni continúa una propuesta por notas.
 */
const VERSION_LLAVE = 1
const BYTES_IV = 24
const BYTES_TAG = 16
export const NOTAS_KEY_ENV = 'SIVEL3_NOTES_KEY'

export interface NotaCifrada {
  ciphertext: string
  iv: string
  auth_tag: string
  key_version: number
}

export class NotaCiudadanaError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotaCiudadanaError'
  }
}

interface SodiumXchachaAddon {
  encrypt(plaintext: Buffer, key: Buffer, nonce: Buffer): Buffer
  decrypt(ciphertext: Buffer, key: Buffer, nonce: Buffer): Buffer
}

let addon: SodiumXchachaAddon | null = null

function cargarAddon(): SodiumXchachaAddon {
  if (addon) return addon
  const ruta = path.resolve(process.cwd(), 'native', 'sodium_xchacha.node')
  const require = createRequire(import.meta.url)
  try {
    const mod = require(ruta) as Partial<SodiumXchachaAddon>
    if (typeof mod.encrypt !== 'function' || typeof mod.decrypt !== 'function') {
      throw new NotaCiudadanaError(`El addon de adJ (${ruta}) no expone encrypt/decrypt`)
    }
    addon = mod as SodiumXchachaAddon
    return addon
  } catch (error) {
    if (error instanceof NotaCiudadanaError) throw error
    const detalle = error instanceof Error ? `: ${error.message}` : ''
    throw new NotaCiudadanaError(`No se pudo cargar el addon libsodium de adJ (${ruta})${detalle}`)
  }
}

function leerLlave(): Buffer {
  const cruda = (process.env[NOTAS_KEY_ENV] || '').trim()
  if (!cruda) throw new NotaCiudadanaError(`${NOTAS_KEY_ENV} no está configurada`)
  const llave = /^[0-9a-fA-F]{64}$/.test(cruda)
    ? Buffer.from(cruda, 'hex')
    : Buffer.from(cruda, 'base64')
  if (llave.length !== 32) {
    throw new NotaCiudadanaError(`${NOTAS_KEY_ENV} debe tener 32 bytes (base64 o hex)`)
  }
  return llave
}

/** `true` si hay llave válida y el addon libsodium XChaCha20-Poly1305 disponible. */
export function notasCifradasConfiguradas(): boolean {
  try {
    leerLlave()
    cargarAddon()
    return true
  } catch {
    return false
  }
}

/** Cifra una nota y devuelve las partes que se guardan en `pre_alert_note`. */
export function cifrarNota(texto: string): NotaCifrada {
  const llave = leerLlave()
  const crypto = cargarAddon()
  const iv = randomBytes(BYTES_IV)
  const combinado = crypto.encrypt(Buffer.from(texto, 'utf8'), llave, iv)
  const ciphertext = combinado.subarray(0, combinado.length - BYTES_TAG)
  const tag = combinado.subarray(combinado.length - BYTES_TAG)
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    auth_tag: tag.toString('base64'),
    key_version: VERSION_LLAVE,
  }
}

/** Descifra una fila de `pre_alert_note`; falla si la llave o la etiqueta no coinciden. */
export function descifrarNota(fila: {
  ciphertext: string
  iv: string
  auth_tag: string
  key_version?: number
}): string {
  if ((fila.key_version ?? VERSION_LLAVE) !== VERSION_LLAVE) {
    throw new NotaCiudadanaError(`Versión de llave no soportada: ${fila.key_version}`)
  }
  const llave = leerLlave()
  const crypto = cargarAddon()
  const iv = Buffer.from(fila.iv, 'base64')
  const tag = Buffer.from(fila.auth_tag, 'base64')
  if (iv.length !== BYTES_IV) throw new NotaCiudadanaError('IV inválido')
  if (tag.length !== BYTES_TAG) throw new NotaCiudadanaError('Etiqueta de autenticación inválida')
  const ciphertext = Buffer.from(fila.ciphertext, 'base64')
  try {
    return crypto.decrypt(Buffer.concat([ciphertext, tag]), llave, iv).toString('utf8')
  } catch {
    throw new NotaCiudadanaError('No se pudo descifrar la nota (llave o etiqueta inválida)')
  }
}
