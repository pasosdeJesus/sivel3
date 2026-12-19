import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { privateKeyToAccount } from 'viem/accounts'
import type { Kysely } from 'kysely'

import {
  DOCUMENTER_STIPEND_ENV,
  REGIONAL_FUND_KEY_ENV,
  estipendioDocumenterUsdt,
  pagarCompensacionDocumenter,
  pagarRecompensaCiudadana,
  procesarPagosRegionalesPendientes,
  type FondosRegionalesDeps,
} from '@/lib/fondosRegionales'

const LLAVE_FONDO = '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a'
const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'
const WALLET_2 = '0x2222222222222222222222222222222222222222'
const AHORA = new Date('2026-12-16T15:00:00Z')

interface FilaPago {
  id: number
  kind: string
  reference: string
  region_id: number
  wallet: string
  pre_alert_id: number | null
  score: number | null
  amount_micro: string
  credits: number | null
  rule: string
  status: string
  tx_hash: string | null
  error: string | null
  created_at: Date
  updated_at: Date
  paid_at: Date | null
}

function crearDb() {
  const pagos: FilaPago[] = []
  const asientos: any[] = []
  let siguiente = 1

  const filtrar = (filtros: [string, string, any][]) =>
    pagos.filter((fila) =>
      filtros.every(([col, op, valor]) => {
        if (op === '=') return String((fila as any)[col]) === String(valor)
        return true
      }),
    )

  const selectFrom = (tabla: string) => {
    const filtros: [string, string, any][] = []
    let orden: string | null = null
    let limite = 100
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
        if (tabla === 'regional_payout') {
          const fila = filtrar(filtros)[0]
          return fila ? { ...fila } : undefined
        }
        return undefined
      },
      execute: async () => {
        if (tabla !== 'regional_payout') return []
        let filas = filtrar(filtros)
        if (orden) filas = [...filas].sort((a, b) => Number((a as any)[orden!]) - Number((b as any)[orden!]))
        return filas.slice(0, limite).map((f) => ({ ...f }))
      },
    }
    return b
  }

  const db: any = {
    selectFrom,
    insertInto: (tabla: string) => {
      let valores: any
      let destino: 'pago' | 'asiento' = 'pago'
      const b: any = {
        values: (v: any) => {
          valores = v
          if (tabla === 'credit_ledger') destino = 'asiento'
          return b
        },
        onConflict: () => b,
        returning: () => b,
        executeTakeFirst: async () => {
          if (destino === 'asiento') {
            const existe = asientos.some(
              (a) => a.wallet === valores.wallet && a.reference === valores.reference,
            )
            if (existe) return undefined
            asientos.push(valores)
            return { id: asientos.length }
          }
          const existe = pagos.some(
            (p) => p.kind === valores.kind && p.reference === valores.reference,
          )
          if (existe) return undefined
          const fila: FilaPago = {
            id: siguiente++,
            ...valores,
            status: valores.status ?? 'pendiente',
            tx_hash: null,
            error: null,
            paid_at: null,
          }
          pagos.push(fila)
          return { id: fila.id }
        },
        execute: async () => undefined,
      }
      return b
    },
    updateTable: (tabla: string) => {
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
          if (tabla !== 'regional_payout') return undefined
          const fila = filtrar(filtros)[0]
          if (!fila) return undefined
          Object.assign(fila, cambios)
          return conReturning ? { id: fila.id } : undefined
        },
        execute: async () => {
          if (tabla !== 'regional_payout') return
          for (const fila of filtrar(filtros)) Object.assign(fila, cambios)
        },
      }
      return b
    },
  }
  return { db: db as Kysely<any>, pagos, asientos }
}

function depsFalso(opciones: { saldo?: bigint; verificado?: boolean } = {}) {
  const retiros: { privateKey: string; regionId: number; hacia: string; montoMicro: bigint }[] = []
  const deps: FondosRegionalesDeps = {
    retirarRegional: vi.fn(async (op) => {
      retiros.push({
        privateKey: op.privateKey,
        regionId: op.regionId,
        hacia: op.hacia,
        montoMicro: op.montoMicro,
      })
      return `0x${(retiros.length).toString(16).padStart(64, '0')}`
    }),
    saldoRegional: vi.fn(async () => opciones.saldo ?? 100_000_000n),
    verificarWallet: vi.fn(async () => opciones.verificado ?? true),
    ahora: () => AHORA,
  }
  return { deps, retiros }
}

describe('pagos de los fondos regionales (R-#78)', () => {
  beforeEach(() => {
    process.env[REGIONAL_FUND_KEY_ENV] = LLAVE_FONDO
    process.env[DOCUMENTER_STIPEND_ENV] = '300'
  })

  afterEach(() => {
    delete process.env[REGIONAL_FUND_KEY_ENV]
    delete process.env[DOCUMENTER_STIPEND_ENV]
  })

  it('paga 2–5 USDT al ciudadano desde la región y no duplica al reintentar', async () => {
    const { db, pagos } = crearDb()
    const { deps, retiros } = depsFalso()

    const pago = await pagarRecompensaCiudadana(
      db,
      { preAlertId: 11, score: 4, wallet: WALLET, regionId: 2 },
      deps,
    )
    expect(pago).toMatchObject({
      estado: 'pagado',
      amount_usdt: 4,
      region_id: 2,
      duplicado: false,
      tx_hash: expect.any(String),
    })
    expect(retiros).toHaveLength(1)
    expect(retiros[0]).toMatchObject({
      regionId: 2,
      hacia: WALLET,
      montoMicro: 4_000_000n,
      privateKey: LLAVE_FONDO,
    })
    expect(pagos[0]).toMatchObject({ kind: 'citizen_reward', status: 'pagado', score: 4 })

    const repetido = await pagarRecompensaCiudadana(
      db,
      { preAlertId: 11, score: 4, wallet: WALLET, regionId: 2 },
      deps,
    )
    expect(repetido.duplicado).toBe(true)
    expect(repetido.estado).toBe('pagado')
    expect(retiros).toHaveLength(1)
    expect(pagos).toHaveLength(1)
  })

  it('compensa en créditos cuando el fondo regional no tiene USDT', async () => {
    const { db, pagos, asientos } = crearDb()
    const { deps, retiros } = depsFalso({ saldo: 1_000_000n })

    const pago = await pagarRecompensaCiudadana(
      db,
      { preAlertId: 12, score: 5, wallet: WALLET, regionId: 1 },
      deps,
    )
    expect(pago).toMatchObject({ estado: 'creditos', credits: 500, amount_usdt: 0 })
    expect(retiros).toHaveLength(0)
    expect(asientos).toHaveLength(1)
    expect(asientos[0]).toMatchObject({ delta: 500, reason: 'recompensa' })
    expect(pagos[0]).toMatchObject({ status: 'creditos', error: 'fondo_regional_insuficiente' })
  })

  it('sin llave del fondo no intenta retirar y compensa en créditos; no llama learn.tg', async () => {
    delete process.env[REGIONAL_FUND_KEY_ENV]
    const { db, asientos } = crearDb()
    const { deps, retiros } = depsFalso()

    const pago = await pagarRecompensaCiudadana(
      db,
      { preAlertId: 13, score: 3, wallet: WALLET, regionId: 1 },
      deps,
    )
    expect(pago).toMatchObject({ estado: 'creditos', credits: 300 })
    expect(retiros).toHaveLength(0)
    expect(asientos[0]).toMatchObject({ delta: 300 })
  })

  it('compensa en créditos si la billetera no está verificada en learn.tg', async () => {
    const { db, asientos } = crearDb()
    const { deps, retiros } = depsFalso({ verificado: false })
    const pago = await pagarRecompensaCiudadana(
      db,
      { preAlertId: 14, score: 2, wallet: WALLET, regionId: 1 },
      deps,
    )
    expect(pago).toMatchObject({ estado: 'creditos', credits: 200 })
    expect(pago.error).toBe('no_verificado_learn_tg')
    expect(retiros).toHaveLength(0)
    expect(asientos[0]).toMatchObject({ delta: 200 })
  })

  it('documenter: 7 − score desde alerta y 6 USDT desde prealerta, con tope mensual', async () => {
    process.env[DOCUMENTER_STIPEND_ENV] = '10'
    const { db, asientos } = crearDb()
    const { deps, retiros } = depsFalso()

    const alerta5 = await pagarCompensacionDocumenter(
      db,
      { preAlertId: 21, documenterWallet: WALLET_2, score: 5, origen: 'alerta', regionId: 1 },
      deps,
    )
    expect(alerta5).toMatchObject({ estado: 'pagado', amount_usdt: 2 })

    const alerta3 = await pagarCompensacionDocumenter(
      db,
      { preAlertId: 22, documenterWallet: WALLET_2, score: 3, origen: 'alerta', regionId: 1 },
      deps,
    )
    expect(alerta3).toMatchObject({ estado: 'pagado', amount_usdt: 4 })

    const prealerta = await pagarCompensacionDocumenter(
      db,
      { preAlertId: 23, documenterWallet: WALLET_2, score: 4, origen: 'prealerta', regionId: 1 },
      deps,
    )
    // 2 + 4 = 6; queda 4 del tope de 10, así que paga 4 de los 6 nominales.
    expect(prealerta).toMatchObject({ estado: 'pagado', amount_usdt: 4 })
    expect(retiros.map((r) => r.montoMicro)).toEqual([2_000_000n, 4_000_000n, 4_000_000n])

    const agotado = await pagarCompensacionDocumenter(
      db,
      { preAlertId: 24, documenterWallet: WALLET_2, score: 3, origen: 'alerta', regionId: 1 },
      deps,
    )
    expect(agotado).toMatchObject({ estado: 'tope', amount_usdt: 0 })
    expect(asientos).toHaveLength(0)
  })

  it('documenter en prealerta recibe 6 USDT y cae a créditos sin saldo', async () => {
    const { db, asientos } = crearDb()
    const { deps } = depsFalso({ saldo: 1_000_000n })
    const pago = await pagarCompensacionDocumenter(
      db,
      { preAlertId: 31, documenterWallet: WALLET_2, score: 4, origen: 'prealerta', regionId: 1 },
      deps,
    )
    expect(pago).toMatchObject({ estado: 'creditos', amount_usdt: 0, credits: 600 })
    expect(asientos[0]).toMatchObject({ delta: 600 })
  })

  it('reintenta pagos pendientes y respeta el estipendio configurado', async () => {
    process.env[DOCUMENTER_STIPEND_ENV] = '250'
    expect(estipendioDocumenterUsdt()).toBe(250)
    const { db, pagos } = crearDb()
    pagos.push({
      id: 1,
      kind: 'citizen_reward',
      reference: 'recompensa:prealerta:41',
      region_id: 1,
      wallet: WALLET,
      pre_alert_id: 41,
      score: 4,
      amount_micro: '4000000',
      credits: 400,
      rule: 'recompensa:usdt:score:4',
      status: 'pendiente',
      tx_hash: null,
      error: 'sin_llave',
      created_at: AHORA,
      updated_at: AHORA,
      paid_at: null,
    })
    const { deps, retiros } = depsFalso()
    const resumen = await procesarPagosRegionalesPendientes(db, deps)
    expect(resumen).toEqual({ pagados: 1, creditos: 0, pendientes: 0 })
    expect(retiros).toHaveLength(1)
    expect(pagos[0].status).toBe('pagado')
  })
})
