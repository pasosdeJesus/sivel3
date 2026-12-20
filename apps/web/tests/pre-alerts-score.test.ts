import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount } from 'viem/accounts'

const LLAVE_REVISOR = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const LLAVE_AUTOR = '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6'
const REVISOR = privateKeyToAccount(LLAVE_REVISOR)
const AUTOR = privateKeyToAccount(LLAVE_AUTOR)

const estado = (globalThis as unknown as Record<string, any>).__prealertaScore ?? {}
;(globalThis as unknown as Record<string, any>).__prealertaScore = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__prealertaScore.db,
}))

vi.mock('@/lib/creditos', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/creditos')>()),
  saldoDe: async () => 100,
}))

vi.mock('@/lib/fondosRegionales', () => ({
  regionDePrealerta: vi.fn(async () => 1),
  pagarRecompensaCiudadana: vi.fn(async (_db: any, input: any) => {
    ;(globalThis as unknown as Record<string, any>).__prealertaScore.llamadas.recompensas.push(input)
    return {
      estado: 'creditos',
      kind: 'citizen_reward',
      region_id: 1,
      amount_usdt: 0,
      credits: input.score * 100,
      tx_hash: null,
      error: null,
      duplicado: false,
    }
  }),
  pagarCompensacionDocumenter: vi.fn(async (_db: any, input: any) => {
    ;(globalThis as unknown as Record<string, any>).__prealertaScore.llamadas.compensaciones.push(input)
    return {
      estado: 'creditos',
      kind: 'documenter_compensation',
      region_id: 1,
      amount_usdt: 0,
      credits: input.origen === 'prealerta' ? 600 : (7 - input.score) * 100,
      tx_hash: null,
      error: null,
      duplicado: false,
    }
  }),
}))

function crearDb(preAlert: Record<string, any>) {
  const actualizado: Record<string, any> = {}
  const db: any = {
    selectFrom: () => ({
      selectAll: () => ({
        where: () => ({ executeTakeFirst: async () => preAlert }),
      }),
    }),
    updateTable: () => ({
      set: (valores: any) => {
        Object.assign(actualizado, valores)
        return { where: () => ({ execute: async () => undefined }) }
      },
    }),
  }
  return { db, actualizado }
}

async function firmar(id: number, score: number) {
  const timestamp = Math.floor(Date.now() / 1000)
  const mensaje = `score:${id}:${score}:${timestamp}`
  const signature = await REVISOR.signMessage({ message: mensaje })
  return {
    pre_alert_id: id,
    score,
    feedback: 'Revisado',
    documenter_wallet: REVISOR.address,
    timestamp,
    signature,
  }
}

describe('POST /api/pre-alerts/[id]/score con alertas de documentador', () => {
  beforeEach(() => {
    vi.resetModules()
    process.env.DOCUMENTER_WALLETS = REVISOR.address
    estado.llamadas = { recompensas: [], compensaciones: [] }
  })

  afterEach(() => {
    delete process.env.DOCUMENTER_WALLETS
  })

  // La primera importación del route handler cuesta segundos en este VM: el
  // margen evita un fallo por plazo cuando la suite corre con cobertura.
  it('aprueba la alerta del documentador sin pago al ciudadano', async () => {
    const fake = crearDb({
      id: 5,
      status: 'converted',
      origin: 'documenter',
      buyer_wallet: null,
      publisher_wallet: AUTOR.address,
      json_data: { departamento: 'Cauca' },
    })
    estado.db = fake.db

    const { POST } = await import('@/app/api/pre-alerts/[id]/score/route')
    const cuerpo = await firmar(5, 4)
    const res = await (POST as any)(
      new NextRequest('http://localhost/api/pre-alerts/5/score', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(cuerpo),
      }),
      { params: Promise.resolve({ id: '5' }) },
    )

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.status).toBe('paid')
    expect(body.citizen_reward).toBe('0 créditos')
    expect(body.documenter_compensation_credits).toBe(600)
    expect(body.documenter_compensation_status).toBe('creditos')
    expect(estado.llamadas.compensaciones[0]).toMatchObject({ origen: 'prealerta', score: 4 })
    expect(estado.llamadas.recompensas).toHaveLength(0)
    expect(fake.actualizado.status).toBe('paid')
    expect(fake.actualizado.score).toBe(4)
  }, 20_000)

  it('compensa como alerta (7 − score) y paga recompensa al ciudadano', async () => {
    const CIUDADANO = '0x2222222222222222222222222222222222222222'
    const fake = crearDb({
      id: 7,
      status: 'converted',
      origin: 'agent',
      buyer_wallet: CIUDADANO,
      publisher_wallet: AUTOR.address,
      json_data: { departamento: 'Cauca' },
    })
    estado.db = fake.db

    const { POST } = await import('@/app/api/pre-alerts/[id]/score/route')
    const cuerpo = await firmar(7, 5)
    const res = await (POST as any)(
      new NextRequest('http://localhost/api/pre-alerts/7/score', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(cuerpo),
      }),
      { params: Promise.resolve({ id: '7' }) },
    )

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.status).toBe('paid')
    expect(body.citizen_reward_credits).toBe(500)
    expect(body.documenter_compensation_credits).toBe(200)
    expect(estado.llamadas.recompensas[0]).toMatchObject({
      preAlertId: 7,
      score: 5,
      wallet: CIUDADANO,
    })
    expect(estado.llamadas.compensaciones[0]).toMatchObject({ origen: 'alerta', score: 5 })
    expect(fake.actualizado.status).toBe('paid')
  }, 20_000)

  it('impide que el autor revise su propia prealerta', async () => {
    const fake = crearDb({
      id: 6,
      status: 'converted',
      origin: 'documenter',
      buyer_wallet: null,
      publisher_wallet: REVISOR.address,
      json_data: { departamento: 'Cauca' },
    })
    estado.db = fake.db

    const { POST } = await import('@/app/api/pre-alerts/[id]/score/route')
    const cuerpo = await firmar(6, 5)
    const res = await (POST as any)(
      new NextRequest('http://localhost/api/pre-alerts/6/score', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(cuerpo),
      }),
      { params: Promise.resolve({ id: '6' }) },
    )

    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('no_auto_revision')
  }, 20_000)
})
