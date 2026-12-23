import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import { crearCookieSesion } from '@/lib/sesion'

const mockVerifyMessage = vi.fn().mockResolvedValue(true)
vi.mock('viem', () => ({ verifyMessage: (...args: unknown[]) => mockVerifyMessage(...args) }))

const estado = (globalThis as unknown as Record<string, any>).__victimasPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__victimasPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__victimasPrueba.db,
}))

const learnControl = vi.hoisted(() => ({ verificado: true }))
vi.mock('@/lib/learnTgPartner', () => ({
  identidadEnLearnTg: async () => ({
    verificado: learnControl.verificado,
    banda: 4,
    promedioBanda: 25541.21,
    bandCutsVersion: 1,
  }),
}))

const fondoControl = vi.hoisted(() => ({
  otorgado: [] as string[],
  pago: {
    estado: 'pendiente' as 'pendiente' | 'pagado',
    monto_usdt: 5,
    tx_hash: null as string | null,
    error: null as string | null,
    en_cola: true,
  },
}))
vi.mock('@/lib/fondos', () => ({
  otorgarFondoVictima: async (_db: unknown, wallet: string) => {
    fondoControl.otorgado.push(wallet)
    return fondoControl.pago
  },
  estadoPagoVictima: async () => null,
}))

interface Registro {
  wallet: string
  person_id: number | null
  accredited_by: string
  accredited_via: string
  accredited_at: Date
  revoked_at: Date | null
  revoked_by: string | null
  updated_at: Date
}

function crearDb() {
  const filas = new Map<string, Registro>()
  const victimas = new Map<number, number[]>()
  const db: any = {
    selectFrom(tabla: string) {
      if (tabla === 'sivel2_gen_victima') {
        let casoId: number | null = null
        let personaId: number | null = null
        const b: any = {
          select: () => b,
          where: (col: string, _op: string, val: any) => {
            if (col === 'caso_id') casoId = Number(val)
            if (col === 'persona_id') personaId = Number(val)
            return b
          },
          executeTakeFirst: async () => {
            const personas = casoId !== null ? victimas.get(casoId) : undefined
            return personas?.includes(personaId as number) ? { id: 1 } : undefined
          },
        }
        return b
      }
      let filtro: string | null = null
      const b: any = {
        select: () => b,
        where: (_col: string, _op: string, val: string) => {
          filtro = val
          return b
        },
        executeTakeFirst: async () => {
          const fila = filtro ? filas.get(filtro) : undefined
          return fila ? { ...fila } : undefined
        },
      }
      return b
    },
    insertInto() {
      let valores: any
      const b: any = {
        values: (v: any) => {
          valores = v
          return b
        },
        onConflict: (cb: any) => {
          const oc: any = {
            column: () => oc,
            doUpdateSet: (v: any) => {
              valores = { ...valores, ...v }
              return oc
            },
          }
          cb(oc)
          return b
        },
        execute: async () => {
          const previa = filas.get(valores.wallet)
          filas.set(valores.wallet, { ...(previa ?? {}), ...valores, wallet: valores.wallet })
        },
      }
      return b
    },
    updateTable() {
      let cambios: any
      let filtro: string | null = null
      let requiereActiva = false
      const b: any = {
        set: (v: any) => {
          cambios = v
          return b
        },
        where: (col: string, op: string, val: any) => {
          if (col === 'wallet') filtro = val
          if (col === 'revoked_at' && op === 'is' && val === null) requiereActiva = true
          return b
        },
        returning: () => b,
        executeTakeFirst: async () => {
          const fila = filtro ? filas.get(filtro) : undefined
          if (!fila || (requiereActiva && fila.revoked_at)) return undefined
          filas.set(filtro as string, { ...fila, ...cambios })
          return { wallet: filtro }
        },
      }
      return b
    },
  }
  return {
    db,
    filas,
    registrarVictima: (casoId: number, personaId: number) => {
      const personas = victimas.get(casoId) ?? []
      personas.push(personaId)
      victimas.set(casoId, personas)
    },
  }
}

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'
const DOCUMENTER = '0xabc0000000000000000000000000000000000001'
const OPERADOR = '0xabc0000000000000000000000000000000000002'
const SECRETO_SESION = 'secreto-sesion-de-pruebas-32-caracteres'

function cookieOperador(): string {
  const cookie = crearCookieSesion({ wallet: OPERADOR })
  if (!cookie) throw new Error('cookie de sesión no creada')
  return `sivel3_sesion=${cookie.value}`
}

async function acreditar(cuerpo: Record<string, unknown>, headers: Record<string, string> = {}) {
  const { POST } = await import('@/app/api/victims/accreditation/route')
  const res = await (POST as any)(
    new NextRequest('http://localhost/api/victims/accreditation', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(cuerpo),
    }),
  )
  return { res, body: await res.json() }
}

async function consultar(wallet = WALLET) {
  const { GET } = await import('@/app/api/victims/accreditation/route')
  const res = await (GET as any)(new Request(`http://localhost/api/victims/accreditation?wallet=${wallet}`))
  return { res, body: await res.json() }
}

async function revocar(cuerpo: Record<string, unknown>, headers: Record<string, string> = {}) {
  const { DELETE } = await import('@/app/api/victims/accreditation/route')
  const res = await (DELETE as any)(
    new NextRequest('http://localhost/api/victims/accreditation', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(cuerpo),
    }),
  )
  return { res, body: await res.json() }
}

function firmaDocumenter(wallet: string, personId: number | null = null) {
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = `nonce-${Math.random().toString(16).slice(2)}00000000`
  return {
    documenter_wallet: DOCUMENTER,
    timestamp,
    nonce,
    signature: '0xfirma',
    _mensaje: `acreditacion:victima:${wallet.toLowerCase()}:${personId ?? 0}:${nonce}:${timestamp}`,
  }
}

describe('lib/victimas', () => {
  it('acredita por persona_id y exime todos los casos donde sea víctima', async () => {
    const mod = await import('@/lib/victimas')
    const fake = crearDb()
    const { db, filas } = fake
    // La persona 77 es víctima en los casos 12 y 13; la 88 en el 14.
    fake.registrarVictima(12, 77)
    fake.registrarVictima(13, 77)
    fake.registrarVictima(14, 88)
    expect(await mod.esVictimaAcreditada(db, WALLET)).toBe(false)

    const creada = await mod.acreditarVictima(db, {
      wallet: WALLET,
      person_id: 77,
      accredited_by: DOCUMENTER,
      accredited_via: 'documenter',
    })
    expect(creada).toMatchObject({ wallet: WALLET.toLowerCase(), accredited: true, person_id: 77 })
    expect(await mod.esVictimaAcreditada(db, WALLET)).toBe(true)
    expect(await mod.esVictimaDeCaso(db, WALLET, 12)).toBe(true)
    expect(await mod.esVictimaDeCaso(db, WALLET, 13)).toBe(true)
    expect(await mod.esVictimaDeCaso(db, WALLET, 14)).toBe(false)
    expect(filas.size).toBe(1)

    await mod.acreditarVictima(db, {
      wallet: WALLET,
      person_id: 88,
      accredited_by: 'operator',
      accredited_via: 'operator',
    })
    expect(filas.size).toBe(1)
    expect((await mod.estadoVictima(db, WALLET)).person_id).toBe(88)
    expect(await mod.esVictimaDeCaso(db, WALLET, 12)).toBe(false)
    expect(await mod.esVictimaDeCaso(db, WALLET, 13)).toBe(false)
    expect(await mod.esVictimaDeCaso(db, WALLET, 14)).toBe(true)

    expect(await mod.revocarVictima(db, WALLET, 'operator')).toBe(true)
    expect(await mod.esVictimaAcreditada(db, WALLET)).toBe(false)
    expect(await mod.esVictimaDeCaso(db, WALLET, 14)).toBe(false)
    expect(await mod.revocarVictima(db, WALLET, 'operator')).toBe(false)
  })
})

describe('/api/victims/accreditation', () => {
  beforeEach(() => {
    const fake = crearDb()
    estado.db = fake.db
    process.env.DOCUMENTER_WALLETS = DOCUMENTER
    process.env.OPERATOR_WALLETS = OPERADOR
    process.env.SIVEL3_SESSION_SECRET = SECRETO_SESION
    fondoControl.otorgado = []
    learnControl.verificado = true
    mockVerifyMessage.mockReset()
    mockVerifyMessage.mockResolvedValue(true)
  })

  afterEach(() => {
    delete process.env.DOCUMENTER_WALLETS
    delete process.env.OPERATOR_WALLETS
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.SIVEL3_CREDITS_SECRET
  })

  it('el operador acredita con sesión de billetera y consulta el estado', async () => {
    const { res, body } = await acreditar(
      { wallet: WALLET, person_id: 12 },
      { cookie: cookieOperador() },
    )
    expect(res.status).toBe(200)
    expect(body).toMatchObject({
      wallet: WALLET.toLowerCase(),
      accredited: true,
      person_id: 12,
      accredited_via: 'operator',
      accredited_by: OPERADOR,
      fondo_victima: { estado: 'pendiente', monto_usdt: 5, en_cola: true },
    })
    expect(fondoControl.otorgado).toEqual([WALLET.toLowerCase()])

    const consulta = await consultar()
    expect(consulta.res.status).toBe(200)
    expect(consulta.body).toMatchObject({ accredited: true, person_id: 12 })
  })

  it('un documentador firma la acreditación con EIP-191 y nonce de un solo uso', async () => {
    const firma = firmaDocumenter(WALLET, 5)
    const { res, body } = await acreditar({
      wallet: WALLET,
      person_id: 5,
      documenter_wallet: firma.documenter_wallet,
      timestamp: firma.timestamp,
      nonce: firma.nonce,
      signature: firma.signature,
    })
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ accredited: true, accredited_via: 'documenter', accredited_by: DOCUMENTER })
    expect(mockVerifyMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: firma._mensaje }),
    )

    const repetida = await acreditar({
      wallet: WALLET,
      person_id: 5,
      documenter_wallet: firma.documenter_wallet,
      timestamp: firma.timestamp,
      nonce: firma.nonce,
      signature: firma.signature,
    })
    expect(repetida.res.status).toBe(401)
    expect(repetida.body.code).toBe('nonce_repetido')
  })

  it('rechaza sin autenticación, firma inválida, no documentador y datos inválidos', async () => {
    expect((await acreditar({ wallet: WALLET, person_id: 12 })).res.status).toBe(401)
    expect(
      (
        await acreditar(
          { wallet: WALLET, person_id: 12 },
          { 'x-credits-secret': 'secreto' },
        )
      ).res.status,
    ).toBe(401)
    expect((await acreditar({ wallet: 'nope', person_id: 12 })).res.status).toBe(400)
    expect(
      (
        await acreditar(
          { wallet: WALLET },
          { cookie: cookieOperador() },
        )
      ).res.status,
    ).toBe(400)

    const firma = firmaDocumenter(WALLET, 12)
    mockVerifyMessage.mockResolvedValueOnce(false)
    expect(
      (
        await acreditar({
          wallet: WALLET,
          person_id: 12,
          documenter_wallet: firma.documenter_wallet,
          timestamp: firma.timestamp,
          nonce: firma.nonce,
          signature: firma.signature,
        })
      ).res.status,
    ).toBe(401)

    process.env.DOCUMENTER_WALLETS = '0x1111111111111111111111111111111111111111'
    const otra = firmaDocumenter(WALLET, 12)
    expect(
      (
        await acreditar({
          wallet: WALLET,
          person_id: 12,
          documenter_wallet: otra.documenter_wallet,
          timestamp: otra.timestamp,
          nonce: otra.nonce,
          signature: otra.signature,
        })
      ).res.status,
    ).toBe(403)

    expect(
      (
        await acreditar(
          { wallet: WALLET, person_id: 'abc' },
          { cookie: cookieOperador() },
        )
      ).res.status,
    ).toBe(400)
  })

  it('exige verificación en learn.tg antes de acreditar a la víctima', async () => {
    learnControl.verificado = false
    const { res, body } = await acreditar(
      { wallet: WALLET, person_id: 12 },
      { cookie: cookieOperador() },
    )
    expect(res.status).toBe(403)
    expect(body.code).toBe('missing_claim:passport_consistent')
    expect(fondoControl.otorgado).toEqual([])
  })

  it('revoca con sesión de operador y responde 404 si no está acreditada', async () => {
    await acreditar({ wallet: WALLET, person_id: 12 }, { cookie: cookieOperador() })
    const borrada = await revocar({ wallet: WALLET }, { cookie: cookieOperador() })
    expect(borrada.res.status).toBe(200)
    expect(borrada.body).toEqual({ wallet: WALLET.toLowerCase(), accredited: false })

    const consulta = await consultar()
    expect(consulta.body.accredited).toBe(false)
    expect((await revocar({ wallet: WALLET }, { cookie: cookieOperador() })).res.status).toBe(404)
  })
})
