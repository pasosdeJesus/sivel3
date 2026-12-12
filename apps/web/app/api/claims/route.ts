import { NextRequest, NextResponse } from 'next/server'

import { pasaporteConsistente, reclamosDeWallet } from '@/lib/claims'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'

/**
 * `GET /api/claims?wallet=0x…` — reclamos de learn.tg para esta billetera.
 *
 * sivel3 pide el token al emisor (learn.tg R-#313) **servidor a servidor** y lo verifica
 * offline con `verifyClaims` de `@pasosdejesus/m/auth/claims` (m/REQ/78 P1). Se devuelve
 * sólo lo que el sitio conserva: cuenta opaca (`sub`), época de revocación, los
 * booleanos y la banda de ingreso. Nunca datos personales: el emisor no los manda y el
 * verificador rechaza un token que los traiga.
 *
 * Sin `CLAIMS_SECRET_SIVEL3` la respuesta es `501`: el camino soportado entonces es
 * `/api/verify`, que sólo dice si la billetera está verificada y su banda.
 */
function mismoSitio(req: NextRequest): boolean {
  const sitio = req.headers.get('sec-fetch-site')
  if (sitio) return sitio === 'same-origin' || sitio === 'same-site' || sitio === 'none'
  const origen = req.headers.get('origin')
  if (!origen) return true
  try {
    return new URL(origen).host === new URL(req.url).host
  } catch {
    return false
  }
}

export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'claims', limit: 30, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const wallet = new URL(req.url).searchParams.get('wallet')
  if (!wallet) {
    return NextResponse.json({ error: 'wallet required' }, { status: 400 })
  }
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
    return NextResponse.json({ error: 'invalid wallet' }, { status: 400 })
  }
  if (!mismoSitio(req)) {
    return NextResponse.json({ error: 'origen no permitido' }, { status: 403 })
  }

  const reclamos = await reclamosDeWallet(wallet)
  if (!reclamos.ok) {
    if (reclamos.motivo === 'sin_secreto') {
      return NextResponse.json(
        {
          error: 'Los reclamos no están configurados (CLAIMS_SECRET_SIVEL3)',
          code: 'claims_no_configurado',
        },
        { status: 501 },
      )
    }
    return NextResponse.json(
      {
        error: 'No se pudieron obtener los reclamos',
        code: reclamos.motivo,
        // Sólo para operación: dice si el problema es el emisor o el propio token.
        detalle: reclamos.detalle,
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  return NextResponse.json(
    {
      wallet,
      sub: reclamos.sub,
      epoch: reclamos.epoch,
      claims: reclamos.reclamos,
      // Derivado: no se ata al alias que conozca la versión de `m` (ver lib/claims.ts).
      passportConsistent: pasaporteConsistente(reclamos.reclamos),
      gniBand: reclamos.banda,
      bandCutsVersion: reclamos.bandCutsVersion,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
