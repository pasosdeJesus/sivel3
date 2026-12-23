import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import { crearCookieSesion } from '@/lib/sesion'

const control = vi.hoisted(() => ({
  asignaciones: [] as { wallet: string; tier: string; actor: string }[],
  revocados: [] as string[],
  solicitudes: [] as any[],
  revocaciones: [] as { personId: number; actor: string }[],
}))

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => ({}) }))

vi.mock('@/lib/tiers', async () => {
  const real = await vi.importActual<typeof import('@/lib/tiers')>('@/lib/tiers')
  return {
    ...real,
    tierDeWallet: async () => 'standard',
    asignarTier: async (_db: unknown, wallet: string, tier: string, actor: string) => {
      control.asignaciones.push({ wallet, tier, actor })
    },
    revocarTier: async (_db: unknown, wallet: string) => {
      control.revocados.push(wallet)
      return true
    },
  }
})

vi.mock('@/lib/victimas', () => ({
  estadoAnonimizacionVictima: async () => ({
    person_id: 7,
    activa: true,
    permanente: true,
    hasta: null,
  }),
  revocarAnonimizacionVictima: async (_db: unknown, personId: number, actor: string) => {
    control.revocaciones.push({ personId, actor })
    return true
  },
  solicitarAnonimizacionVictima: async (_db: unknown, input: any) => {
    control.solicitudes.push(input)
    return {
      person_id: input.person_id,
      activa: true,
      permanente: input.permanente,
      hasta: input.hasta,
    }
  },
  estadoVictima: async () => ({ wallet: '', accredited: false, person_id: null }),
  walletValida: (wallet: unknown) =>
    typeof wallet === 'string' && /^0x[0-9a-fA-F]{40}$/.test(wallet.trim()),
}))

const OPERADOR = '0xabc0000000000000000000000000000000000002'
const OTRA = '0xabc0000000000000000000000000000000000003'
const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const SECRETO_SESION = 'secreto-sesion-de-pruebas-32-caracteres'

function cookieDe(wallet = OPERADOR): string {
  const cookie = crearCookieSesion({ wallet })
  if (!cookie) throw new Error('cookie de sesión no creada')
  return `sivel3_sesion=${cookie.value}`
}

async function postTier(cuerpo: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import('@/app/api/credits/tier/route')
  const res = await (POST as any)(
    new NextRequest('http://localhost/api/credits/tier', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(cuerpo),
    }),
  )
  return { res, body: await res.json() }
}

async function anonimizar(metodo: 'POST' | 'DELETE', cuerpo: unknown, headers: Record<string, string> = {}) {
  const mod = await import('@/app/api/victims/anonymization/route')
  const handler = metodo === 'POST' ? mod.POST : mod.DELETE
  const res = await (handler as any)(
    new NextRequest('http://localhost/api/victims/anonymization', {
      method: metodo,
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(cuerpo),
    }),
  )
  return { res, body: await res.json() }
}

describe('operaciones administrativas desde el frontend', () => {
  beforeEach(() => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO_SESION
    process.env.OPERATOR_WALLETS = OPERADOR
    control.asignaciones = []
    control.revocados = []
    control.solicitudes = []
    control.revocaciones = []
  })

  afterEach(() => {
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.OPERATOR_WALLETS
    delete process.env.SIVEL3_CREDITS_SECRET
  })

  it('asigna y revoca el tier sólo con sesión de operador', async () => {
    expect((await postTier({ wallet: WALLET, tier: 'professional' })).res.status).toBe(401)
    expect(
      (
        await postTier(
          { wallet: WALLET, tier: 'professional' },
          { 'x-credits-secret': 'secreto' },
        )
      ).res.status,
    ).toBe(401)
    expect(
      (
        await postTier(
          { wallet: WALLET, tier: 'professional' },
          { cookie: cookieDe(OTRA) },
        )
      ).res.status,
    ).toBe(403)

    const asignado = await postTier(
      { wallet: WALLET, tier: 'professional' },
      { cookie: cookieDe() },
    )
    expect(asignado.res.status).toBe(200)
    expect(control.asignaciones).toEqual([
      { wallet: WALLET.toLowerCase(), tier: 'professional', actor: OPERADOR },
    ])

    const revocado = await postTier({ wallet: WALLET, revoke: true }, { cookie: cookieDe() })
    expect(revocado.res.status).toBe(200)
    expect(control.revocados).toEqual([WALLET.toLowerCase()])
  })

  it('pide y revoca la anonimización de víctima con sesión de operador', async () => {
    expect((await anonimizar('POST', { person_id: 7, permanente: true })).res.status).toBe(400)
    expect(
      (
        await anonimizar(
          'DELETE',
          { person_id: 7 },
          { 'x-credits-secret': 'secreto' },
        )
      ).res.status,
    ).toBe(401)

    const solicitud = await anonimizar(
      'POST',
      { person_id: 7, permanente: false, hasta: '2027-01-01T00:00:00Z' },
      { cookie: cookieDe() },
    )
    expect(solicitud.res.status).toBe(200)
    expect(control.solicitudes[0]).toMatchObject({
      person_id: 7,
      permanente: false,
      hasta: '2027-01-01T00:00:00Z',
      requested_by_role: 'operator',
      requested_by_wallet: OPERADOR,
    })

    const revocada = await anonimizar('DELETE', { person_id: 7 }, { cookie: cookieDe() })
    expect(revocada.res.status).toBe(200)
    expect(control.revocaciones).toEqual([{ personId: 7, actor: OPERADOR }])
  })
})
