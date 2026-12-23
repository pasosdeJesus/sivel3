import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount } from 'viem/accounts'
import { randomUUID } from 'node:crypto'

import { cifrarNota } from '@/lib/notasCiudadanas'
import { crearCookieSesion } from '@/lib/sesion'

const estado = (globalThis as unknown as Record<string, any>).__notasOperadorPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__notasOperadorPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__notasOperadorPrueba.db,
}))

const OPERADOR = '0xabc0000000000000000000000000000000000002'
const OTRA = '0xabc0000000000000000000000000000000000003'
const SECRETO_SESION = 'secreto-sesion-de-pruebas-32-caracteres'
const LLAVE = Buffer.alloc(32, 11).toString('base64')
const DOCUMENTADOR = privateKeyToAccount(
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
)

function crearDb(fila: any) {
  const cadena: any = {
    select: () => cadena,
    where: () => cadena,
    executeTakeFirst: async () => fila,
  }
  return { selectFrom: () => cadena }
}

function cookieDe(wallet = OPERADOR): string {
  const cookie = crearCookieSesion({ wallet })
  if (!cookie) throw new Error('cookie de sesión no creada')
  return `sivel3_sesion=${cookie.value}`
}

async function pedir(
  preAlertId = '21',
  headers: Record<string, string> = { cookie: cookieDe() },
) {
  const { GET } = await import('@/app/api/operator/citizen-notes/[preAlertId]/route')
  const res = await (GET as any)(
    new NextRequest(`http://localhost/api/operator/citizen-notes/${preAlertId}`, { headers }),
    { params: Promise.resolve({ preAlertId }) },
  )
  return { res, body: await res.json() }
}

describe('GET /api/operator/citizen-notes/:preAlertId', () => {
  beforeEach(() => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO_SESION
    process.env.OPERATOR_WALLETS = OPERADOR
    process.env.SIVEL3_NOTES_KEY = LLAVE
    estado.db = crearDb(null)
  })

  afterEach(() => {
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.OPERATOR_WALLETS
    delete process.env.SIVEL3_NOTES_KEY
    delete process.env.DOCUMENTER_WALLETS
    delete process.env.SIVEL3_CREDITS_SECRET
  })

  it('exige sesión de operador y no acepta x-credits-secret', async () => {
    delete process.env.OPERATOR_WALLETS
    expect((await pedir('21', {})).res.status).toBe(503)

    process.env.OPERATOR_WALLETS = OPERADOR
    expect((await pedir('21', {})).res.status).toBe(401)
    expect((await pedir('21', { 'x-credits-secret': 'otro' })).res.status).toBe(401)
    expect((await pedir('21', { cookie: cookieDe(OTRA) })).res.status).toBe(403)
  })

  it('falla cerrado si falta la llave de notas', async () => {
    delete process.env.SIVEL3_NOTES_KEY
    const { res, body } = await pedir()
    expect(res.status).toBe(503)
    expect(body.code).toBe('notas_no_configuradas')
  })

  it('devuelve 404 si no hay nota para la prealerta', async () => {
    const { res, body } = await pedir()
    expect(res.status).toBe(404)
    expect(body.code).toBe('no_existe')
  })

  it('descifra la nota para el operador y no la cachea', async () => {
    const cifrada = cifrarNota('Notas privadas de prueba')
    estado.db = crearDb({
      pre_alert_id: 21,
      kind: 'proposal',
      ...cifrada,
      created_at: new Date('2026-12-17T10:00:00Z'),
      updated_at: new Date('2026-12-17T10:00:00Z'),
    })
    const { res, body } = await pedir()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(body).toMatchObject({
      pre_alert_id: 21,
      kind: 'proposal',
      notes: 'Notas privadas de prueba',
    })
    expect(JSON.stringify(body)).not.toContain(cifrada.ciphertext)
  })

  it('permite al documentador autorizado leer la nota para calificar la alerta', async () => {
    process.env.DOCUMENTER_WALLETS = DOCUMENTADOR.address.toLowerCase()
    const cifrada = cifrarNota('Notas para revisión del documentador')
    estado.db = crearDb({
      pre_alert_id: 21,
      kind: 'proposal',
      ...cifrada,
      created_at: new Date('2026-12-17T10:00:00Z'),
      updated_at: new Date('2026-12-17T10:00:00Z'),
    })
    const timestamp = Math.floor(Date.now() / 1000)
    const nonce = randomUUID()
    const signature = await DOCUMENTADOR.signMessage({
      message: `nota:21:${timestamp}:${nonce}`,
    })
    const { GET } = await import('@/app/api/operator/citizen-notes/[preAlertId]/route')
    const res = await (GET as any)(
      new NextRequest('http://localhost/api/operator/citizen-notes/21', {
        headers: {
          'x-documenter-address': DOCUMENTADOR.address.toLowerCase(),
          'x-documenter-signature': signature,
          'x-documenter-timestamp': String(timestamp),
          'x-documenter-nonce': nonce,
        },
      }),
      { params: Promise.resolve({ preAlertId: '21' }) },
    )
    expect(res.status).toBe(200)
    expect((await res.json()).notes).toBe('Notas para revisión del documentador')
  })
})
