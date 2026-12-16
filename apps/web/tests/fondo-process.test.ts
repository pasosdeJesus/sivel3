import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const control = {
  llamado: 0,
  resultado: { pagados: 1, pendientes: 2 },
}

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => ({}) }))
vi.mock('@/lib/fondos', () => ({
  procesarColaFondoVictima: async () => {
    control.llamado += 1
    return control.resultado
  },
}))

const SECRETO = 'secreto-creditos-1234567890'

async function procesar(secreto?: string) {
  const { POST } = await import('@/app/api/victims/fund/process/route')
  const res = await (POST as any)(
    new Request('http://localhost/api/victims/fund/process', {
      method: 'POST',
      headers: secreto ? { 'x-credits-secret': secreto } : {},
    }),
  )
  return { res, body: await res.json() }
}

describe('POST /api/victims/fund/process', () => {
  beforeEach(() => {
    control.llamado = 0
    control.resultado = { pagados: 1, pendientes: 2 }
  })

  afterEach(() => {
    delete process.env.SIVEL3_CREDITS_SECRET
  })

  it('responde 503 sin secreto configurado y 401 con secreto incorrecto', async () => {
    delete process.env.SIVEL3_CREDITS_SECRET
    expect((await procesar(SECRETO)).res.status).toBe(503)

    process.env.SIVEL3_CREDITS_SECRET = SECRETO
    expect((await procesar('otro')).res.status).toBe(401)
    expect(control.llamado).toBe(0)
  })

  it('procesa la cola con el secreto del operador', async () => {
    process.env.SIVEL3_CREDITS_SECRET = SECRETO
    const { res, body } = await procesar(SECRETO)
    expect(res.status).toBe(200)
    expect(body).toEqual({ pagados: 1, pendientes: 2 })
    expect(control.llamado).toBe(1)
  })
})
