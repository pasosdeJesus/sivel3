import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Kysely } from 'kysely'

import {
  CHURCH_FUND_ENV,
  RESTORATION_FUND_KEY_ENV,
  TREASURY_KEY_ENV,
} from '@/lib/fondos'
import {
  TOPE_MENSUAL_ENV,
  procesarTopeMensual,
  resumenTopeMensual,
  type TopeDeps,
} from '@/lib/topeIngresos'

const LLAVE_TESORO = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const LLAVE_FONDO = '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a'
const IGLESIAS = '0x1111111111111111111111111111111111111111'
const AHORA = new Date('2026-12-16T12:00:00Z')

interface Tablas {
  credit_ledger: any[]
  region: any[]
  income_cap_period: any[]
  income_cap_transfer: any[]
}

function crearDb() {
  const tablas: Tablas = {
    credit_ledger: [],
    region: [{ id: 1 }, { id: 2 }],
    income_cap_period: [],
    income_cap_transfer: [],
  }
  let siguientePeriodo = 1
  let siguienteTransferencia = 1

  const filtrar = (nombre: keyof Tablas, filtros: [string, string, any][]) =>
    tablas[nombre].filter((fila) =>
      filtros.every(([col, op, valor]) => {
        const actual = fila[col]
        if (op === '=') return String(actual) === String(valor)
        if (op === '>=') return new Date(actual).getTime() >= new Date(valor).getTime()
        if (op === '<') return new Date(actual).getTime() < new Date(valor).getTime()
        return true
      }),
    )

  const cadenaSelect = (nombre: keyof Tablas) => {
    const filtros: [string, string, any][] = []
    let orden: string | null = null
    let limite = 1000
    const b: any = {
      selectAll: () => b,
      select: () => b,
      where: (col: string, op: string, valor: any) => {
        filtros.push([col, op, valor])
        return b
      },
      orderBy: (col: string) => {
        orden = col
        return b
      },
      limit: (n: number) => {
        limite = n
        return b
      },
      executeTakeFirst: async () => {
        const fila = filtrar(nombre, filtros)[0]
        return fila ? { ...fila } : undefined
      },
      execute: async () => {
        let filas = filtrar(nombre, filtros)
        if (orden) filas = [...filas].sort((a, b) => Number(a[orden!]) - Number(b[orden!]))
        return filas.slice(0, limite).map((f) => ({ ...f }))
      },
    }
    return b
  }

  const cadenaInsert = (nombre: keyof Tablas) => {
    let valores: any
    let conflicto: string | null = null
    const b: any = {
      values: (v: any) => {
        valores = v
        return b
      },
      onConflict: (cb: any) => {
        const oc: any = {
          column: (col: string) => {
            conflicto = col
            return oc
          },
          doNothing: () => oc,
        }
        cb(oc)
        return b
      },
      returning: () => b,
      executeTakeFirst: async () => {
        if (nombre === 'income_cap_period') {
          const existe = tablas.income_cap_period.find((p) => p.period === valores.period)
          if (existe) return undefined
          const fila = { id: siguientePeriodo++, ...valores, status: valores.status ?? 'calculado' }
          tablas.income_cap_period.push(fila)
          return { id: fila.id }
        }
        if (nombre === 'income_cap_transfer' && conflicto === 'reference') {
          const existe = tablas.income_cap_transfer.find((t) => t.reference === valores.reference)
          if (existe) return undefined
          const fila = {
            id: siguienteTransferencia++,
            ...valores,
            status: valores.status ?? 'pendiente',
            tx_hash: null,
            error: null,
          }
          tablas.income_cap_transfer.push(fila)
          return { id: fila.id }
        }
        return undefined
      },
      execute: async () => {
        if (nombre === 'income_cap_period') {
          if (tablas.income_cap_period.some((p) => p.period === valores.period)) return
          tablas.income_cap_period.push({
            id: siguientePeriodo++,
            ...valores,
            status: valores.status ?? 'calculado',
          })
          return
        }
        if (nombre === 'income_cap_transfer') {
          if (tablas.income_cap_transfer.some((t) => t.reference === valores.reference)) return
          tablas.income_cap_transfer.push({
            id: siguienteTransferencia++,
            ...valores,
            status: valores.status ?? 'pendiente',
            tx_hash: null,
            error: null,
          })
        }
      },
    }
    return b
  }

  const cadenaUpdate = (nombre: keyof Tablas) => {
    let cambios: any = {}
    const filtros: [string, string, any][] = []
    let conReturning = false
    const b: any = {
      set: (v: any) => {
        cambios = v
        return b
      },
      where: (col: string, op: string, valor: any) => {
        filtros.push([col, op, valor])
        return b
      },
      returning: () => {
        conReturning = true
        return b
      },
      executeTakeFirst: async () => {
        const fila = filtrar(nombre, filtros)[0]
        if (!fila) return undefined
        Object.assign(fila, cambios)
        return conReturning ? { id: fila.id } : undefined
      },
      execute: async () => {
        for (const fila of filtrar(nombre, filtros)) Object.assign(fila, cambios)
      },
    }
    return b
  }

  const db = {
    selectFrom: (nombre: string) => cadenaSelect(nombre as keyof Tablas),
    insertInto: (nombre: string) => cadenaInsert(nombre as keyof Tablas),
    updateTable: (nombre: string) => cadenaUpdate(nombre as keyof Tablas),
  }
  return { db: db as unknown as Kysely<any>, tablas }
}

function depsFalso() {
  const transferencias: any[] = []
  const regionales: any[] = []
  const deps: TopeDeps = {
    transferir: vi.fn(async (op) => {
      transferencias.push(op)
      return `0x${(transferencias.length).toString(16).padStart(64, '0')}`
    }),
    transferirRegion: vi.fn(async (op) => {
      regionales.push(op)
      return `0x${regionales.length.toString(16).padStart(64, '0')}`
    }),
    ahora: () => AHORA,
  }
  return { deps, transferencias, regionales }
}

describe('tope mensual de ingresos y reparto del excedente (R-#75)', () => {
  beforeEach(() => {
    process.env[CHURCH_FUND_ENV] = IGLESIAS
    process.env[RESTORATION_FUND_KEY_ENV] = LLAVE_FONDO
    process.env[TREASURY_KEY_ENV] = LLAVE_TESORO
    process.env[TOPE_MENSUAL_ENV] = '1500'
  })

  afterEach(() => {
    delete process.env[CHURCH_FUND_ENV]
    delete process.env[RESTORATION_FUND_KEY_ENV]
    delete process.env[TREASURY_KEY_ENV]
    delete process.env[TOPE_MENSUAL_ENV]
  })

  it('por debajo del tope no hay excedente ni transferencias', async () => {
    const { db, tablas } = crearDb()
    tablas.credit_ledger.push({ reason: 'compra', usdt_micro: '1000000000', created_at: new Date('2026-12-05T00:00:00Z') })
    const { deps, transferencias, regionales } = depsFalso()

    const resumen = await procesarTopeMensual(db, '2026-12', deps)
    expect(resumen).toMatchObject({
      period: '2026-12',
      base_income_usdt: 1000,
      pdj_share_usdt: 300,
      cap_usdt: 1500,
      surplus_usdt: 0,
      status: 'sin_excedente',
    })
    expect(resumen.transfers).toEqual([])
    expect(transferencias).toHaveLength(0)
    expect(regionales).toHaveLength(0)
  })

  it('por encima del tope reparte 30% - 1500 entre restauración, iglesias y regiones', async () => {
    const { db, tablas } = crearDb()
    tablas.credit_ledger.push({ reason: 'compra', usdt_micro: '10000000000', created_at: new Date('2026-12-05T00:00:00Z') })
    // Compras de otro mes no cuentan.
    tablas.credit_ledger.push({ reason: 'compra', usdt_micro: '9000000000', created_at: new Date('2026-11-30T23:59:59Z') })
    const { deps, transferencias, regionales } = depsFalso()

    const resumen = await procesarTopeMensual(db, '2026-12', deps)
    expect(resumen).toMatchObject({
      base_income_usdt: 10000,
      pdj_share_usdt: 3000,
      cap_usdt: 1500,
      surplus_usdt: 1500,
      status: 'distribuido',
    })
    expect(transferencias).toHaveLength(2)
    expect(regionales).toHaveLength(2)
    expect(transferencias.map((t) => t.hacia).sort()).toEqual([IGLESIAS, expect.any(String)].sort())
    expect(regionales.map((r) => r.regionId).sort()).toEqual([1, 2])
    for (const t of [...transferencias, ...regionales]) {
      expect(t.montoMicro).toBe(375_000_000n)
    }
    expect(resumen.transfers).toHaveLength(4)
    expect(resumen.transfers.every((t) => t.status === 'enviada')).toBe(true)
    expect(resumen.transfers.map((t) => t.amount_usdt)).toEqual([375, 375, 375, 375])
  })

  it('es idempotente al reprocesar el mismo mes', async () => {
    const { db, tablas } = crearDb()
    tablas.credit_ledger.push({ reason: 'compra', usdt_micro: '10000000000', created_at: new Date('2026-12-05T00:00:00Z') })
    const { deps, transferencias, regionales } = depsFalso()

    await procesarTopeMensual(db, '2026-12', deps)
    const segunda = await procesarTopeMensual(db, '2026-12', deps)
    expect(segunda.status).toBe('distribuido')
    expect(tablas.income_cap_period).toHaveLength(1)
    expect(tablas.income_cap_transfer).toHaveLength(4)
    expect(transferencias).toHaveLength(2)
    expect(regionales).toHaveLength(2)
  })

  it('deja el reparto pendiente y auditable si falta la llave de tesorería', async () => {
    delete process.env[TREASURY_KEY_ENV]
    const { db, tablas } = crearDb()
    tablas.credit_ledger.push({ reason: 'compra', usdt_micro: '10000000000', created_at: new Date('2026-12-05T00:00:00Z') })
    const { deps, transferencias } = depsFalso()

    const resumen = await procesarTopeMensual(db, '2026-12', deps)
    expect(resumen.status).toBe('pendiente')
    expect(resumen.transfers).toHaveLength(4)
    expect(resumen.transfers.every((t) => t.status === 'pendiente')).toBe(true)
    expect(resumen.transfers.every((t) => t.error === 'sin_llave_tesoreria')).toBe(true)
    expect(transferencias).toHaveLength(0)
  })

  it('resumenTopeMensual lee lo calculado y rechaza periodos inválidos', async () => {
    const { db, tablas } = crearDb()
    tablas.credit_ledger.push({ reason: 'compra', usdt_micro: '1000000000', created_at: new Date('2026-12-05T00:00:00Z') })
    const { deps } = depsFalso()
    await procesarTopeMensual(db, '2026-12', deps)
    expect(await resumenTopeMensual(db, '2026-12')).toMatchObject({
      base_income_usdt: 1000,
      surplus_usdt: 0,
    })
    expect(await resumenTopeMensual(db, '2026-11')).toBeNull()
    await expect(resumenTopeMensual(db, '2026-13')).rejects.toThrow('periodo inválido')
  })
})
