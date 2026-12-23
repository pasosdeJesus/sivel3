import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount } from 'viem/accounts'

import { crearCookieSesion } from '@/lib/sesion'
import { construirEmbudoPrealertas } from '@/lib/prealertasFunnel'

const LLAVE = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const CUENTA = privateKeyToAccount(LLAVE)
const OTRA = privateKeyToAccount('0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6')
const SECRETO_SESION = 'secreto-sesion-de-pruebas-32-caracteres'
const SECRETO_CREDITOS = 'secreto-creditos-1234567890'

const estado = (globalThis as unknown as Record<string, any>).__prealertFunnelPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__prealertFunnelPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__prealertFunnelPrueba.db,
}))

function cookieDe(wallet: string): string {
  const cookie = crearCookieSesion({ wallet: wallet.toLowerCase() })
  if (!cookie) throw new Error('cookie de sesión no creada')
  return `sivel3_sesion=${cookie.value}`
}

describe('construirEmbudoPrealertas', () => {
  it('ordena las etapas del flujo y calcula total y porcentajes', () => {
    const embudo = construirEmbudoPrealertas([
      { status: 'rejected', total: '1' },
      { status: 'draft', total: 2n },
      { status: 'pending', total: '5' },
      { status: 'converted', total: 2 },
      { status: 'legacy', total: 0 },
      { status: 'otro', total: 0 },
    ])
    expect(embudo.total).toBe(10)
    expect(embudo.stages.map((e) => e.status)).toEqual([
      'draft',
      'pending',
      'converted',
      'rejected',
      'legacy',
      'otro',
    ])
    expect(embudo.stages.find((e) => e.status === 'pending')).toMatchObject({
      count: 5,
      percent: 50,
    })
    expect(embudo.by_status.pending).toBe(5)
  })
})

describe('GET /api/pre-alerts/funnel', () => {
  beforeEach(() => {
    process.env.OPERATOR_WALLETS = CUENTA.address.toLowerCase()
    process.env.SIVEL3_SESSION_SECRET = SECRETO_SESION
    process.env.SIVEL3_CREDITS_SECRET = SECRETO_CREDITOS
    estado.db = {
      selectFrom: () => ({
        select: () => ({
          groupBy: () => ({
            execute: async () => [
              { status: 'pending', total: '8' },
              { status: 'converted', total: '3' },
              { status: 'draft', total: '1' },
            ],
          }),
        }),
      }),
    }
  })

  afterEach(() => {
    delete process.env.OPERATOR_WALLETS
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.SIVEL3_CREDITS_SECRET
  })

  async function pedir(headers: Record<string, string> = {}) {
    const { GET } = await import('@/app/api/pre-alerts/funnel/route')
    const res = await (GET as any)(
      new NextRequest('http://localhost/api/pre-alerts/funnel', { headers }),
    )
    return { res, body: await res.json() }
  }

  it('exige sesión de una billetera en OPERATOR_WALLETS y no acepta el secreto de créditos', async () => {
    expect((await pedir()).res.status).toBe(401)
    expect(
      (await pedir({ 'x-credits-secret': SECRETO_CREDITOS })).res.status,
    ).toBe(401)
    expect((await pedir({ cookie: cookieDe(OTRA.address) })).res.status).toBe(403)
  })

  it('responde 503 si no hay billeteras de operador configuradas', async () => {
    delete process.env.OPERATOR_WALLETS
    expect((await pedir()).res.status).toBe(503)
  })

  it('devuelve el embudo al operador con sesión y sin caché', async () => {
    const { res, body } = await pedir({ cookie: cookieDe(CUENTA.address) })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(body).toMatchObject({
      total: 12,
      by_status: { draft: 1, pending: 8, converted: 3 },
    })
    expect(body.stages.map((e: any) => e.status)).toEqual([
      'draft',
      'pending',
      'converted',
    ])
  })
})
