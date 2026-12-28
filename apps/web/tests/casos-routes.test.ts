import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

import { crearCookieSesion } from '@/lib/sesion'

const control = vi.hoisted(() => ({
  prealerta: null as any,
  creada: { ok: true as const, id: 101 },
  actualizada: { ok: true as const, id: 101 },
  cobro: { ok: true, saldo: 80, regla: 'prealerta:convertir:20', duplicada: false },
  caso: null as any,
  inserts: [] as Array<{ tabla: string; valores: any }>,
  updates: [] as Array<{ tabla: string; valores: any }>,
  cobros: [] as any[],
}))

const engine = vi.hoisted(() => ({
  crearCaso: vi.fn(async () => control.creada),
  actualizarCaso: vi.fn(async () => control.actualizada),
  casoPorId: vi.fn(async () => control.caso),
}))

vi.mock('generated-sivel3_engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('generated-sivel3_engine')>()
  return { ...actual, ...engine }
})

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => makeDb(),
}))

vi.mock('@/lib/cobros', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/cobros')>()
  return {
    ...actual,
    cobrarOperacionEnTransaccion: vi.fn(async (_db: any, opciones: any) => {
      control.cobros.push(opciones)
      return control.cobro
    }),
  }
})

function builder(tabla: string, terminal: () => any) {
  let modo: 'select' | 'update' | 'insert' | 'delete' = 'select'
  let valores: any = undefined
  let tipoWhere: 'where' | 'whereIn' | 'whereNull' = 'where'
  const cadena: any = {
    select: () => cadena,
    selectAll: () => cadena,
    where: (_col?: any, op?: any, val?: any) => {
      if (op === 'is' && val === null) tipoWhere = 'whereNull'
      return cadena
    },
    whereIn: () => {
      tipoWhere = 'whereIn'
      return cadena
    },
    orderBy: () => cadena,
    limit: () => cadena,
    offset: () => cadena,
    forUpdate: () => cadena,
    leftJoin: () => cadena,
    innerJoin: () => cadena,
    returning: () => cadena,
    returningAll: () => cadena,
    set: (v: any) => {
      modo = 'update'
      valores = v
      control.updates.push({ tabla, valores: v })
      return cadena
    },
    values: (v: any) => {
      modo = 'insert'
      valores = v
      control.inserts.push({ tabla, valores: v })
      return cadena
    },
    updateTable: () => cadena,
    deleteFrom: () => cadena,
    execute: async () => terminal(),
    executeTakeFirst: async () => terminal(),
    executeTakeFirstOrThrow: async () => terminal(),
  }
  return cadena
}

function makeDb(): any {
  const db: any = {
    selectFrom: (tabla: string) =>
      builder(tabla, () => {
        if (tabla === 'pre_alert') return control.prealerta
        if (tabla === 'usuario') return { id: 1 }
        if (tabla === 'sivel2_gen_acto') return []
        return undefined
      }),
    updateTable: (tabla: string) =>
      builder(tabla, () => {
        if (tabla === 'pre_alert') {
          return control.prealerta
            ? {
                id: control.prealerta.id,
                status: control.prealerta._nuevoEstado ?? control.prealerta.status,
                caso_id: control.prealerta._nuevoEstado ? 101 : control.prealerta.caso_id,
                origin: control.prealerta.origin,
              }
            : undefined
        }
        return undefined
      }),
    insertInto: (tabla: string) =>
      builder(tabla, () => {
        if (tabla === 'sivel2_gen_caso') return { id: control.creada.id }
        return undefined
      }),
    deleteFrom: (tabla: string) => builder(tabla, () => undefined),
    transaction: () => ({
      execute: async (cb: any) => cb(db),
    }),
  }
  return db
}

const BUYER = '0x1111111111111111111111111111111111111111'
const DOC = '0x2222222222222222222222222222222222222222'
const SECRETO = 'secreto-sesion-de-pruebas-para-casos-93'
const AYER = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
const MANANA = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

function cookie(wallet: string): string {
  const c = crearCookieSesion({ wallet })
  if (!c) throw new Error('sin cookie')
  return `sivel3_sesion=${c.value}`
}

function req(body: unknown, wallet = BUYER): NextRequest {
  return new NextRequest('http://localhost/api/casos', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: cookie(wallet),
    },
    body: JSON.stringify(body),
  })
}

const casoValido = {
  fecha: '2026-01-15',
  titulo: 'Hecho de prueba',
  memo: 'Relato de los hechos',
}

function basePrealerta(extra: Record<string, any> = {}) {
  return {
    id: 42,
    status: 'reserved',
    origin: 'agent',
    caso_id: null,
    buyer_wallet: BUYER,
    publisher_wallet: '0xagent',
    conversion_deadline: MANANA(),
    citizen_notes: null,
    price_rule: 'prealerta:mercado:50',
    price_credits: 50,
    json_data: { titulo: 'Hecho de prueba', fecha: '2026-01-15', hechos: 'Relato' },
    source_urls: [],
    source_summary: null,
    ...extra,
  }
}

describe('API /api/casos', () => {
  beforeEach(() => {
    process.env.SIVEL3_SESSION_SECRET = SECRETO
    process.env.DOCUMENTER_WALLETS = DOC
    control.prealerta = basePrealerta()
    control.creada = { ok: true, id: 101 }
    control.actualizada = { ok: true, id: 101 }
    control.cobro = { ok: true, saldo: 80, regla: 'prealerta:convertir:20', duplicada: false }
    control.caso = null
    control.inserts = []
    control.updates = []
    control.cobros = []
    engine.crearCaso.mockClear()
    engine.actualizarCaso.mockClear()
    engine.casoPorId.mockClear()
  })

  it('401 sin sesión de sitio', async () => {
    const { POST } = await import('@/app/api/casos/route')
    const r = new NextRequest('http://localhost/api/casos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prealertaId: 42, caso: casoValido }),
    })
    const res = await POST(r)
    expect(res.status).toBe(401)
    expect((await res.json()).code).toBe('sin_sesion')
  })

  it('crea caso de comprador, cobra una vez, enlaza y pasa a converted', async () => {
    control.prealerta._nuevoEstado = 'converted'
    const { POST } = await import('@/app/api/casos/route')
    const res = await POST(
      req({
        prealertaId: 42,
        caso: casoValido,
        actos: [{ categoriaId: 4, presponsableId: 3, personaId: 8 }],
      }),
    )
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body).toMatchObject({
      ok: true,
      casoId: 101,
      modo: 'comprador',
      creditos_cobrados: 20,
    })
    expect(body.prealerta).toMatchObject({ id: 42, status: 'converted', caso_id: 101 })
    expect(engine.crearCaso).toHaveBeenCalledTimes(1)
    expect(control.cobros).toEqual([
      expect.objectContaining({
        wallet: BUYER,
        creditos: 20,
        referencia: 'prealerta:convertir:42',
        motivo: 'prealerta',
      }),
    ])
    expect(control.inserts.some((i) => i.tabla === 'sivel2_gen_acto')).toBe(true)
    expect(control.inserts.some((i) => i.tabla === 'msip_bitacora')).toBe(true)
    expect(control.updates.some((u) => u.tabla === 'pre_alert')).toBe(true)
  })

  it('permite al documentador crear el pre-caso en paid y no cobra créditos', async () => {
    control.prealerta = basePrealerta({
      status: 'converted',
      origin: 'documenter',
      buyer_wallet: null,
      publisher_wallet: DOC,
    })
    control.prealerta._nuevoEstado = 'paid'
    const { POST } = await import('@/app/api/casos/route')
    const res = await POST(req({ prealertaId: 42, caso: casoValido }, DOC))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body).toMatchObject({ ok: true, modo: 'documenter', creditos_cobrados: 0 })
    expect(body.prealerta.status).toBe('paid')
    expect(control.cobros).toEqual([])
  })

  it('rechaza billetera ajena y prealerta vencida, estado inválido o sin créditos', async () => {
    const { POST } = await import('@/app/api/casos/route')

    const ajena = await POST(req({ prealertaId: 42, caso: casoValido }, DOC))
    expect(ajena.status).toBe(403)

    control.prealerta = basePrealerta({ conversion_deadline: '2020-01-01T00:00:00Z' })
    const vencida = await POST(req({ prealertaId: 42, caso: casoValido }))
    expect(vencida.status).toBe(410)
    expect((await vencida.json()).code).toBe('plazo_vencido')

    control.prealerta = basePrealerta({ status: 'pending' })
    const estado = await POST(req({ prealertaId: 42, caso: casoValido }))
    expect(estado.status).toBe(409)
    expect((await estado.json()).code).toBe('estado_invalido')

    control.prealerta = basePrealerta()
    control.cobro = { ok: false, saldo: 0, regla: 'prealerta:convertir:20', duplicada: false }
    const sinCreditos = await POST(req({ prealertaId: 42, caso: casoValido }))
    expect(sinCreditos.status).toBe(402)
    expect((await sinCreditos.json()).code).toBe('creditos_insuficientes')
  })

  it('devuelve 422 con errores del motor y no cobra ni enlaza', async () => {
    const { POST } = await import('@/app/api/casos/route')
    control.creada = { ok: false, errores: { caso: { memo: 'requerido' } } } as any
    const res = await POST(req({ prealertaId: 42, caso: casoValido }))
    expect(res.status).toBe(422)
    expect((await res.json()).errores).toBeTruthy()
    expect(control.cobros).toEqual([])
  })

  it('es idempotente si la prealerta ya tiene caso', async () => {
    control.prealerta = basePrealerta({ caso_id: 101, status: 'converted' })
    const { POST } = await import('@/app/api/casos/route')
    const res = await POST(req({ prealertaId: 42, caso: casoValido }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ ok: true, casoId: 101, ya_creado: true })
    expect(engine.crearCaso).not.toHaveBeenCalled()
  })

  it('GET/PUT de un caso existente exigen sesión y autorización', async () => {
    const { GET, PUT } = await import('@/app/api/casos/[id]/route')
    // El caso pertenece a la prealerta del comprador; el documentador ajeno no puede editarlo.
    control.prealerta = basePrealerta({ caso_id: 101, status: 'converted' })
    const ctx = { params: Promise.resolve({ id: '101' }) }
    const sinSesion = await GET(
      new NextRequest('http://localhost/api/casos/101'),
      ctx,
    )
    expect(sinSesion.status).toBe(401)

    const putAjeno = await PUT(
      new NextRequest('http://localhost/api/casos/101', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', cookie: cookie(DOC) },
        body: JSON.stringify({ caso: casoValido }),
      }),
      ctx,
    )
    expect(putAjeno.status).toBe(403)

    const putPropio = await PUT(
      new NextRequest('http://localhost/api/casos/101', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', cookie: cookie(BUYER) },
        body: JSON.stringify({ caso: casoValido }),
      }),
      ctx,
    )
    expect(putPropio.status).toBe(200)
    expect(engine.actualizarCaso).toHaveBeenCalled()
  })
})
