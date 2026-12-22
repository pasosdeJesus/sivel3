// Billeteras del operador (R-#40, R-#52). La lista vive en `OPERATOR_WALLETS`
// (separadas por coma) mientras no exista la tabla de roles en la base. La
// sesión de sitio (`sivel3_sesion`, SIWE) identifica la billetera; estas
// direcciones pueden leer las notificaciones con `recipient='operator'`.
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
