import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { privateKeyToAccount } from 'viem/accounts'

import {
  CHURCH_FUND_ENV,
  RESTORATION_FUND_KEY_ENV,
  TREASURY_KEY_ENV,
  VICTIM_PAYOUT_ENV,
  estadoPagoVictima,
  otorgarFondoVictima,
  procesarColaFondoVictima,
  procesarDiezmosPendientes,
  registrarDiezmoCompra,
  type FondosDeps,
} from '@/lib/fondos'

const LLAVE_TESORO = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const LLAVE_FONDO = '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a'
const CUENTA_TESORO = privateKeyToAccount(LLAVE_TESORO)
const CUENTA_FONDO = privateKeyToAccount(LLAVE_FONDO)
const IGLESIAS = '0x1111111111111111111111111111111111111111'
const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const WALLET_2 = '0x2222222222222222222222222222222222222222'
const TX = '0x' + 'b'.repeat(64)

interface FilaFake {
  id: number
  [key: string]: any
}

function crearDbFalsa() {
  const diezmos: FilaFake[] = []
  const pagos: FilaFake[] = []
  let siguienteDiezmo = 1
  let siguientePago = 1

  const tabla = (nombre: string): FilaFake[] =>
    nombre === 'tithe_transfer' ? diezmos : pagos

  const filtrar = (nombre: string, filtros: [string, string, any][]) =>
    tabla(nombre).filter((fila) =>
      filtros.every(([col, op, valor]) => {
        if (op === '=') return String(fila[col]) === String(valor)
        return true
      }),
    )

  const cadenaSelect = (nombre: string) => {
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
        if (orden) {
          const clave: string = orden
          filas = [...filas].sort((a, b) => Number(a[clave]) - Number(b[clave]))
        }
        return filas.slice(0, limite).map((f) => ({ ...f }))
      },
    }
    return b
  }

  const db: any = {
    selectFrom: (nombre: string) => cadenaSelect(nombre),
    insertInto: (nombre: string) => {
      let valores: Record<string, any> = {}
      const b: any = {
        values: (v: Record<string, any>) => {
          valores = v
          return b
        },
        onConflict: () => b,
        execute: async () => {
          if (nombre === 'tithe_transfer') {
            const existe = diezmos.some(
              (f) =>
                f.source_tx_hash === valores.source_tx_hash && f.kind === valores.kind,
            )
            if (!existe) {
              diezmos.push({
                id: siguienteDiezmo++,
                status: 'pendiente',
                destination: null,
                tx_hash: null,
                error: null,
                ...valores,
              })
            }
          } else {
            const existe = pagos.some((f) => f.wallet === valores.wallet)
            if (!existe) {
              pagos.push({
                id: siguientePago++,
                status: 'pendiente',
                tx_hash: null,
                error: null,
                paid_at: null,
                ...valores,
              })
            }
          }
        },
      }
      return b
    },
    updateTable: (nombre: string) => {
      let cambios: Record<string, any> = {}
      const filtros: [string, string, any][] = []
      let conReturning = false
      const b: any = {
        set: (v: Record<string, any>) => {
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
    },
  }
  return { db, diezmos, pagos }
}

function depsFalso(opciones: { saldo?: () => bigint } = {}) {
  const transferencias: { privateKey: string; hacia: string; montoMicro: bigint }[] = []
  const deps: FondosDeps = {
    transferir: vi.fn(async (op) => {
      transferencias.push({
        privateKey: op.privateKey,
        hacia: op.hacia,
        montoMicro: op.montoMicro,
      })
      return `0x${transferencias.length.toString(16).padStart(64, '0')}`
    }),
    saldoUsdt: vi.fn(async () => (opciones.saldo ? opciones.saldo() : 0n)),
    ahora: () => new Date('2026-12-16T00:00:00Z'),
  }
  return { deps, transferencias }
}

describe('diezmo del 10% a iglesias y 10% al Fondo de Restauración', () => {
  beforeEach(() => {
    process.env[CHURCH_FUND_ENV] = IGLESIAS
    process.env[RESTORATION_FUND_KEY_ENV] = LLAVE_FONDO
    process.env[TREASURY_KEY_ENV] = LLAVE_TESORO
    process.env.CREDITS_TREASURY_ADDRESS = CUENTA_TESORO.address.toLowerCase()
    process.env[VICTIM_PAYOUT_ENV] = '5'
  })

  afterEach(() => {
    delete process.env[CHURCH_FUND_ENV]
    delete process.env[RESTORATION_FUND_KEY_ENV]
    delete process.env[TREASURY_KEY_ENV]
    delete process.env.CREDITS_TREASURY_ADDRESS
    delete process.env[VICTIM_PAYOUT_ENV]
  })

  it('transfiere el 10% a la billetera de iglesias y el 10% a la billetera del fondo, idempotente por tx', async () => {
    const fake = crearDbFalsa()
    const { deps, transferencias } = depsFalso()

    const resultado = await registrarDiezmoCompra(
      fake.db,
      { txHash: TX, montoUSDT: 2 },
      deps,
    )
    expect(resultado).toHaveLength(2)
    expect(resultado.find((r) => r.kind === 'church')).toMatchObject({
      estado: 'enviada',
      monto_usdt: 0.2,
      destino: IGLESIAS,
      error: null,
    })
    expect(resultado.find((r) => r.kind === 'restoration')).toMatchObject({
      estado: 'enviada',
      monto_usdt: 0.2,
      destino: CUENTA_FONDO.address.toLowerCase(),
      error: null,
    })
    expect(transferencias).toHaveLength(2)
    const iglesia = transferencias.find((t) => t.hacia === IGLESIAS)!
    expect(iglesia.montoMicro).toBe(200_000n)
    expect(iglesia.privateKey).toBe(LLAVE_TESORO)
    const fondo = transferencias.find(
      (t) => t.hacia === CUENTA_FONDO.address.toLowerCase(),
    )!
    expect(fondo.montoMicro).toBe(200_000n)
    expect(fondo.privateKey).toBe(LLAVE_TESORO)
    expect(fake.diezmos.map((d) => d.status)).toEqual(['enviada', 'enviada'])

    const repetida = await registrarDiezmoCompra(
      fake.db,
      { txHash: TX, montoUSDT: 2 },
      deps,
    )
    expect(repetida.every((r) => r.estado === 'enviada')).toBe(true)
    expect(transferencias).toHaveLength(2)
    expect(fake.diezmos).toHaveLength(2)
  })

  it('sin dirección de iglesias deja el 10% pendiente pero transfiere el fondo de restauración', async () => {
    delete process.env[CHURCH_FUND_ENV]
    const fake = crearDbFalsa()
    const { deps, transferencias } = depsFalso()

    const resultado = await registrarDiezmoCompra(
      fake.db,
      { txHash: TX, montoUSDT: 2 },
      deps,
    )
    expect(resultado.find((r) => r.kind === 'church')).toMatchObject({
      estado: 'pendiente',
      error: 'sin_direccion_iglesias',
    })
    expect(resultado.find((r) => r.kind === 'restoration')).toMatchObject({
      estado: 'enviada',
    })
    expect(transferencias).toHaveLength(1)
    expect(fake.diezmos.find((d) => d.kind === 'church')?.status).toBe('pendiente')
  })

  it('sin llave del fondo deja su 10% pendiente sin bloquear el de iglesias', async () => {
    delete process.env[RESTORATION_FUND_KEY_ENV]
    const fake = crearDbFalsa()
    const { deps, transferencias } = depsFalso()

    const resultado = await registrarDiezmoCompra(
      fake.db,
      { txHash: TX, montoUSDT: 2 },
      deps,
    )
    expect(resultado.find((r) => r.kind === 'restoration')).toMatchObject({
      estado: 'pendiente',
      error: 'sin_llave_fondo_restauracion',
    })
    expect(resultado.find((r) => r.kind === 'church')).toMatchObject({
      estado: 'enviada',
    })
    expect(transferencias).toHaveLength(1)
  })

  it('reintenta las obligaciones pendientes de otras compras', async () => {
    delete process.env[CHURCH_FUND_ENV]
    const fake = crearDbFalsa()
    const { deps, transferencias } = depsFalso()
    await registrarDiezmoCompra(fake.db, { txHash: TX, montoUSDT: 2 }, deps)
    expect(transferencias).toHaveLength(1)
    expect(fake.diezmos.find((d) => d.kind === 'church')?.status).toBe('pendiente')

    process.env[CHURCH_FUND_ENV] = IGLESIAS
    const cola = await procesarDiezmosPendientes(fake.db, deps)
    expect(cola).toEqual({ enviados: 1, pendientes: 0 })
    expect(fake.diezmos.find((d) => d.kind === 'church')?.status).toBe('enviada')
    expect(transferencias).toHaveLength(2)
  })

  it('recupera un diezmo atascado en enviando si la transacción fue exitosa', async () => {
    process.env[CHURCH_FUND_ENV] = IGLESIAS
    const fake = crearDbFalsa()
    fake.diezmos.push({
      id: 99,
      source_tx_hash: TX,
      kind: 'church',
      amount_micro: '100000',
      destination: IGLESIAS,
      status: 'enviando',
      tx_hash: '0x' + 'c'.repeat(64),
      error: null,
      updated_at: new Date('2026-12-15T20:00:00Z'),
    })
    const { deps, transferencias } = depsFalso()
    deps.verificarTx = async () => 'exitosa'

    const cola = await procesarDiezmosPendientes(fake.db, deps)
    expect(cola).toEqual({ enviados: 1, pendientes: 0 })
    expect(fake.diezmos[0].status).toBe('enviada')
    expect(transferencias).toHaveLength(0)
  })
})

describe('desembolso del Fondo de Restauración a víctimas acreditadas', () => {
  beforeEach(() => {
    process.env[RESTORATION_FUND_KEY_ENV] = LLAVE_FONDO
    process.env[VICTIM_PAYOUT_ENV] = '5'
  })

  afterEach(() => {
    delete process.env[RESTORATION_FUND_KEY_ENV]
    delete process.env[TREASURY_KEY_ENV]
    delete process.env.CREDITS_TREASURY_ADDRESS
    delete process.env[VICTIM_PAYOUT_ENV]
  })

  it('paga 5 USDT al acreditar si hay saldo y no duplica en una nueva acreditación', async () => {
    const fake = crearDbFalsa()
    const { deps, transferencias } = depsFalso({ saldo: () => 10_000_000n })

    const pago = await otorgarFondoVictima(fake.db, WALLET, deps)
    expect(pago).toMatchObject({
      estado: 'pagado',
      monto_usdt: 5,
      en_cola: false,
      tx_hash: expect.any(String),
    })
    expect(transferencias).toEqual([
      {
        privateKey: LLAVE_FONDO,
        hacia: WALLET.toLowerCase(),
        montoMicro: 5_000_000n,
      },
    ])
    expect(await estadoPagoVictima(fake.db, WALLET)).toMatchObject({
      estado: 'pagado',
      monto_usdt: 5,
    })

    const repetido = await otorgarFondoVictima(fake.db, WALLET, deps)
    expect(repetido.estado).toBe('pagado')
    expect(transferencias).toHaveLength(1)
    expect(fake.pagos).toHaveLength(1)
  })

  it('entra en fila de espera sin saldo y la procesa cuando llega al fondo', async () => {
    const fake = crearDbFalsa()
    let saldo = 2_000_000n
    const { deps, transferencias } = depsFalso({ saldo: () => saldo })

    const primero = await otorgarFondoVictima(fake.db, WALLET, deps)
    const segundo = await otorgarFondoVictima(fake.db, WALLET_2, deps)
    expect(primero).toMatchObject({ estado: 'pendiente', en_cola: true })
    expect(segundo).toMatchObject({ estado: 'pendiente', en_cola: true })
    expect(transferencias).toHaveLength(0)

    saldo = 7_000_000n
    const cola = await procesarColaFondoVictima(fake.db, deps)
    expect(cola).toEqual({ pagados: 1, pendientes: 1 })
    expect((await estadoPagoVictima(fake.db, WALLET))?.estado).toBe('pagado')
    expect((await estadoPagoVictima(fake.db, WALLET_2))?.estado).toBe('pendiente')
    expect(transferencias).toHaveLength(1)
  })

  it('queda en cola si falta la llave privada del fondo', async () => {
    delete process.env[RESTORATION_FUND_KEY_ENV]
    const fake = crearDbFalsa()
    const { deps, transferencias } = depsFalso({ saldo: () => 10_000_000n })

    const pago = await otorgarFondoVictima(fake.db, WALLET, deps)
    expect(pago.estado).toBe('pendiente')
    expect(pago.en_cola).toBe(true)
    expect(transferencias).toHaveLength(0)
    expect(fake.pagos[0].status).toBe('pendiente')
  })

  it('acota el desembolso a 5 USDT aunque la variable pida más', async () => {
    process.env[VICTIM_PAYOUT_ENV] = '50'
    const fake = crearDbFalsa()
    const { deps, transferencias } = depsFalso({ saldo: () => 100_000_000n })
    const pago = await otorgarFondoVictima(fake.db, WALLET, deps)
    expect(pago).toMatchObject({ estado: 'pagado', monto_usdt: 5 })
    expect(transferencias[0].montoMicro).toBe(5_000_000n)
  })

  it('recupera un pago atascado en pagando si la transacción fue exitosa', async () => {
    const fake = crearDbFalsa()
    fake.pagos.push({
      id: 99,
      wallet: WALLET.toLowerCase(),
      amount_micro: '5000000',
      status: 'pagando',
      tx_hash: '0x' + 'd'.repeat(64),
      error: null,
      paid_at: null,
      updated_at: new Date('2026-12-15T20:00:00Z'),
    })
    const { deps, transferencias } = depsFalso({ saldo: () => 10_000_000n })
    deps.verificarTx = async () => 'exitosa'
    const cola = await procesarColaFondoVictima(fake.db, deps)
    expect(cola).toEqual({ pagados: 1, pendientes: 0 })
    expect(fake.pagos[0].status).toBe('pagado')
    expect(transferencias).toHaveLength(0)
  })
})
