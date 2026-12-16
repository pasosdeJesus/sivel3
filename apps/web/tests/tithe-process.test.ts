import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const control = {
  llamado: 0,
  resultado: { enviados: 1, pendientes: 2 },
}

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => ({}) }))
vi.mock('@/lib/fondos', () => ({
  procesarDiezmosPendientes: async () => {
    control.llamado += 1
    return control.resultado
  },
}))

const SECRETO = 'secreto-creditos-1234567890'

async function procesar(secreto?: string) {
  const { POST } = await import('@/app/api/credits/tithe/process/route')
  const res = await (POST as any)(
    new Request('http://localhost/api/credits/tithe/process', {
      method: 'POST',
      headers: secreto ? { 'x-credits-secret': secreto } : {},
    }),
  )
  return { res, body: await res.json() }
}

describe('POST /api/credits/tithe/process', () => {
  beforeEach(() => {
    control.llamado = 0
    control.resultado = { enviados: 1, pendientes: 2 }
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

  it('procesa los diezmos pendientes con el secreto del operador', async () => {
    process.env.SIVEL3_CREDITS_SECRET = SECRETO
    const { res, body } = await procesar(SECRETO)
    expect(res.status).toBe(200)
    expect(body).toEqual({ enviados: 1, pendientes: 2 })
    expect(control.llamado).toBe(1)
  })
})
