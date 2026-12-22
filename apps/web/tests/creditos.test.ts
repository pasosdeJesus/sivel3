import { describe, expect, it } from 'vitest'

import {
  acreditar,
  CREDITO_DETALLE,
  CREDITOS_POR_USDT,
  cuotaMensual,
  gastar,
  periodoCuota,
  reclamarBonoBienvenida,
  saldoDe,
  sumarUnMes,
  tocaRecargarCuota,
} from '@/lib/creditos'

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'

interface OpcionesFalsas {
  saldo?: number
  asientoExiste?: boolean
  asientosExistentes?: { wallet: string; reference: string }[]
  insertado?: unknown
  descuento?: { credits: number }
  ultimaCuota?: string | Date | null
}

/** Base falsa mínima: distingue `credit_balance` de `credit_ledger` y simula el UPDATE. */
function dbFalso(opciones: OpcionesFalsas = {}) {
  const capturado: { asientos: any[]; tablas: string[]; consultas: any[]; notificaciones: any[] } = {
    asientos: [],
    tablas: [],
    consultas: [],
    notificaciones: [],
  }
  const db: any = {
    selectFrom: (tabla: string) => {
      capturado.tablas.push(tabla)
      const condiciones: Record<string, unknown> = {}
      const cadena: any = {
        select: () => cadena,
        where: (columna: string, _op: string, valor: unknown) => {
          condiciones[columna] = valor
          return cadena
        },
        orderBy: () => cadena,
        forUpdate: () => cadena,
        executeTakeFirst: async () => {
          capturado.consultas.push({ tabla, condiciones: { ...condiciones } })
          if (tabla === 'credit_balance') return { credits: opciones.saldo ?? 0 }
          if (tabla === 'credit_ledger') {
            if (condiciones.reason === 'cuota') {
              return opciones.ultimaCuota ? { created_at: opciones.ultimaCuota } : undefined
            }
            if (opciones.asientosExistentes) {
              return opciones.asientosExistentes.some(
                (fila) => fila.wallet === condiciones.wallet && fila.reference === condiciones.reference,
              )
                ? { id: 1 }
                : undefined
            }
            return opciones.asientoExiste ? { id: 1 } : undefined
          }
          return undefined
        },
      }
      return cadena
    },
    insertInto: (tabla: string) => {
      const cadenaInsert: any = {
        values: (valores: any) => {
          if (tabla === 'credit_ledger') capturado.asientos.push(valores)
          if (tabla === 'notifications') capturado.notificaciones.push(valores)
          return cadenaInsert
        },
        onConflict: (callback: any) => {
          const oc: any = {
            column: () => oc,
            columns: () => oc,
            doNothing: () => oc,
            doUpdateSet: () => oc,
          }
          callback(oc)
          return cadenaInsert
        },
        returning: () => cadenaInsert,
        executeTakeFirst: async () => (opciones.insertado === null ? null : { id: 1 }),
        execute: async () => undefined,
      }
      return cadenaInsert
    },
    updateTable: () => {
      const cadena: any = {
        set: () => cadena,
        where: () => cadena,
        returning: () => cadena,
        executeTakeFirst: async () => opciones.descuento ?? null,
        execute: async () => undefined,
      }
      return cadena
    },
    transaction: () => ({
      execute: async (callback: (trx: any) => Promise<any>) => callback(db),
    }),
    __capturado: capturado,
  }
  return db
}

describe('créditos de uso (R-#17, R-#72)', () => {
  it('mantiene las constantes del libro mayor', () => {
    expect(CREDITOS_POR_USDT).toBe(100)
    expect(CREDITO_DETALLE).toBe(10)
  })

  it('acredita una sola vez por referencia y guarda regla y versión de la tabla', async () => {
    const db = dbFalso({ saldo: 100 })
    const primera = await acreditar(db, {
      wallet: WALLET,
      creditos: 100,
      motivo: 'compra',
      referencia: '0x' + 'a'.repeat(64),
    })
    expect(primera.ok).toBe(true)
    expect(primera.duplicada).toBe(false)
    expect(db.__capturado.asientos[0]).toMatchObject({
      delta: 100,
      reason: 'compra',
      gas_version: 3,
      rule: null,
    })

    const repetida = await acreditar(dbFalso({ saldo: 100, insertado: null }), {
      wallet: WALLET,
      creditos: 100,
      motivo: 'compra',
      referencia: '0x' + 'a'.repeat(64),
    })
    expect(repetida.duplicada).toBe(true)
    expect(repetida.saldo).toBe(100)
  })

  it('guarda el monto USDT recibido en las compras', async () => {
    const db = dbFalso({ saldo: 0 })
    await acreditar(db, {
      wallet: WALLET,
      creditos: 200,
      motivo: 'compra',
      referencia: '0x' + 'b'.repeat(64),
      montoUSDT: 2.5,
    })
    expect(db.__capturado.asientos[0]).toMatchObject({
      delta: 200,
      reason: 'compra',
      usdt_micro: '2500000',
    })
  })

  it('no acredita montos inválidos', async () => {
    const cero = await acreditar(dbFalso({ saldo: 0 }), {
      wallet: WALLET,
      creditos: 0,
      motivo: 'ajuste',
      referencia: 'ajuste:0',
    })
    expect(cero.ok).toBe(false)
  })

  it('no deja saldo negativo al gastar', async () => {
    const sinSaldo = await gastar(dbFalso({ saldo: 2, descuento: undefined }), {
      wallet: WALLET,
      creditos: 4,
      motivo: 'detalle',
      referencia: 'detalle:1',
    })
    expect(sinSaldo).toMatchObject({ ok: false, motivo: 'sin_saldo', saldo: 2 })
  })

  it('descuenta y anota el asiento con la regla aplicada', async () => {
    const db = dbFalso({ saldo: 100, descuento: { credits: 96 } })
    const consumo = await gastar(db, {
      wallet: WALLET,
      creditos: 4,
      motivo: 'detalle',
      referencia: 'detalle:7',
      regla: 'detalle:base',
    })
    expect(consumo).toMatchObject({ ok: true, motivo: 'ok', saldo: 96 })
    expect(db.__capturado.asientos[0]).toMatchObject({
      delta: -4,
      reason: 'detalle',
      reference: 'detalle:7',
      rule: 'detalle:base',
    })
  })

  it('un cobro repetido no debita dos veces', async () => {
    const db = dbFalso({ saldo: 100, asientoExiste: true, descuento: { credits: 96 } })
    const consumo = await gastar(db, {
      wallet: WALLET,
      creditos: 4,
      motivo: 'prealerta',
      referencia: 'prealerta:3',
    })
    expect(consumo.ok).toBe(true)
    expect(consumo.motivo).toBe('duplicada')
    expect(db.__capturado.asientos).toHaveLength(0)
  })

  it('no reutiliza la referencia de otra billetera', async () => {
    const otra = '0x1111111111111111111111111111111111111111'
    const db = dbFalso({
      saldo: 100,
      descuento: { credits: 96 },
      asientosExistentes: [{ wallet: otra, reference: 'detalle:1' }],
    })
    const consumo = await gastar(db, {
      wallet: WALLET,
      creditos: 4,
      motivo: 'detalle',
      referencia: 'detalle:1',
    })
    expect(consumo).toMatchObject({ ok: true, motivo: 'ok', saldo: 96 })
    expect(db.__capturado.asientos).toHaveLength(1)
  })

  it('acredita la cuota mensual una vez por periodo', async () => {
    const db = dbFalso({ saldo: 0 })
    const cuota = await cuotaMensual(db, WALLET, new Date('2026-12-10T12:00:00Z'))
    expect(cuota).toMatchObject({ ok: true, monto: 100, periodo: '2026-12', saldo: 100 })
    expect(db.__capturado.asientos[0]).toMatchObject({
      wallet: WALLET.toLowerCase(),
      delta: 100,
      reason: 'cuota',
      reference: `cuota:2026-12:${WALLET.toLowerCase()}`,
      rule: 'cuota:mensual',
    })
    expect(db.__capturado.notificaciones[0]).toMatchObject({
      recipient: `wallet:${WALLET.toLowerCase()}`,
      type: 'creditos_cuota',
      ref_key: `cuota:2026-12:${WALLET.toLowerCase()}`,
    })
    expect(periodoCuota(new Date('2026-01-05T00:00:00Z'))).toBe('2026-01')
  })

  it('la cuota mensual completa hasta 100 sin acumular remanentes', async () => {
    const db = dbFalso({ saldo: 40 })
    const cuota = await cuotaMensual(db, WALLET, new Date('2026-12-10T12:00:00Z'))
    expect(cuota).toMatchObject({ ok: true, duplicada: false, saldo: 100 })
    expect(db.__capturado.asientos[0]).toMatchObject({ delta: 60, reason: 'cuota' })

    const lleno = dbFalso({ saldo: 150 })
    const sinCambio = await cuotaMensual(lleno, WALLET, new Date('2026-12-10T12:00:00Z'))
    expect(sinCambio).toMatchObject({ ok: true, duplicada: false, saldo: 150 })
    expect(lleno.__capturado.asientos).toHaveLength(1)
    expect(lleno.__capturado.asientos[0]).toMatchObject({ delta: 0, reason: 'cuota' })
    expect(lleno.__capturado.notificaciones).toHaveLength(0)
  })

  it('no vuelve a evaluar la cuota antes de un mes desde la última recarga', async () => {
    const db = dbFalso({ saldo: 40, ultimaCuota: '2026-12-05T12:00:00Z' })
    const cuota = await cuotaMensual(db, WALLET, new Date('2026-12-10T12:00:00Z'))
    expect(cuota).toMatchObject({ ok: true, duplicada: true, saldo: 40, periodo: '2026-12' })
    expect(db.__capturado.asientos).toHaveLength(0)
  })

  it('recarga al reconectar cuando ya pasó un mes desde la última recarga', async () => {
    const db = dbFalso({ saldo: 40, ultimaCuota: '2026-11-05T12:00:00Z' })
    const cuota = await cuotaMensual(db, WALLET, new Date('2026-12-10T12:00:00Z'))
    expect(cuota).toMatchObject({ ok: true, duplicada: false, saldo: 100 })
    expect(db.__capturado.asientos[0]).toMatchObject({
      delta: 60,
      reason: 'cuota',
      reference: `cuota:2026-12:${WALLET.toLowerCase()}`,
    })
  })

  it('calcula un mes calendario recortando el fin de mes', () => {
    expect(sumarUnMes(new Date('2026-01-31T12:00:00Z')).toISOString()).toBe(
      '2026-02-28T12:00:00.000Z',
    )
    expect(sumarUnMes(new Date('2024-01-31T12:00:00Z')).toISOString()).toBe(
      '2024-02-29T12:00:00.000Z',
    )
    expect(tocaRecargarCuota(null)).toBe(true)
    expect(tocaRecargarCuota('2026-12-05T12:00:00Z', new Date('2026-12-10T12:00:00Z'))).toBe(false)
    expect(tocaRecargarCuota('2026-11-05T12:00:00Z', new Date('2026-12-05T12:00:00Z'))).toBe(true)
  })

  it('no vuelve a evaluar la cuota del mismo periodo', async () => {
    const db = dbFalso({ saldo: 100, insertado: null })
    const cuota = await cuotaMensual(db, WALLET, new Date('2026-12-10T12:00:00Z'))
    expect(cuota).toMatchObject({ ok: true, duplicada: true, saldo: 100 })
    expect(db.__capturado.asientos).toHaveLength(1)
  })

  it('acredita el bono de bienvenida de 400 créditos una sola vez', async () => {
    const db = dbFalso({ saldo: 100 })
    const primera = await reclamarBonoBienvenida(db, WALLET)
    expect(primera).toMatchObject({ ok: true, duplicada: false })
    expect(db.__capturado.asientos[0]).toMatchObject({
      wallet: WALLET.toLowerCase(),
      delta: 400,
      reason: 'bienvenida',
      reference: `bienvenida:${WALLET.toLowerCase()}`,
      rule: 'bienvenida:400',
    })
    expect(db.__capturado.notificaciones[0]).toMatchObject({
      recipient: `wallet:${WALLET.toLowerCase()}`,
      type: 'bono_bienvenida',
      ref_key: `bienvenida:${WALLET.toLowerCase()}`,
    })

    const repetidaDb = dbFalso({ saldo: 500, insertado: null })
    const repetida = await reclamarBonoBienvenida(repetidaDb, WALLET)
    expect(repetida.duplicada).toBe(true)
    expect(repetidaDb.__capturado.notificaciones).toHaveLength(0)
  })

  it('el saldo por omisión es 0', async () => {
    expect(await saldoDe(dbFalso({}), WALLET)).toBe(0)
  })
})
