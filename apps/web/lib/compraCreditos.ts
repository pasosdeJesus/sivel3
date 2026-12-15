// La compra de créditos con USDT está **oculta** hasta que el operador la haga pública
// (decisión del operador, 2026-12-14). Se habilita sólo para las billeteras de prueba que
// se declaren en `TEST_BUY_CREDITS` (lista separada por comas; `*` las habilita todas en
// un sandbox). Sin la variable, `POST /api/credits/purchase` responde `404
// compra_no_disponible` y la interfaz no ofrece comprar créditos.
export function compraDeCreditosHabilitada(wallet: string | null | undefined): boolean {
  const lista = (process.env.TEST_BUY_CREDITS || '')
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean)
  if (lista.length === 0 || !wallet) return false
  return lista.includes('*') || lista.includes(wallet.toLowerCase())
}
