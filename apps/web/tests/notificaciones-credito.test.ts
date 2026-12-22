import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import {
  notificarBonoBienvenida,
  notificarCuotaMensual,
  sincronizarNotificacionesCredito,
  TIPO_NOTIFICACION_BIENVENIDA,
  TIPO_NOTIFICACION_CUOTA,
  TITULO_BONO_BIENVENIDA,
  TITULO_CUOTA_MENSUAL,
} from '@/lib/notificacionesCredito'
import { crearCookieSesion } from '@/lib/sesion'

const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'
const SECRETO_SESION = 'secreto-sesion-de-pruebas-32-caracteres'

const estado = (globalThis as unknown as Record<string, any>).__notificacionesPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__notificacionesPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__notificacionesPrueba.db,
}))

function pick(row: Record<string, any>, cols: string[] | null) {
  if (!cols) return { ...row }
  const out: Record<string, any> = {}
  for (const col of cols) out[col] = row[col]
  return out
}

function matches(
  row: Record<string, any>,
  conds: Array<[string, string, unknown]>,
): boolean {
  return conds.every(([col, op, value]) => {
    const actual = row[col]
    if (op === '=') return actual === value
    if (op === '>') return Number(actual) > Number(value)
    if (op === 'in') return Array.isArray(value) && value.includes(actual)
    return false
  })
}

function crearDb(ledgerRows: Record<string, any>[] = []) {
  const notifications: Record<string, any>[] = []
  let nextId = 1
  const db: any = {
    selectFrom(table: string) {
      const conds: Array<[string, string, unknown]> = []
      let columnas: string[] | null = null
      let cuenta = false
      let order: Array<[string, string]> = []
      let limitValue: number | null = null
      let offsetValue = 0
      const cadena: any = {
        select(cols: unknown) {
          if (typeof cols === 'function') {
            cuenta = true
            ;(cols as any)({ fn: { count: () => ({ as: () => ({ count: true }) }) } })
          } else {
            columnas = Array.isArray(cols) ? cols : [cols as string]
          }
          return cadena
        },
        where(col: string, op: string, value: unknown) {
          conds.push([col, op, value])
          return cadena
        },
        orderBy(col: string, dir: string = 'asc') {
          order.push([col, dir])
          return cadena
        },
        limit(n: number) {
          limitValue = n
          return cadena
        },
        offset(n: number) {
          offsetValue = n
          return cadena
        },
        executeTakeFirst: async () => (await cadena.execute())[0],
        execute: async () => {
          let filas = (table === 'credit_ledger' ? ledgerRows : notifications).filter((f) =>
            matches(f, conds),
          )
          if (table === 'notifications') {
            for (const [col, dir] of [...order].reverse()) {
              filas = [...filas].sort((a, b) => {
                const av = a[col]
                const bv = b[col]
                if (av === bv) return 0
                return (av < bv ? -1 : 1) * (dir === 'desc' ? -1 : 1)
              })
            }
            if (offsetValue) filas = filas.slice(offsetValue)
            if (limitValue != null) filas = filas.slice(0, limitValue)
          } else if (limitValue != null) {
            filas = filas.slice(0, limitValue)
          }
          if (cuenta) return [{ total: filas.length }]
          return filas.map((f) => pick(f, columnas))
        },
      }
      return cadena
    },
    insertInto(table: string) {
      let valores: Record<string, any>
      let conflicto: string[] | null = null
      let columnas: string[] | null = null
      const cadena: any = {
        values(v: Record<string, any>) {
          valores = v
          return cadena
        },
        onConflict(cb: (oc: any) => unknown) {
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
        returning(cols: string[]) {
          columnas = cols
          return cadena
        },
        async executeTakeFirst() {
          if (table !== 'notifications') return { id: 1 }
          if (
            conflicto &&
            notifications.some((n) => conflicto!.every((c) => n[c] === valores[c]))
          ) {
            return undefined
          }
          const fila = {
            id: nextId++,
            is_read: false,
            read_at: null,
            created_at: new Date(),
            ...valores,
          }
          notifications.push(fila)
          return pick(fila, columnas)
        },
      }
      return cadena
    },
    updateTable(table: string) {
      let cambios: Record<string, any> = {}
      const conds: Array<[string, string, unknown]> = []
      const cadena: any = {
        set(v: Record<string, any>) {
          cambios = v
          return cadena
        },
        where(col: string, op: string, value: unknown) {
          conds.push([col, op, value])
          return cadena
        },
        async execute() {
          let n = 0
          for (const fila of table === 'notifications' ? notifications : []) {
            if (!matches(fila, conds)) continue
            Object.assign(fila, cambios)
            n += 1
          }
          return { numUpdatedRows: n }
        },
      }
      return cadena
    },
  }
  return { db, notifications }
}

function cookieDe(wallet: string): string {
  const cookie = crearCookieSesion({ wallet })
  if (!cookie) throw new Error('cookie de sesión no creada')
  return `sivel3_sesion=${cookie.value}`
}

describe('notificaciones de créditos (R-#90)', () => {
  beforeEach(() => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO_SESION
    const fake = crearDb()
    estado.db = fake.db
    estado.fake = fake
  })

  afterEach(() => {
    delete process.env.SIVEL3_SESSION_SECRET
  })

  it('avisa la cuota mensual una sola vez por periodo y omite acreditado 0', async () => {
    const { db, notifications } = crearDb()
    expect(await notificarCuotaMensual(db, WALLET, { periodo: '2026-12', acreditado: 0 })).toBe(false)

    const primera = await notificarCuotaMensual(db, WALLET, {
      periodo: '2026-12',
      acreditado: 100,
    })
    const repetida = await notificarCuotaMensual(db, WALLET, {
      periodo: '2026-12',
      acreditado: 100,
    })

    expect(primera).toBe(true)
    expect(repetida).toBe(false)
    expect(notifications).toHaveLength(1)
    expect(notifications[0]).toMatchObject({
      recipient: `wallet:${WALLET}`,
      type: TIPO_NOTIFICACION_CUOTA,
      title: TITULO_CUOTA_MENSUAL,
      ref_key: `cuota:2026-12:${WALLET}`,
    })
    expect(JSON.parse(notifications[0].payload)).toMatchObject({
      creditos: 100,
      periodo: '2026-12',
      regla: 'cuota:mensual',
    })
  })

  it('avisa el bono de bienvenida una sola vez por billetera', async () => {
    const { db, notifications } = crearDb()
    expect(await notificarBonoBienvenida(db, WALLET)).toBe(true)
    expect(await notificarBonoBienvenida(db, WALLET)).toBe(false)
    expect(notifications).toHaveLength(1)
    expect(notifications[0]).toMatchObject({
      recipient: `wallet:${WALLET}`,
      type: TIPO_NOTIFICACION_BIENVENIDA,
      title: TITULO_BONO_BIENVENIDA,
      ref_key: `bienvenida:${WALLET}`,
    })
  })

  it('repara avisos faltantes desde el libro mayor sin duplicar', async () => {
    const { db, notifications } = crearDb([
      { wallet: WALLET, delta: 100, reason: 'cuota', reference: `cuota:2026-12:${WALLET}` },
      { wallet: WALLET, delta: 400, reason: 'bienvenida', reference: `bienvenida:${WALLET}` },
      { wallet: WALLET, delta: 0, reason: 'cuota', reference: `cuota:2026-11:${WALLET}` },
    ])
    expect(await sincronizarNotificacionesCredito(db, WALLET)).toBe(2)
    expect(notifications).toHaveLength(2)
    expect(await sincronizarNotificacionesCredito(db, WALLET)).toBe(0)
    expect(notifications).toHaveLength(2)
  })

  it('GET /api/notifications/me requiere sesión y lista las notificaciones de la billetera', async () => {
    const { db, notifications } = crearDb([
      { wallet: WALLET, delta: 100, reason: 'cuota', reference: `cuota:2026-12:${WALLET}` },
    ])
    estado.db = db
    const { GET } = await import('@/app/api/notifications/me/route')

    const sinSesion = await (GET as any)(new NextRequest('http://localhost/api/notifications/me'))
    expect(sinSesion.status).toBe(401)

    const res = await (GET as any)(
      new NextRequest('http://localhost/api/notifications/me', {
        headers: { cookie: cookieDe(WALLET) },
      }),
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.notifications).toHaveLength(1)
    expect(body.notifications[0].type).toBe(TIPO_NOTIFICACION_CUOTA)
    expect(body.unread).toBe(1)
    expect(notifications).toHaveLength(1)
  })

  it('POST /api/notifications/me/read marca todas o solo las indicadas', async () => {
    const { db, notifications } = crearDb()
    estado.db = db
    notifications.push(
      { id: 1, recipient: `wallet:${WALLET}`, type: 'a', title: 'A', ref_key: 'r1', is_read: false, read_at: null, created_at: new Date() },
      { id: 2, recipient: `wallet:${WALLET}`, type: 'b', title: 'B', ref_key: 'r2', is_read: false, read_at: null, created_at: new Date() },
    )
    const { POST } = await import('@/app/api/notifications/me/read/route')

    const sinSesion = await (POST as any)(
      new NextRequest('http://localhost/api/notifications/me/read', { method: 'POST' }),
    )
    expect(sinSesion.status).toBe(401)

    const una = await (POST as any)(
      new NextRequest('http://localhost/api/notifications/me/read', {
        method: 'POST',
        headers: { cookie: cookieDe(WALLET), 'content-type': 'application/json' },
        body: JSON.stringify({ id: 1 }),
      }),
    )
    expect(una.status).toBe(200)
    expect((await una.json()).actualizadas).toBe(1)
    expect(notifications[0].is_read).toBe(true)
    expect(notifications[1].is_read).toBe(false)

    const todas = await (POST as any)(
      new NextRequest('http://localhost/api/notifications/me/read', {
        method: 'POST',
        headers: { cookie: cookieDe(WALLET) },
      }),
    )
    expect(todas.status).toBe(200)
    expect((await todas.json()).actualizadas).toBe(1)
    expect(notifications.every((n) => n.is_read)).toBe(true)
  })
})
