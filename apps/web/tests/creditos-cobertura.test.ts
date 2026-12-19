import { beforeEach, describe, expect, it, vi } from 'vitest'

import { resetRateLimits } from '@/lib/rateLimit'

const WALLET = '0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C'

const control = {
  saldo: 90,
  gasto: { ok: true, motivo: 'ok', saldo: 90 } as { ok: boolean; motivo: string; saldo: number },
  ultimaGasto: null as any,
  movimientos: [{ id: 1, delta: -4, reason: 'detalle', reference: 'detalle:1', gas_version: 1, rule: 'ficha:base', created_at: new Date() }],
  caso: {
    id: '42',
    titulo: 'Caso',
    hechos: 'Hechos',
    fecha: '2024-01-15',
    hora: null,
    departamento: 'Cauca',
    municipio: 'Popayán',
    centro_poblado: null,
    lugar: null,
    presuntos_responsables: ['Ejército Nacional'],
    victimas: [],
    victimas_colectivas: [],
    actos: [],
    contextos: [],
    observaciones: [],
  },
  casoExport: {
    id: 42,
    titulo: 'Caso',
    hechos: 'Hechos',
    fecha: '2024-01-15',
    hora: null,
    ubicacion: { departamento: 'Cauca', municipio: 'Popayán', latitud: 2.44, longitud: -76.6 },
    victimas: { total: 0, colectivas: [] },
    presuntos_responsables: ['Ejército Nacional'],
    actos: [],
    contextos: [],
    fuentes: [],
  },
  pase: null as Date | null,
  apiKey: { api_key: 'sivel3_abc', wallet: WALLET, calls_remaining: 1000 },
  consumo: { ok: true, remaining: 999 } as { ok: boolean; remaining: number },
  llamadas: 1000,
  casos: [{ id: 1, titulo: 'Caso 1', fecha: new Date('2024-01-01'), departamento: 'Cauca', municipio: 'Popayán' }],
  cuota: { ok: true, duplicada: false, saldo: 100, periodo: '2026-12', monto: 100 },
  cuotas: 0,
  pases: 0,
  apiKeys: 0,
}

const dbFalso = {
  selectFrom: () => {
    const cadena: any = {
      leftJoin: () => cadena,
      select: () => cadena,
      orderBy: () => cadena,
      limit: () => cadena,
      offset: () => cadena,
      execute: async () => control.casos,
    }
    return cadena
  },
  transaction: () => ({
    execute: async (callback: (trx: any) => Promise<any>) => callback(dbFalso),
  }),
}

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => dbFalso }))
vi.mock('@/lib/casoEstructurado', () => ({
  cargarCasoEstructurado: async () => control.caso,
}))
vi.mock('@/lib/exportacion', async () => {
  const real = await vi.importActual<typeof import('@/lib/exportacion')>('@/lib/exportacion')
  return { ...real, casoEstructurado: async () => control.casoExport }
})
vi.mock('@/lib/creditos', async () => {
  const real = await vi.importActual<typeof import('@/lib/creditos')>('@/lib/creditos')
  return {
    ...real,
    gastar: async (_db: unknown, opciones: any) => {
      control.ultimaGasto = opciones
      return control.gasto
    },
    gastarEnTransaccion: async (_db: unknown, opciones: any) => {
      control.ultimaGasto = opciones
      return control.gasto
    },
    saldoDe: async () => control.saldo,
    historialDe: async () => control.movimientos,
    otorgarPaseDia: async () => {
      control.pases += 1
      return { wallet: WALLET, expires_at: new Date('2026-12-16T12:00:00Z') }
    },
    expiraPaseDia: async () => control.pase,
    crearApiKey: async () => {
      control.apiKeys += 1
      return control.apiKey
    },
    llamadasApiDe: async () => control.llamadas,
    consumirLlamadaApi: async () => control.consumo,
    cuotaMensual: async () => {
      control.cuotas += 1
      return control.cuota
    },
    cuotaMensualEnTransaccion: async () => {
      control.cuotas += 1
      return control.cuota
    },
  }
})

async function moduloDe(path: string): Promise<{ GET?: any }> {
  switch (path) {
    case 'app/api/credits/history/route':
      return import('@/app/api/credits/history/route')
    case 'app/api/cases/[id]/structured/route':
      return import('@/app/api/cases/[id]/structured/route')
    case 'app/api/cases/[id]/export/route':
      return import('@/app/api/cases/[id]/export/route')
    case 'app/api/credits/day-pass/route':
      return import('@/app/api/credits/day-pass/route')
    case 'app/api/credits/api-pack/route':
      return import('@/app/api/credits/api-pack/route')
    case 'app/api/v1/cases/route':
      return import('@/app/api/v1/cases/route')
    case 'app/api/credits/balance/route':
      return import('@/app/api/credits/balance/route')
    default:
      throw new Error(`ruta desconocida: ${path}`)
  }
}

async function getRoute(path: string, url: string, headers: Record<string, string> = {}) {
  const mod = await moduloDe(path)
  const id = url.match(/\/cases\/(\d+)/)?.[1] ?? '42'
  const res = await (mod.GET as any)(
    new Request(url, { headers }),
    { params: Promise.resolve({ id }) },
  )
  const tipo = res.headers.get('content-type') || ''
  const body = tipo.includes('json') ? await res.json().catch(() => null) : null
  return { res, body }
}

describe('cobertura de créditos (R-#17, R-#72)', () => {
  beforeEach(() => {
    resetRateLimits()
    control.saldo = 90
    control.gasto = { ok: true, motivo: 'ok', saldo: 90 }
    control.ultimaGasto = null
    control.cuotas = 0
    control.pases = 0
    control.apiKeys = 0
    control.pase = null
    control.consumo = { ok: true, remaining: 999 }
    control.casos = [{ id: 1, titulo: 'Caso 1', fecha: new Date('2024-01-01'), departamento: 'Cauca', municipio: 'Popayán' }]
  })

  it('expone el historial del libro mayor', async () => {
    const { res, body } = await getRoute(
      'app/api/credits/history/route',
      `http://localhost/api/credits/history?wallet=${WALLET}`,
    )
    expect(res.status).toBe(200)
    expect(body.wallet).toBe(WALLET.toLowerCase())
    expect(body.movimientos).toHaveLength(1)

    const invalida = await getRoute('app/api/credits/history/route', 'http://localhost/api/credits/history')
    expect(invalida.res.status).toBe(400)
  })

  it('cobra 10 créditos por caso estructurado y 50 por exportación', async () => {
    const structured = await getRoute(
      'app/api/cases/[id]/structured/route',
      `http://localhost/api/cases/42/structured?wallet=${WALLET}`,
    )
    expect(structured.res.status).toBe(200)
    expect(structured.body.costo_creditos).toBe(10)
    expect(control.ultimaGasto).toMatchObject({
      creditos: 10,
      motivo: 'caso',
      regla: 'caso:base',
      gasVersion: 3,
    })

    const exportJson = await getRoute(
      'app/api/cases/[id]/export/route',
      `http://localhost/api/cases/42/export?wallet=${WALLET}&format=json`,
    )
    expect(exportJson.res.status).toBe(200)
    expect(control.ultimaGasto).toMatchObject({ creditos: 50, motivo: 'exportacion' })
    expect(exportJson.res.headers.get('x-credito-costo')).toBe('50')
    expect(exportJson.body.relatos[0]).toMatchObject({
      organizacion_responsable: 'Banco de Datos del CINEP',
      id_relato: '42',
      forma_compartir: 'publico',
    })

    const exportXml = await getRoute(
      'app/api/cases/[id]/export/route',
      `http://localhost/api/cases/42/export?wallet=${WALLET}&format=xrlat`,
    )
    expect(exportXml.res.headers.get('content-type')).toContain('application/xml')
    expect(await exportXml.res.text()).toContain('<relatos>')
  })

  it('permite gastar créditos sin importar la lista blanca de compra de créditos', async () => {
    delete process.env.SIVEL3_PURCHASE_WALLETS
    const structured = await getRoute(
      'app/api/cases/[id]/structured/route',
      `http://localhost/api/cases/42/structured?wallet=${WALLET}`,
    )
    expect(structured.res.status).toBe(200)
    expect(control.ultimaGasto).toMatchObject({ creditos: 10 })
  })

  it('responde 402 sin créditos o sin billetera y valida el formato', async () => {
    const sinBilletera = await getRoute(
      'app/api/cases/[id]/structured/route',
      'http://localhost/api/cases/42/structured',
    )
    expect(sinBilletera.res.status).toBe(402)
    expect(sinBilletera.body.code).toBe('billetera_requerida')

    control.gasto = { ok: false, motivo: 'sin_saldo', saldo: 3 }
    const sinSaldo = await getRoute(
      'app/api/cases/[id]/export/route',
      `http://localhost/api/cases/42/export?wallet=${WALLET}`,
    )
    expect(sinSaldo.res.status).toBe(402)
    expect(sinSaldo.body.code).toBe('creditos_insuficientes')

    const formato = await getRoute(
      'app/api/cases/[id]/export/route',
      `http://localhost/api/cases/42/export?wallet=${WALLET}&format=pdf`,
    )
    expect(formato.res.status).toBe(400)
    expect(formato.body.code).toBe('formato_invalido')
  })

  it('vende el día de consulta (300) y reporta su estado', async () => {
    const { POST } = await import('@/app/api/credits/day-pass/route')
    const res = await (POST as any)(
      new Request('http://localhost/api/credits/day-pass', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet: WALLET }),
      }),
    )
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ active: true, creditos: 300 })
    expect(control.ultimaGasto).toMatchObject({ creditos: 300, motivo: 'dia_consulta' })

    control.pase = new Date(Date.now() + 3600_000)
    const estado = await getRoute(
      'app/api/credits/day-pass/route',
      `http://localhost/api/credits/day-pass?wallet=${WALLET}`,
    )
    expect(estado.body.active).toBe(true)
  })

  it('vende el paquete de API (500 créditos por 1.000 llamadas) y cobra cada llamada', async () => {
    const { POST } = await import('@/app/api/credits/api-pack/route')
    const res = await (POST as any)(
      new Request('http://localhost/api/credits/api-pack', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet: WALLET }),
      }),
    )
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ api_key: 'sivel3_abc', calls_remaining: 1000, creditos: 500 })
    expect(control.ultimaGasto).toMatchObject({ creditos: 500, motivo: 'api' })

    const listado = await getRoute(
      'app/api/v1/cases/route',
      'http://localhost/api/v1/cases?limit=1&offset=0',
      { authorization: 'Bearer sivel3_abc' },
    )
    expect(listado.res.status).toBe(200)
    expect(listado.body.calls_remaining).toBe(999)
    expect(listado.body.casos).toHaveLength(1)
    expect(listado.body.next_offset).toBe(1)

    const sinClave = await getRoute('app/api/v1/cases/route', 'http://localhost/api/v1/cases')
    expect(sinClave.res.status).toBe(401)
    const limite = await getRoute(
      'app/api/v1/cases/route',
      'http://localhost/api/v1/cases?limit=1001',
      { 'x-api-key': 'sivel3_abc' },
    )
    expect(limite.res.status).toBe(400)

    control.consumo = { ok: false, remaining: 0 }
    const agotada = await getRoute(
      'app/api/v1/cases/route',
      'http://localhost/api/v1/cases',
      { 'x-api-key': 'sivel3_abc' },
    )
    expect(agotada.res.status).toBe(402)
  })

  it('acredita la cuota mensual antes de cobrar en las rutas directas', async () => {
    await getRoute(
      'app/api/cases/[id]/structured/route',
      `http://localhost/api/cases/42/structured?wallet=${WALLET}`,
    )
    await getRoute(
      'app/api/cases/[id]/export/route',
      `http://localhost/api/cases/42/export?wallet=${WALLET}`,
    )
    const { POST: comprarPase } = await import('@/app/api/credits/day-pass/route')
    await (comprarPase as any)(
      new Request('http://localhost/api/credits/day-pass', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet: WALLET }),
      }),
    )
    const { POST: comprarApi } = await import('@/app/api/credits/api-pack/route')
    await (comprarApi as any)(
      new Request('http://localhost/api/credits/api-pack', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet: WALLET }),
      }),
    )
    expect(control.cuotas).toBe(4)
  })

  it('no repite efectos laterales cuando la referencia es duplicada', async () => {
    control.gasto = { ok: true, motivo: 'duplicada', saldo: 80 }
    const { POST: comprarApi } = await import('@/app/api/credits/api-pack/route')
    const api = await (comprarApi as any)(
      new Request('http://localhost/api/credits/api-pack', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet: WALLET, reference: 'repetida' }),
      }),
    )
    expect(api.status).toBe(409)
    expect((await api.json()).code).toBe('referencia_repetida')
    expect(control.apiKeys).toBe(0)

    control.pase = new Date(Date.now() + 3600_000)
    const { POST: comprarPase } = await import('@/app/api/credits/day-pass/route')
    const pase = await (comprarPase as any)(
      new Request('http://localhost/api/credits/day-pass', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet: WALLET, reference: 'repetida' }),
      }),
    )
    expect(pase.status).toBe(200)
    expect((await pase.json()).duplicada).toBe(true)
    expect(control.pases).toBe(0)
  })

  it('el saldo entrega la cuota mensual de la billetera', async () => {
    const { res, body } = await getRoute(
      'app/api/credits/balance/route',
      `http://localhost/api/credits/balance?wallet=${WALLET}`,
    )
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ wallet: WALLET.toLowerCase(), credits: 100, cuota: { mensual: 100 } })
  })
})
