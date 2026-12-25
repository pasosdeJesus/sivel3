import { NextRequest, NextResponse } from 'next/server'
import { verifySiwe } from '@pasosdejesus/m/auth/siwe'
import { randomNonce } from '@pasosdejesus/m/auth/action'
import { createSignedCookie, readSignedCookie } from '@pasosdejesus/m/auth/cookie'

import { reclamosDeWallet } from '@/lib/claims'
import { NETWORK } from '@/lib/contractAddresses'
import { isOperatorWallet } from '@/lib/operator'
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit'
import { noncesUsados, VENTANA_NONCE_S } from '@/lib/sesionNonces'
import {
  cabeceraCookieSesion,
  crearCookieSesion,
  leerSesion,
  asegurarReclamos,
  reclamosFrescos,
  secretoSesion,
} from '@/lib/sesion'

/**
 * El nonce de SIWE viaja **firmado** (`auth/cookie`, 5 min) y se consume una sola vez.
 *
 * Antes vivía sólo en un `Map` del proceso: en `next dev` la ruta se instancia más de una vez,
 * así que el `POST` no encontraba el nonce que había emitido el `GET` (`siwe_nonce`) y el login
 * fallaba en el sandbox local. Firmado se verifica en cualquier instancia, y el registro de
 * usados (`lib/sesionNonces.ts`) sigue impidiendo reutilizarlo dentro de la misma.
 */

const CHAIN_IDS = NETWORK === 'celo' ? [42220] : [11142220]

/**
 * Dominios aceptados por SIWE, en orden de preferencia.
 *
 * `SESSION_DOMAINS` (lista separada por comas) nombra el sitio de forma **canónica**: su
 * primera entrada es el dominio que se le entrega al navegador para firmar, así que la
 * billetera muestra el nombre público y no el interno. Sin esa configuración se usa lo que
 * ve el proceso: `x-forwarded-host`, luego `Host` y, en último caso, la URL.
 *
 * Detrás del proxy del sitio `req.url` es la dirección interna (`localhost:3029`), así que
 * sin cabeceras de proxy ni `SESSION_DOMAINS` el dominio del mensaje es el interno; sigue
 * siendo verificable (cliente y servidor coinciden), sólo que feo en la billetera. Se
 * detectó con el E2E del sitio de pruebas el 2026-12-13.
 */
function peticionHttps(req: NextRequest): boolean {
  const proto = (req.headers.get('x-forwarded-proto') || '')
    .split(',')[0]
    ?.trim()
    .toLowerCase()
  if (proto) return proto === 'https'
  try {
    return new URL(req.url).protocol === 'https:'
  } catch {
    return false
  }
}

function dominiosDe(req: NextRequest): string[] {
  const extra = (process.env.SESSION_DOMAINS || '')
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean)
  const cabecera = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    ?.trim()
  let propio = cabecera || ''
  if (!propio) {
    try {
      propio = new URL(req.url).host
    } catch {
      propio = ''
    }
  }
  const vistos = propio && !extra.includes(propio) ? [propio] : []
  return [...extra, ...vistos]
}

/**
 * `GET /api/session` — estado de la sesión y, si no hay, un nonce nuevo.
 *
 * `?nonce=1` emite un nonce de un solo uso para el mensaje SIWE
 * (`buildSiweMessage` en el cliente, o `siwe` si la UI lo trae).
 */
export async function GET(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'session-estado', limit: 60, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  const quiereNonce = new URL(req.url).searchParams.has('nonce')
  const sesion = leerSesion(req)

  if (quiereNonce) {
    const secreto = secretoSesion()
    if (!secreto) {
      // Sin secreto no hay forma de firmar el nonce (ni la cookie de sesión después).
      return NextResponse.json(
        {
          error: 'The session is not configured (SIVEL3_SESSION_SECRET)',
          code: 'sesion_no_configurada',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    const firmado = createSignedCookie({
      secret: secreto,
      ttlSeconds: VENTANA_NONCE_S,
      data: { nonce: randomNonce() },
    })
    if (!firmado) {
      return NextResponse.json(
        { error: 'The session is not configured', code: 'sesion_no_configurada' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    return NextResponse.json(
      { nonce: firmado.value, domain: dominiosDe(req)[0], chainId: CHAIN_IDS[0] },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }

  if (!sesion) {
    return NextResponse.json({ autenticado: false }, { headers: { 'Cache-Control': 'no-store' } })
  }

  // Mantiene frescos los reclamos de learn.tg: si pasaron los 5 min se piden otra vez
  // y se reemite la cookie. Así la próxima compra no depende de un refresco rezagado.
  let actual = sesion
  if (!reclamosFrescos(actual)) {
    try {
      actual = await asegurarReclamos(actual)
    } catch {
      // Si el emisor falla se conserva la sesión (y su gracia) tal como está.
    }
  }

  const respuesta = NextResponse.json(
    {
      autenticado: true,
      wallet: actual.wallet,
      operador: isOperatorWallet(actual.wallet),
      sub: actual.sub ?? null,
      epoch: actual.epoch ?? null,
      claims: actual.claims ?? null,
      gniBand: actual.gniBand ?? null,
      bandCutsVersion: actual.bandCutsVersion ?? null,
      claimsAt: actual.claimsAt ?? null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
  if (actual !== sesion) {
    const cookie = crearCookieSesion(actual)
    if (cookie) {
      respuesta.headers.append(
        'Set-Cookie',
        cabeceraCookieSesion(cookie.value, cookie.maxAge, peticionHttps(req)),
      )
    }
  }
  return respuesta
}

/**
 * `POST /api/session` — inicia sesión con SIWE: `{ message, signature }`.
 *
 * Verifica el mensaje contra el dominio del sitio, la cadena permitida y un nonce de un
 * solo uso (`auth/siwe`), pide los reclamos a learn.tg en el servidor y emite la cookie
 * firmada `sivel3_sesion`. Sin `SIVEL3_SESSION_SECRET`/`SIVEL3_PASS_SECRET` responde 503:
 * el sitio sigue funcionando con la firma por acción y el pase de cuota.
 */
export async function POST(req: NextRequest) {
  const limitado = checkRateLimit(req, { scope: 'session-login', limit: 20, windowMs: 60_000 })
  if (!limitado.ok) return rateLimitResponse(limitado.retryAfter)

  if (!secretoSesion()) {
    return NextResponse.json(
      {
        error: 'The session is not configured (SIVEL3_SESSION_SECRET)',
        code: 'sesion_no_configurada',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  let cuerpo: { message?: unknown; signature?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo no es JSON', code: 'json_invalido' }, { status: 400 })
  }
  const message = typeof cuerpo.message === 'string' ? cuerpo.message : ''
  const signature = typeof cuerpo.signature === 'string' ? cuerpo.signature : ''
  if (!message || !signature) {
    return NextResponse.json(
      { error: 'Faltan el mensaje SIWE o su firma', code: 'datos_invalidos' },
      { status: 400 },
    )
  }

  const verificacion = await verifySiwe({
    message,
    signature,
    policy: {
      domains: dominiosDe(req),
      chainIds: CHAIN_IDS,
      nonce: undefined,
    },
  })
  if (!verificacion.ok) {
    return NextResponse.json(
      { error: 'El mensaje SIWE no es válido', code: `siwe_${verificacion.reason}` },
      { status: 401 },
    )
  }
  // El nonce debe ser uno que emitió este sitio (firma HMAC y 5 min) y no puede repetirse.
  const secreto = secretoSesion()
  const emitido = secreto
    ? readSignedCookie<{ nonce?: string }>({ secret: secreto, value: verificacion.nonce })
    : null
  if (!emitido?.nonce) {
    return NextResponse.json(
      { error: 'Nonce desconocido o vencido: pide otro en GET /api/session?nonce=1', code: 'siwe_nonce' },
      { status: 401 },
    )
  }
  if (!noncesUsados.use(emitido.nonce, Date.now() + VENTANA_NONCE_S * 1000)) {
    return NextResponse.json(
      { error: 'Ese nonce ya se usó', code: 'siwe_nonce_usado' },
      { status: 401 },
    )
  }

  const wallet = verificacion.address.toLowerCase()
  const reclamos = await reclamosDeWallet(wallet)
  const sesion = await asegurarReclamos(
    {
      wallet,
      sub: reclamos.ok ? (reclamos.sub ?? null) : null,
      epoch: reclamos.ok ? (reclamos.epoch ?? null) : null,
      claims: reclamos.ok ? (reclamos.reclamos ?? null) : null,
      gniBand: reclamos.ok ? (reclamos.banda ?? null) : null,
      bandCutsVersion: reclamos.ok ? (reclamos.bandCutsVersion ?? null) : null,
      claimsAt: reclamos.ok ? Date.now() : null,
    },
    Date.now(),
    async () => reclamos,
  )

  const cookie = crearCookieSesion(sesion)
  if (!cookie) {
    return NextResponse.json(
      {
        error: 'La sesión no está configurada (SIVEL3_SESSION_SECRET)',
        code: 'sesion_no_configurada',
      },
      { status: 503 },
    )
  }

  const respuesta = NextResponse.json(
    {
      autenticado: true,
      wallet: sesion.wallet,
      operador: isOperatorWallet(sesion.wallet),
      sub: sesion.sub ?? null,
      epoch: sesion.epoch ?? null,
      claims: sesion.claims ?? null,
      gniBand: sesion.gniBand ?? null,
      bandCutsVersion: sesion.bandCutsVersion ?? null,
      claimsAt: sesion.claimsAt ?? null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
  respuesta.headers.append(
    'Set-Cookie',
    cabeceraCookieSesion(cookie.value, cookie.maxAge, peticionHttps(req)),
  )
  return respuesta
}

/** `DELETE /api/session` — cierra la sesión (borra la cookie). */
export async function DELETE(req: NextRequest) {
  const respuesta = NextResponse.json({ autenticado: false })
  respuesta.headers.append(
    'Set-Cookie',
    cabeceraCookieSesion('', 0, peticionHttps(req)),
  )
  return respuesta
}
