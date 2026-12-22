import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount } from 'viem/accounts'
import { createHash, randomUUID } from 'node:crypto'

import { crearCookieSesion } from '@/lib/sesion'

const LLAVE = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const CUENTA = privateKeyToAccount(LLAVE)
const OTRA = privateKeyToAccount('0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6')
const SECRETO = 'secreto-creditos-1234567890'
const SECRETO_SESION = 'secreto-sesion-de-pruebas-32-caracteres'

const estado = (globalThis as unknown as Record<string, any>).__apelacionesPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__apelacionesPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__apelacionesPrueba.db,
}))

function pick(row: Record<string, any>, cols: string[] | null) {
  if (!cols) return { ...row }
  const out: Record<string, any> = {}
  for (const col of cols) out[col] = row[col]
  return out
}

function matches(row: Record<string, any>, conds: [string, string, unknown][]) {
  return conds.every(([col, op, value]) => {
    if (op === '=') return row[col] === value
    if (op === 'in') return Array.isArray(value) && value.includes(row[col])
    return false
  })
}

function crearDb() {
  const notificaciones: any[] = []
  const capturado: Record<string, any> = {}
  let nextId = 1
  const db: any = {
    insertInto(table: string) {
      let valores: any
      let conflicto: string[] | null = null
      let columnas: string[] | null = null
      const cadena: any = {
        values: (v: any) => {
          valores = v
          if (table === 'notifications') capturado.valores = v
          return cadena
        },
        onConflict: (cb: any) => {
          const oc: any = {
            columns: (cols: string[]) => {
              conflicto = cols
              return oc
            },
            doNothing: () => oc,
          }
          cb(oc)
          return cadena
        },
        returning: (cols: string[]) => {
          columnas = cols
          return cadena
        },
        executeTakeFirst: async () => {
          if (conflicto && notificaciones.some((f) => conflicto!.every((c) => f[c] === valores[c]))) {
            return undefined
          }
          const fila = {
            id: nextId++,
            is_read: false,
            read_at: null,
            created_at: new Date(),
            ...valores,
          }
          notificaciones.push(fila)
          return pick(fila, columnas)
        },
      }
      return cadena
    },
    selectFrom(table: string) {
      const conds: [string, string, unknown][] = []
      let columnas: string[] | null = null
      let cuenta: string | null = null
      const cadena: any = {
        select: (cols: unknown) => {
          if (typeof cols === 'function') {
            cuenta = 'id'
            ;(cols as any)({ fn: { count: () => ({ as: () => ({ count: true }) }) } })
          } else {
            columnas = Array.isArray(cols) ? cols : [cols as string]
          }
          return cadena
        },
        where: (col: string, op: string, value: unknown) => {
          conds.push([col, op, value])
          return cadena
        },
        orderBy: () => cadena,
        limit: () => cadena,
        offset: () => cadena,
        executeTakeFirst: async () => (await cadena.execute())[0],
        execute: async () => {
          const filas = table === 'notifications' ? notificaciones.filter((f) => matches(f, conds)) : []
          if (cuenta) return [{ total: filas.length }]
          return filas.slice().reverse().map((f) => pick(f, columnas))
        },
      }
      return cadena
    },
    updateTable(table: string) {
      let cambios: any = {}
      const conds: [string, string, unknown][] = []
      const cadena: any = {
        set: (v: any) => {
          cambios = v
          return cadena
        },
        where: (col: string, op: string, value: unknown) => {
          conds.push([col, op, value])
          return cadena
        },
        execute: async () => {
          let n = 0
          for (const f of table === 'notifications' ? notificaciones : []) {
            if (!matches(f, conds)) continue
            Object.assign(f, cambios)
            n += 1
          }
          return { numUpdatedRows: n }
        },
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

function cookieDe(wallet: string): string {
  const cookie = crearCookieSesion({ wallet: wallet.toLowerCase() })
  if (!cookie) throw new Error('cookie de sesión no creada')
  return `sivel3_sesion=${cookie.value}`
}

describe('POST /api/propuestas/apelacion y notificaciones del operador', () => {
  beforeEach(() => {
    const fake = crearDb()
    estado.db = fake.db
    estado.fake = fake
    process.env.SIVEL3_CREDITS_SECRET = SECRETO
    process.env.OPERATOR_WALLETS = CUENTA.address.toLowerCase()
    process.env.SIVEL3_SESSION_SECRET = SECRETO_SESION
  })

  afterEach(() => {
    delete process.env.SIVEL3_CREDITS_SECRET
    delete process.env.OPERATOR_WALLETS
    delete process.env.SIVEL3_SESSION_SECRET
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
      type: 'propuesta_apelacion',
      recipient: 'operator',
      title: 'Apelación de propuesta sin caso',
    })
    expect(JSON.parse(estado.fake.capturado.valores.payload)).toMatchObject({
      wallet: CUENTA.address.toLowerCase(),
      url: 'https://ejemplo.test/nota',
    })

    const { GET } = await import('@/app/api/notifications/route')
    const listado = await (GET as any)(
      new NextRequest('http://localhost/api/notifications', {
        headers: { cookie: cookieDe(CUENTA.address) },
      }),
    )
    expect(listado.status).toBe(200)
    const body = await listado.json()
    expect(body.notifications).toHaveLength(1)
    expect(body.notifications[0].type).toBe('propuesta_apelacion')
    expect(body.unread).toBe(1)
  })

  it('exige firma en la apelación y no acepta x-credits-secret en el listado', async () => {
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
    const sinSesion = await (GET as any)(new NextRequest('http://localhost/api/notifications'))
    expect(sinSesion.status).toBe(401)
    const conSecreto = await (GET as any)(
      new NextRequest('http://localhost/api/notifications', {
        headers: { 'x-credits-secret': SECRETO },
      }),
    )
    expect(conSecreto.status).toBe(401)
  })

  it('una billetera de OPERATOR_WALLETS con sesión lista las notificaciones, sin secreto', async () => {
    const { POST } = await import('@/app/api/propuestas/apelacion/route')
    const cuerpo = JSON.stringify({ url: 'https://ejemplo.test/nota' })
    const appealed = await (POST as any)(
      new NextRequest('http://localhost/api/propuestas/apelacion', {
        method: 'POST',
        headers: await firmar(cuerpo),
        body: cuerpo,
      }),
    )
    expect(appealed.status).toBe(201)
    delete process.env.SIVEL3_CREDITS_SECRET

    const { GET } = await import('@/app/api/notifications/route')
    const listado = await (GET as any)(
      new NextRequest('http://localhost/api/notifications', {
        headers: { cookie: cookieDe(CUENTA.address) },
      }),
    )
    expect(listado.status).toBe(200)
    const body = await listado.json()
    expect(body.notifications).toHaveLength(1)
    expect(body.notifications[0].type).toBe('propuesta_apelacion')
  })

  it('rechaza una sesión de una billetera que no está en OPERATOR_WALLETS', async () => {
    const { GET } = await import('@/app/api/notifications/route')
    const res = await (GET as any)(
      new NextRequest('http://localhost/api/notifications', {
        headers: { cookie: cookieDe(OTRA.address) },
      }),
    )
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('no_operador')
  })

  it('responde 503 si no hay billeteras de operador configuradas', async () => {
    delete process.env.OPERATOR_WALLETS
    const { GET } = await import('@/app/api/notifications/route')
    const res = await (GET as any)(new NextRequest('http://localhost/api/notifications'))
    expect(res.status).toBe(503)
  })
})
