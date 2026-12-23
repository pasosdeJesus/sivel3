import type { NextRequest } from 'next/server'

import { leerSesion } from '@/lib/sesion'

// Billeteras del operador (R-#40, R-#52). La lista vive en `OPERATOR_WALLETS`
// (separadas por coma) mientras no exista la tabla de roles en la base. La
// sesión de sitio (`sivel3_sesion`, SIWE) identifica la billetera; estas
// direcciones pueden leer las notificaciones con `recipient='operator'` y
// ejecutar las operaciones administrativas desde el frontend.
export function direccionesOperador(): string[] {
  return (process.env.OPERATOR_WALLETS || '')
    .split(',')
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean)
}

export function isOperatorWallet(wallet: string | null | undefined): boolean {
  if (!wallet) return false
  return direccionesOperador().includes(wallet.toLowerCase())
}

export function hayOperadoresConfigurados(): boolean {
  return direccionesOperador().length > 0
}

export type ResultadoOperadorSesion =
  | { ok: true; wallet: string }
  | { ok: false; status: number; code: string; error: string }

/** Billetera operadora de la sesión, o `null` si no hay sesión de operador. */
export function walletOperadorDeSesion(req: NextRequest): string | null {
  const sesion = leerSesion(req)
  if (!sesion || !isOperatorWallet(sesion.wallet)) return null
  return sesion.wallet
}

/** Autoriza una acción administrativa sólo con la sesión de una billetera de `OPERATOR_WALLETS`. */
export function autorizarOperadorSesion(req: NextRequest): ResultadoOperadorSesion {
  const sesion = leerSesion(req)
  if (sesion) {
    if (!isOperatorWallet(sesion.wallet)) {
      return {
        ok: false,
        status: 403,
        code: 'no_operador',
        error: 'La billetera no está autorizada como operador',
      }
    }
    return { ok: true, wallet: sesion.wallet }
  }
  if (!hayOperadoresConfigurados()) {
    return {
      ok: false,
      status: 503,
      code: 'operador_no_configurado',
      error: 'El panel de administración no está configurado',
    }
  }
  return { ok: false, status: 401, code: 'sin_permiso', error: 'No autorizado' }
}
