import { beforeEach, describe, expect, it, vi } from 'vitest'

import { privateKeyToAccount } from 'viem/accounts'
import { buildSiweMessage } from '@pasosdejesus/m/auth/siwe'

import {
  COOKIE_SESION,
  DURACION_SESION_S,
  GRACIA_RECLAMOS_MS,
  VIDA_RECLAMOS_MS,
  asegurarReclamos,
  cabeceraCookieSesion,
  crearCookieSesion,
  estadoReclamo,
  leerSesion,
  reclamosFrescos,
  reclamosVigentes,
  secretoSesion,
} from '@/lib/sesion'

const LLAVE = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const CUENTA = privateKeyToAccount(LLAVE)
const WALLET = CUENTA.address.toLowerCase()
const SECRETO = 'secreto-de-sesion-de-sivel3-para-pruebas-32'
const AHORA = Date.UTC(2026, 11, 12, 12, 0, 0)

const reclamos = {
  ok: true as const,
  sub: 'u_abc',
  wallet: WALLET,
  epoch: 4,
  reclamos: { passport_consistent: true, id_verified: true },
  banda: 2,
  bandCutsVersion: 1,
}

vi.mock('@/lib/claims', () => ({
  reclamosDeWallet: async () => reclamos,
}))

function peticion(cookie?: string) {
  return {
    cookies: {
      get: (nombre: string) =>
        nombre === COOKIE_SESION && cookie ? { value: cookie } : undefined,
    },
  }
}

describe('sesión de sitio (m/REQ/82 §4.2)', () => {
  beforeEach(() => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO
    delete process.env.SIVEL3_PASS_SECRET
  })

  it('exige un secreto de al menos 32 caracteres, con respaldo del pase', () => {
    expect(secretoSesion()).toBe(SECRETO)
    process.env.SIVEL3_SESSION_SECRET = 'corto'
    delete process.env.SIVEL3_PASS_SECRET
    expect(secretoSesion()).toBeNull()
    process.env.SIVEL3_PASS_SECRET = SECRETO
    expect(secretoSesion()).toBe(SECRETO)
  })

  it('emite y lee la cookie firmada; rechaza manipulación y caducidad', () => {
    const cookie = crearCookieSesion({ wallet: WALLET, sub: 'u_abc', claimsAt: AHORA }, AHORA)
    expect(cookie?.maxAge).toBe(DURACION_SESION_S)
    const sesion = leerSesion(peticion(cookie!.value), AHORA)
    expect(sesion).toMatchObject({ wallet: WALLET, sub: 'u_abc' })

    expect(leerSesion(peticion(cookie!.value + 'x'), AHORA)).toBeNull()
    const tarde = AHORA + (DURACION_SESION_S + 10) * 1000
    expect(leerSesion(peticion(cookie!.value), tarde)).toBeNull()
  })

  it('marca Secure sólo cuando la petición es HTTPS', () => {
    expect(cabeceraCookieSesion('v', 60)).toContain('Secure')
    expect(cabeceraCookieSesion('v', 60, false)).not.toContain('Secure')
  })

  it('mide la frescura y la gracia de los reclamos', () => {
    const reciente = { wallet: WALLET, claims: { donor: true }, claimsAt: AHORA }
    expect(reclamosFrescos(reciente, AHORA + VIDA_RECLAMOS_MS - 1000)).toBe(true)
    expect(reclamosFrescos(reciente, AHORA + VIDA_RECLAMOS_MS + 1000)).toBe(false)
    expect(reclamosVigentes(reciente, AHORA + GRACIA_RECLAMOS_MS + 1000)).toBe(false)
    expect(estadoReclamo(reciente, 'donor', AHORA)).toBe('si')
    expect(estadoReclamo(reciente, 'profile_complete', AHORA)).toBe('no')
    expect(estadoReclamo(reciente, 'donor', AHORA + GRACIA_RECLAMOS_MS + 1000)).toBe('stale')
  })

  it('refresca contra el emisor y conserva lo bueno dentro de la gracia', async () => {
    const viejo = { wallet: WALLET, claims: { donor: true }, claimsAt: AHORA }
    const tarde = AHORA + VIDA_RECLAMOS_MS + 60_000

    const refrescado = await asegurarReclamos(viejo, tarde, async () => reclamos)
    expect(refrescado).toMatchObject({ sub: 'u_abc', epoch: 4, gniBand: 2, claimsAt: tarde })

    const caido = await asegurarReclamos(viejo, tarde, async () => ({ ok: false, motivo: 'error_emisor' }))
    expect(caido.claims).toEqual({ donor: true })

    const sinGracia = await asegurarReclamos(
      viejo,
      AHORA + GRACIA_RECLAMOS_MS + 60_000,
      async () => ({ ok: false, motivo: 'error_emisor' }),
    )
    expect(sinGracia.claims).toBeNull()
    expect(sinGracia.claimsAt).toBeNull()
  })

  it('GET /api/session refresca reclamos vencidos y reemite la cookie', async () => {
    const vieja = crearCookieSesion({
      wallet: WALLET,
      sub: 'u_viejo',
      claims: { donor: true },
      claimsAt: Date.now() - VIDA_RECLAMOS_MS - 60_000,
    })!
    const { GET } = await import('@/app/api/session/route')
    const req = new Request('http://localhost:4000/api/session') as any
    req.cookies = {
      get: (nombre: string) => (nombre === COOKIE_SESION ? { value: vieja.value } : undefined),
    }
    const res = await (GET as any)(req)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({
      autenticado: true,
      wallet: WALLET,
      claims: { passport_consistent: true },
    })
    expect(res.headers.get('set-cookie') ?? '').toContain(`${COOKIE_SESION}=`)
  })
})

describe('dominio del mensaje SIWE (detrás del proxy)', () => {
  beforeEach(() => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO
    process.env.NEXT_PUBLIC_NETWORK = 'celoSepolia'
    delete process.env.SESSION_DOMAINS
  })

  it('usa x-forwarded-host y no la URL interna del proceso', async () => {
    const { GET } = await import('@/app/api/session/route')
    const { olvidarNoncesDeSesion } = await import('@/lib/sesionNonces')
    olvidarNoncesDeSesion()
    const res = await (GET as any)(
      new Request('http://localhost:3029/api/session?nonce=1', {
        headers: { 'x-forwarded-host': 'sivel.xyz:9001' },
      }),
    )
    expect((await res.json()).domain).toBe('sivel.xyz:9001')
  })

  it('sin cabecera de proxy cae a la URL y SESSION_DOMAINS manda el nombre canónico', async () => {
    process.env.SESSION_DOMAINS = 'www.sivel.xyz'
    const { GET, POST } = await import('@/app/api/session/route')
    const { olvidarNoncesDeSesion } = await import('@/lib/sesionNonces')
    olvidarNoncesDeSesion()

    const propio = await (GET as any)(new Request('http://localhost:4000/api/session?nonce=1'))
    expect((await propio.json()).domain).toBe('www.sivel.xyz')

    const { nonce } = await (await (GET as any)(
      new Request('http://localhost:4000/api/session?nonce=1'),
    )).json()
    const message = buildSiweMessage({
      domain: 'www.sivel.xyz',
      address: CUENTA.address,
      uri: 'https://www.sivel.xyz',
      chainId: 11142220,
      nonce,
      issuedAt: new Date().toISOString(),
    })
    const res = await (POST as any)(
      new Request('http://localhost:4000/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, signature: await CUENTA.signMessage({ message }) }),
      }),
    )
    expect(res.status).toBe(200)
  })
})

describe('POST /api/session (SIWE)', () => {
  beforeEach(async () => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO
    process.env.NEXT_PUBLIC_NETWORK = 'celoSepolia'
    const { olvidarNoncesDeSesion } = await import('@/lib/sesionNonces')
    olvidarNoncesDeSesion()
  })

  async function nonceYFirma(dominio = 'localhost:4000') {
    const { GET } = await import('@/app/api/session/route')
    const res = await (GET as any)(
      new Request(`http://${dominio}/api/session?nonce=1`) as any,
    )
    const { nonce } = await res.json()
    const message = buildSiweMessage({
      domain: dominio,
      address: CUENTA.address,
      uri: `http://${dominio}`,
      chainId: 11142220,
      nonce,
      issuedAt: new Date().toISOString(),
    })
    const signature = await CUENTA.signMessage({ message })
    return { message, signature, nonce }
  }

  it('emite la cookie de sesión con los reclamos y sin datos personales', async () => {
    process.env.OPERATOR_WALLETS = WALLET
    const { POST } = await import('@/app/api/session/route')
    const { message, signature } = await nonceYFirma()
    const res = await (POST as any)(
      new Request('http://localhost:4000/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, signature }),
      }),
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ autenticado: true, wallet: WALLET, operador: true, sub: 'u_abc', gniBand: 2 })
    delete process.env.OPERATOR_WALLETS
    const cookie = res.headers.get('set-cookie') ?? ''
    expect(cookie).toContain(`${COOKIE_SESION}=`)
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/SameSite=Lax/)
    expect(cookie).not.toMatch(/eyJhbGciOi/) // no es el JWT del emisor
  })

  it('rechaza un nonce no emitido y un mensaje de otro dominio', async () => {
    const { POST } = await import('@/app/api/session/route')
    const { message, signature } = await nonceYFirma()
    const mensajeConNonceFalso = message.replace(/Nonce: .*/, 'Nonce: inventado')
    const firmaFalsa = await CUENTA.signMessage({ message: mensajeConNonceFalso })

    const sinNonce = await (POST as any)(
      new Request('http://localhost:4000/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: mensajeConNonceFalso, signature: firmaFalsa }),
      }),
    )
    expect(sinNonce.status).toBe(401)
    expect((await sinNonce.json()).code).toMatch(/siwe_/)

    const ajeno = await nonceYFirma('otro-sitio.example')
    const otroDominio = await (POST as any)(
      new Request('http://localhost:4000/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: ajeno.message, signature: ajeno.signature }),
      }),
    )
    expect(otroDominio.status).toBe(401)
    expect((await otroDominio.json()).code).toBe('siwe_domain')
  })

  it('responde 503 sin secreto de sesión', async () => {
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.SIVEL3_PASS_SECRET
    const { POST } = await import('@/app/api/session/route')
    const { message, signature } = await nonceYFirma()
    const res = await (POST as any)(
      new Request('http://localhost:4000/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, signature }),
      }),
    )
    expect(res.status).toBe(503)
    expect((await res.json()).code).toBe('sesion_no_configurada')
  })
})
