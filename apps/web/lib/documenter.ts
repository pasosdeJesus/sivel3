// Rol de documentador de sivel3 (R-#20, «Interfaz en sivel3»).
//
// Por ahora la lista vive en `DOCUMENTER_WALLETS`; el rol pasa a una tabla de la
// base (VISION.md §3.2, R-#52: se define en base de datos, no por SBT) y la
// variable queda como respaldo mientras esa tabla no exista.
import { ACTION_WINDOW_SECONDS, MemoryNonceStore } from '@pasosdejesus/m/auth/action'

export function isDocumenterWallet(wallet: string | null | undefined): boolean {
  if (!wallet) return false
  const permitidas = (process.env.DOCUMENTER_WALLETS || '')
    .split(',')
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean)
  return permitidas.includes(wallet.toLowerCase())
}

/** Ventana anti-repetición de las firmas del navegador (5 min). */
export const VENTANA_FIRMA_S = ACTION_WINDOW_SECONDS

/**
 * Días que una prealerta espera en el mercado antes de que un documentador pueda
 * tomarla sin pagarla. Mientras corre el plazo, el ciudadano tiene prioridad.
 */
export function diasParaTomar(): number {
  const valor = Number(process.env.PREALERT_TAKE_AFTER_DAYS ?? 30)
  if (!Number.isFinite(valor) || valor < 0) return 30
  return Math.floor(valor)
}

// Nonces vistos dentro de la ventana de firma: una acción firmada no se puede
// reenviar. Vive en memoria del proceso; con varias instancias sigue evitando la
// repetición accidental del navegador, no un atacante distribuido.
const noncesVistos = new MemoryNonceStore()

export function nonceNuevo(nonce: string, ahora = Date.now()): boolean {
  return noncesVistos.use(nonce, ahora + VENTANA_FIRMA_S * 1000, ahora)
}

export function olvidarNonces(): void {
  noncesVistos.clear()
}
