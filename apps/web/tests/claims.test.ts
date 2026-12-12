import { createHmac } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  emisorEsperado,
  pasaporteConsistente,
  reclamosDeToken,
  reclamosDeWallet,
  secretoDeReclamos,
} from '@/lib/claims'

const SECRETO = 'secreto-de-reclamos-de-sivel3-para-pruebas'
const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const LLAVE = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const AHORA = new Date('2026-12-11T12:00:00Z')

function base64url(objeto: unknown): string {
  return Buffer.from(JSON.stringify(objeto)).toString('base64url')
}

/** Token HS256 como el que emite learn.tg (R-#313 §2.2). */
function tokenDeReclamos(
  cambios: Record<string, unknown> = {},
  secreto: string = SECRETO,
): string {
  const iat = Math.floor(AHORA.getTime() / 1000)
  const cabecera = base64url({ alg: 'HS256', typ: 'JWT' })
  const cuerpo = base64url({
    iss: 'https://learn.tg:9001',
    aud: 'sivel3',
    sub: 'u_7f3a',
    wallet: WALLET,
    epoch: 12,
    claims: { id_verified: true, profile_complete: true, donor: false },
    gni_band: 4,
    band_cuts_version: 1,
    iat,
    exp: iat + 300,
    jti: '01J',
    ...cambios,
  })
  const firma = createHmac('sha256', secreto).update(`${cabecera}.${cuerpo}`).digest('base64url')
  return `${cabecera}.${cuerpo}.${firma}`
}

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('reclamos de learn.tg (m/REQ/78 P1, learn.tg R-#313)', () => {
  beforeEach(() => {
    process.env.LEARNTG_AUTHPARTNER_PRIVATE_KEY = LLAVE
    process.env.LEARNTG_ADDRESS = ''
    process.env.CLAIMS_SECRET_SIVEL3 = SECRETO
  })

  afterEach(() => {
    delete process.env.LEARNTG_AUTHPARTNER_PRIVATE_KEY
    delete process.env.LEARNTG_ADDRESS
    delete process.env.CLAIMS_SECRET_SIVEL3
    delete process.env.CLAIMS_ISSUER
  })

  it('exige un secreto de sitio de al menos 32 caracteres', () => {
    expect(secretoDeReclamos()).toBe(SECRETO)
    process.env.CLAIMS_SECRET_SIVEL3 = 'corto'
    expect(secretoDeReclamos()).toBeNull()
  })

  it('verifica el token offline y conserva sólo la identidad opaca y la banda', async () => {
    const consultar = vi.fn(async () => respuesta({ token: tokenDeReclamos() }))
    const reclamos = await reclamosDeWallet(WALLET, consultar, AHORA)

    expect(reclamos).toMatchObject({
      ok: true,
      sub: 'u_7f3a',
      wallet: WALLET.toLowerCase(),
      epoch: 12,
      banda: 4,
      bandCutsVersion: 1,
    })
    expect(reclamos.reclamos).toMatchObject({ id_verified: true, donor: false })

    const [url, init] = consultar.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/api\/claims$/)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['x-partner-signature']).toMatch(/^0x/)
    expect(JSON.parse(String(init.body))).toEqual({ aud: 'sivel3', wallet: WALLET.toLowerCase() })
  })

  it('falla cerrado sin secreto, sin llave, sin token o ante un error del emisor', async () => {
    delete process.env.CLAIMS_SECRET_SIVEL3
    expect(await reclamosDeWallet(WALLET, async () => respuesta({ token: tokenDeReclamos() }), AHORA))
      .toMatchObject({ ok: false, motivo: 'sin_secreto' })

    process.env.CLAIMS_SECRET_SIVEL3 = SECRETO
    delete process.env.LEARNTG_AUTHPARTNER_PRIVATE_KEY
    expect(await reclamosDeWallet(WALLET, async () => respuesta({ token: tokenDeReclamos() }), AHORA))
      .toMatchObject({ ok: false, motivo: 'sin_llave' })

    process.env.LEARNTG_AUTHPARTNER_PRIVATE_KEY = LLAVE
    expect(await reclamosDeWallet(WALLET, async () => respuesta({ token: tokenDeReclamos() }, 500), AHORA))
      .toMatchObject({ ok: false, motivo: 'error_emisor' })
    expect(await reclamosDeWallet(WALLET, async () => respuesta({}), AHORA))
      .toMatchObject({ ok: false, motivo: 'sin_token' })
  })

  it('rechaza un token de otra audiencia, con otro secreto o con datos personales', async () => {
    const otraAudiencia = tokenDeReclamos({ aud: 'stable-sl' })
    expect(await reclamosDeWallet(WALLET, async () => respuesta({ token: otraAudiencia }), AHORA))
      .toMatchObject({ ok: false, motivo: 'token_invalido', detalle: 'bad-audience' })

    const otroSecreto = tokenDeReclamos({}, 'otro-secreto-de-pruebas-de-32-caracteres')
    expect(await reclamosDeWallet(WALLET, async () => respuesta({ token: otroSecreto }), AHORA))
      .toMatchObject({ ok: false, motivo: 'token_invalido', detalle: 'bad-signature' })

    const conNombre = tokenDeReclamos({ claims: { id_verified: true, name: 'Nombre Real' } })
    expect(await reclamosDeWallet(WALLET, async () => respuesta({ token: conNombre }), AHORA))
      .toMatchObject({ ok: false, motivo: 'token_invalido' })
  })

  it('rechaza un token vencido y proyecta el que sí verifica', async () => {
    const vencido = tokenDeReclamos({ exp: Math.floor(AHORA.getTime() / 1000) - 600 })
    expect(await reclamosDeWallet(WALLET, async () => respuesta({ token: vencido }), AHORA))
      .toMatchObject({ ok: false, motivo: 'token_invalido' })

    const contenido = {
      iss: 'https://learn.tg:9001',
      aud: 'sivel3',
      sub: 'u_abc',
      wallet: WALLET,
      epoch: 3,
      claims: { id_verified: true },
      gni_band: 2,
      band_cuts_version: 1,
      iat: 0,
      exp: 0,
    }
    expect(reclamosDeToken(contenido as any)).toMatchObject({
      ok: true,
      sub: 'u_abc',
      banda: 2,
      bandCutsVersion: 1,
    })
  })
})

describe('alias del reclamo de pasaporte', () => {
  it('acepta passport_consistent y el alias id_verified, en cualquier versión de m', () => {
    expect(pasaporteConsistente({ passport_consistent: true })).toBe(true)
    expect(pasaporteConsistente({ id_verified: true })).toBe(true)
    expect(pasaporteConsistente({ id_verified: false, passport_consistent: false })).toBe(false)
    expect(pasaporteConsistente({})).toBe(false)
    expect(pasaporteConsistente(null)).toBe(false)
  })
})

describe('emisor esperado del token (R-#313)', () => {
  afterEach(() => {
    delete process.env.LEARNTG_ISSUER
    delete process.env.CLAIMS_ISSUER
    delete process.env.LEARNTG_API_URL
  })

  it('LEARNTG_ISSUER manda, luego CLAIMS_ISSUER y si no la base de la API', () => {
    process.env.LEARNTG_ISSUER = 'https://learn.tg'
    process.env.CLAIMS_ISSUER = 'https://learn.tg:9001'
    expect(emisorEsperado()).toBe('https://learn.tg')

    delete process.env.LEARNTG_ISSUER
    expect(emisorEsperado()).toBe('https://learn.tg:9001')

    delete process.env.CLAIMS_ISSUER
    process.env.LEARNTG_API_URL = 'https://learn.tg:9001/'
    expect(emisorEsperado()).toBe('https://learn.tg:9001')
  })
})
