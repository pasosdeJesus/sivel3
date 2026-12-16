import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount } from 'viem/accounts'
import { createHash, randomUUID } from 'node:crypto'

const LLAVE = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const CUENTA = privateKeyToAccount(LLAVE)
const SECRETO = 'secreto-creditos-1234567890'

const estado = (globalThis as unknown as Record<string, any>).__apelacionesPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__apelacionesPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__apelacionesPrueba.db,
}))

function crearDb() {
  const notificaciones: any[] = []
  const capturado: Record<string, any> = {}
  const db: any = {
    insertInto() {
      let valores: any
      const cadena: any = {
        values: (v: any) => {
          valores = v
          capturado.valores = v
          return cadena
        },
        returning: () => cadena,
        executeTakeFirst: async () => {
          const fila = { id: notificaciones.length + 1, ...valores }
          notificaciones.push(fila)
          return { id: fila.id, kind: fila.kind }
        },
      }
      return cadena
    },
    selectFrom() {
      const cadena: any = {
        select: () => cadena,
        where: () => cadena,
        orderBy: () => cadena,
        limit: () => cadena,
        execute: async () => notificaciones.slice().reverse(),
      }
      return cadena
    },
  }
  return { db, notificaciones, capturado }
}

function sha256Hex(texto: string): string {
  return createHash('sha256').update(texto).digest('hex')
}

async function firmar(cuerpo: string) {
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = randomUUID()
  const mensaje = `apelacion:${sha256Hex(cuerpo)}:${timestamp}:${nonce}`
  const signature = await CUENTA.signMessage({ message: mensaje })
  return {
    'content-type': 'application/json',
    'x-citizen-address': CUENTA.address.toLowerCase(),
    'x-citizen-signature': signature,
    'x-citizen-timestamp': String(timestamp),
    'x-citizen-nonce': nonce,
  }
}

describe('POST /api/propuestas/apelacion y notificaciones del operador', () => {
  beforeEach(() => {
    const fake = crearDb()
    estado.db = fake.db
    estado.fake = fake
    process.env.SIVEL3_CREDITS_SECRET = SECRETO
  })

  afterEach(() => {
    delete process.env.SIVEL3_CREDITS_SECRET
  })

  it('crea una notificación para el operador con la propuesta apelada', async () => {
    const { POST } = await import('@/app/api/propuestas/apelacion/route')
    const cuerpo = JSON.stringify({ url: 'https://ejemplo.test/nota', texto: null })
    const res = await (POST as any)(
      new NextRequest('http://localhost/api/propuestas/apelacion', {
        method: 'POST',
        headers: await firmar(cuerpo),
        body: cuerpo,
      }),
    )
    expect(res.status).toBe(201)
    expect((await res.json()).notification_id).toBe(1)

    expect(estado.fake.capturado.valores).toMatchObject({
      kind: 'propuesta_apelacion',
      recipient: 'operator',
      wallet: CUENTA.address.toLowerCase(),
      title: 'Apelación de propuesta sin caso',
    })
    expect(JSON.parse(estado.fake.capturado.valores.payload)).toMatchObject({
      url: 'https://ejemplo.test/nota',
    })

    const { GET } = await import('@/app/api/notifications/route')
    const listado = await (GET as any)(
      new NextRequest('http://localhost/api/notifications', {
        headers: { 'x-credits-secret': SECRETO },
      }),
    )
    expect(listado.status).toBe(200)
    const body = await listado.json()
    expect(body.notifications).toHaveLength(1)
    expect(body.notifications[0].kind).toBe('propuesta_apelacion')
  })

  it('exige firma y datos en la apelación y secreto en el listado', async () => {
    const { POST } = await import('@/app/api/propuestas/apelacion/route')
    const cuerpo = JSON.stringify({ url: 'https://ejemplo.test/nota' })
    const sinFirma = await (POST as any)(
      new NextRequest('http://localhost/api/propuestas/apelacion', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: cuerpo,
      }),
    )
    expect(sinFirma.status).toBe(401)

    const { GET } = await import('@/app/api/notifications/route')
    const sinSecreto = await (GET as any)(new NextRequest('http://localhost/api/notifications'))
    expect(sinSecreto.status).toBe(401)
  })
})
