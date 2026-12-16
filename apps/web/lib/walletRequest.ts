const WALLET_RE = /^0x[0-9a-fA-F]{40}$/

/**
 * Billetera que paga una operación de créditos: cabecera `x-wallet` (o
 * `x-buyer-address`) o parámetro `wallet`. Se normaliza a minúsculas.
 */
export function walletDeRequest(req: Request): string | null {
  const raw =
    req.headers.get('x-wallet') ||
    req.headers.get('x-buyer-address') ||
    new URL(req.url).searchParams.get('wallet')
  if (!raw || !WALLET_RE.test(raw.trim())) return null
  return raw.trim().toLowerCase()
}

/** Clave de idempotencia opcional para un cobro repetido. */
export function idempotencyKeyDe(req: Request): string | null {
  const raw = req.headers.get('idempotency-key') || req.headers.get('x-idempotency-key')
  return raw && raw.trim() ? raw.trim().slice(0, 100) : null
}
