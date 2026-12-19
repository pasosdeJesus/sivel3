import { beforeEach, describe, expect, it, vi } from 'vitest'

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const OTRA = '0x1111111111111111111111111111111111111111'

const equipo = {
  preAlert: {
    id: 7,
    status: 'draft',
    publisher_wallet: WALLET,
    created_at: new Date(),
    priority_until: new Date(Date.now() + 3600_000),
  } as any,
  liberada: true,
  ultimoUpdate: null as any,
}

const dbFalso = {
  updateTable() {
    const cadena: any = {
      modo: 'execute',
      set: (valores: any) => {
        equipo.ultimoUpdate = valores
        return cadena
      },
      where: () => cadena,
      returning: () => {
        cadena.modo = 'first'
        return cadena
      },
      execute: async () => undefined,
      executeTakeFirst: async () => (cadena.modo === 'first' && equipo.liberada ? { id: 7 } : undefined),
    }
    return cadena
  },
  selectFrom() {
    const cadena: any = {
      select: () => cadena,
      where: () => cadena,
      executeTakeFirst: async () => equipo.preAlert,
    }
    return cadena
  },
}

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => dbFalso }))
const mockVerifyMessage = vi.fn().mockResolvedValue(true)
vi.mock('viem', async (importOriginal) => {
  const real = await importOriginal<typeof import('viem')>()
  return { ...real, verifyMessage: (...args: unknown[]) => mockVerifyMessage(...args) }
})

function reqRelease(id = '7', wallet = WALLET) {
  return new Request(`http://localhost/api/pre-alerts/${id}/release`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-buyer-address': wallet,
      'x-buyer-signature': '0xfirma',
      'x-buyer-timestamp': String(Math.floor(Date.now() / 1000)),
      'x-buyer-nonce': `nonce-${Math.random().toString(16).slice(2)}00000000`,
    },
    body: JSON.stringify({}),
  })
}

describe('POST /api/pre-alerts/[id]/release', () => {
  beforeEach(() => {
    equipo.preAlert = {
      id: 7,
      status: 'draft',
      publisher_wallet: WALLET,
      created_at: new Date(),
      priority_until: new Date(Date.now() + 3600_000),
    }
    equipo.liberada = true
    equipo.ultimoUpdate = null
    mockVerifyMessage.mockReset()
    mockVerifyMessage.mockResolvedValue(true)
  })

  it('el autor libera su borrador al mercado por 50 créditos', async () => {
    const { POST } = await import('@/app/api/pre-alerts/[id]/release/route')
    const res = await (POST as any)(reqRelease(), { params: Promise.resolve({ id: '7' }) })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      success: true,
      status: 'pending',
      price_credits: 50,
      price_rule: 'prealerta:mercado:50',
    })
    expect(equipo.ultimoUpdate).toMatchObject({
      status: 'pending',
      price_credits: 50,
      price_rule: 'prealerta:mercado:50',
      priority_until: null,
    })
  })

  it('rechaza a otra billetera y una prealerta que no está en borrador', async () => {
    const { POST } = await import('@/app/api/pre-alerts/[id]/release/route')
    const ajena = await (POST as any)(reqRelease('7', OTRA), { params: Promise.resolve({ id: '7' }) })
    expect(ajena.status).toBe(403)
    expect((await ajena.json()).code).toBe('no_autor')

    equipo.preAlert = { ...equipo.preAlert, status: 'pending' }
    const noDraft = await (POST as any)(reqRelease(), { params: Promise.resolve({ id: '7' }) })
    expect(noDraft.status).toBe(409)
  })
})
