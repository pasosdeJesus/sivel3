// Lista blanca temporal de billeteras que pueden probar la COMPRA de créditos.
// Solo protege `POST /api/credits/purchase`: los créditos gratuitos, ganados o
// aprobados se pueden gastar normalmente sin estar en la lista. Lista vacía =
// compra de créditos cerrada (falla cerrado).

const WALLET_RE = /^0x[0-9a-fA-F]{40}$/

export const PURCHASE_WALLETS_ENV = 'SIVEL3_PURCHASE_WALLETS'

export function billeterasDeCompra(): string[] {
  return (process.env[PURCHASE_WALLETS_ENV] || '')
    .split(',')
    .map((wallet) => wallet.trim().toLowerCase())
    .filter((wallet) => WALLET_RE.test(wallet))
}

export function compraHabilitadaPara(wallet: string | null | undefined): boolean {
  if (!wallet || !WALLET_RE.test(wallet.trim())) return false
  return billeterasDeCompra().includes(wallet.trim().toLowerCase())
}

export function cuerpoCompraBloqueada(): { error: string; code: string } {
  return {
    error:
      'La compra de créditos está habilitada sólo para billeteras de la lista blanca de prueba; los créditos gratuitos o ganados sí se pueden gastar',
    code: 'compras_no_habilitadas',
  }
}
