import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Kysely } from 'kysely'

import { TREASURY_KEY_ENV } from '@/lib/fondos'
import {
  PORCENTAJE_FONDOS_REGIONALES,
  procesarParticipacionesRegionalesPendientes,
  registrarParticipacionRegionalCompra,
  type FondosRegionalesDeps,
} from '@/lib/fondosRegionales'

const LLAVE_TESORO = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'

function crearDb() {
  const shares: any[] = []
  const regiones = [{ id: 1 }, { id: 2 }]
  const filtrar = (filtros: [string, string, any][]) =>
    shares.filter((f) => filtros.every(([c, op, v]) => (op === '=' ? String(f[c]) === String(v) : true)))
  let siguiente = 1
  const db: any = {
    selectFrom: (tabla: string) => {
      const filtros: [string, string, any][] = []
      let conLimit = 100
      const b: any = {
        select: () => b,
        selectAll: () => b,
        where: (c: string, op: string, v: any) => {
          filtros.push([c, op, v])
          return b
        },
        orderBy: () => b,
        limit: (n: number) => {
          conLimit = n
          return b
        },
        execute: async () => {
          if (tabla === 'region') return regiones
          return filtrar(filtros).slice(0, conLimit).map((f) => ({ ...f }))
        },
        executeTakeFirst: async () => {
          const fila = filtrar(filtros)[0]
          return fila ? { ...fila } : undefined
        },
      }
      return b
    },
    insertInto: (tabla: string) => {
      let valores: any
      const b: any = {
        values: (v: any) => {
          valores = v
          return b
        },
        onConflict: () => b,
        execute: async () => {
          if (tabla !== 'regional_share_transfer') return
          if (shares.some((s) => s.source_tx_hash === valores.source_tx_hash && s.region_id === valores.region_id)) return
          shares.push({ id: siguiente++, tx_hash: null, error: null, ...valores })
        },
      }
      return b
    },
    updateTable: () => {
      let cambios: any = {}
      const filtros: [string, string, any][] = []
      let conReturning = false
      const b: any = {
        set: (v: any) => {
          cambios = v
          return b
        },
        where: (c: string, op: string, v: any) => {
          filtros.push([c, op, v])
          return b
        },
        returning: () => {
          conReturning = true
          return b
        },
        executeTakeFirst: async () => {
          const fila = filtrar(filtros)[0]
          if (!fila) return undefined
          Object.assign(fila, cambios)
          return conReturning ? { id: fila.id } : undefined
        },
        execute: async () => {
          for (const fila of filtrar(filtros)) Object.assign(fila, cambios)
        },
      }
      return b
    },
  }
  return { db: db as Kysely<any>, shares }
}

describe('participación regional del 30 % de compras de créditos (R-#78)', () => {
  beforeEach(() => {
    process.env[TREASURY_KEY_ENV] = LLAVE_TESORO
  })
  afterEach(() => {
    delete process.env[TREASURY_KEY_ENV]
  })

  it('reparte 30% entre regiones activas y es idempotente por transacción', async () => {
    const { db, shares } = crearDb()
    const transferencias: any[] = []
    const deps: FondosRegionalesDeps = {
      transferirRegion: vi.fn(async (op) => {
        transferencias.push(op)
        return '0x' + 'a'.repeat(64)
      }),
      ahora: () => new Date('2026-12-16T00:00:00Z'),
    }

    const res = await registrarParticipacionRegionalCompra(
      db,
      { txHash: '0x' + 'b'.repeat(64), montoUSDT: 10 },
      deps,
    )
    expect(PORCENTAJE_FONDOS_REGIONALES).toBe(30)
    expect(res).toEqual({ enviadas: 2, pendientes: 0 })
    // 30% de 10 USDT = 3 USDT, 1.5 USDT por región.
    expect(transferencias.map((t) => t.montoMicro)).toEqual([1_500_000n, 1_500_000n])
    expect(shares).toHaveLength(2)
    expect(shares.every((s) => s.status === 'enviada')).toBe(true)

    await registrarParticipacionRegionalCompra(
      db,
      { txHash: '0x' + 'b'.repeat(64), montoUSDT: 10 },
      deps,
    )
    expect(shares).toHaveLength(2)
    expect(transferencias).toHaveLength(2)
  })

  it('deja pendiente sin llave de tesorería y reintenta después', async () => {
    delete process.env[TREASURY_KEY_ENV]
    const { db, shares } = crearDb()
    const deps: FondosRegionalesDeps = {
      transferirRegion: vi.fn(async () => '0x' + 'c'.repeat(64)),
      ahora: () => new Date('2026-12-16T00:00:00Z'),
    }
    const res = await registrarParticipacionRegionalCompra(
      db,
      { txHash: '0x' + 'd'.repeat(64), montoUSDT: 10 },
      deps,
    )
    expect(res).toEqual({ enviadas: 0, pendientes: 2 })
    expect(shares.every((s) => s.error === 'sin_llave_tesoreria')).toBe(true)

    process.env[TREASURY_KEY_ENV] = LLAVE_TESORO
    const cola = await procesarParticipacionesRegionalesPendientes(db, deps)
    expect(cola).toEqual({ enviadas: 2, pendientes: 0 })
    expect(shares.every((s) => s.status === 'enviada')).toBe(true)
  })
})
