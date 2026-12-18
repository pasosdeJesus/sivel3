import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount } from 'viem/accounts'
import { createHash, randomUUID } from 'node:crypto'

const LLAVE_CIUDADANO = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const CIUDADANO = privateKeyToAccount(LLAVE_CIUDADANO)

const mockLlamarAgente = vi.fn()
const creditosControl = {
  gastoOk: true,
  saldo: 100,
  gastos: [] as any[],
  devoluciones: [] as any[],
}

vi.mock('@/lib/sivel3agent', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/sivel3agent')>()
  return {
    ...real,
    agenteConfigurado: () => true,
    llamarAgente: (...args: unknown[]) => mockLlamarAgente(...args),
  }
})

vi.mock('@/lib/creditos', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/creditos')>()
  return {
    ...real,
    cuotaMensual: async () => ({ ok: true, duplicada: false, saldo: creditosControl.saldo, periodo: '2026-12', monto: 100 }),
    gastar: async (_db: unknown, opciones: any) => {
      creditosControl.gastos.push(opciones)
      if (!creditosControl.gastoOk) {
        return { ok: false, motivo: 'sin_saldo', saldo: creditosControl.saldo }
      }
      creditosControl.saldo -= opciones.creditos
      return { ok: true, motivo: 'ok', saldo: creditosControl.saldo }
    },
    acreditar: async (_db: unknown, opciones: any) => {
      creditosControl.devoluciones.push(opciones)
      creditosControl.saldo += opciones.creditos
      return { ok: true, duplicada: false, saldo: creditosControl.saldo }
    },
  }
})

const estado = (globalThis as unknown as Record<string, any>).__propuestasPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__propuestasPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__propuestasPrueba.db,
}))

function crearDb(opciones: { cuota?: number; existente?: unknown; insertada?: unknown }) {
  const capturado: { porTabla: Record<string, any>; [key: string]: any } = { porTabla: {} }
  const colaSeleccion: unknown[] = []
  colaSeleccion.push({ total: String(opciones.cuota ?? 0) })
  colaSeleccion.push(opciones.existente ?? null)

  const cadenaSelect: any = {
    select: () => cadenaSelect,
    where: () => cadenaSelect,
    orderBy: () => cadenaSelect,
    limit: () => cadenaSelect,
    executeTakeFirst: async () => colaSeleccion.shift() ?? null,
  }

  const cadenaInsert = (tabla: string): any => {
    const cadena: any = {
      values: (valores: any) => {
        capturado.porTabla[tabla] = valores
        return cadena
      },
      onConflict: () => cadena,
      returning: () => cadena,
      execute: async () => undefined,
      executeTakeFirst: async () =>
        tabla === 'pre_alert' ? (opciones.insertada ?? null) : undefined,
    }
    return cadena
  }

  const db: any = {
    selectFrom: (tabla: string) => {
      capturado.tablaSeleccion = tabla
      return cadenaSelect
    },
    insertInto: (tabla: string) => {
      capturado.tabla = tabla
      return cadenaInsert(tabla)
    },
  }
  db.transaction = () => ({ execute: async (cb: (trx: any) => unknown) => cb(db) })

  return { db, capturado }
}

function sha256Hex(texto: string): string {
  return createHash('sha256').update(texto).digest('hex')
}

async function firmar(cuerpo: string, opciones: { timestamp?: number; nonce?: string } = {}) {
  const timestamp = opciones.timestamp ?? Math.floor(Date.now() / 1000)
  const nonce = opciones.nonce ?? randomUUID()
  const mensaje = `propuesta:${sha256Hex(cuerpo)}:${timestamp}:${nonce}`
  const signature = await CIUDADANO.signMessage({ message: mensaje })
  return {
    'content-type': 'application/json',
    'x-citizen-address': CIUDADANO.address.toLowerCase(),
    'x-citizen-signature': signature,
    'x-citizen-timestamp': String(timestamp),
    'x-citizen-nonce': nonce,
  }
}

type Ruta = typeof import('@/app/api/propuestas/route')

function agenteUrl() {
  return [
    { status: 202, contentType: 'application/json', headers: {}, body: JSON.stringify({ ingesta_id: 7, estado: 'en_cola' }) },
    {
      status: 200,
      contentType: 'application/json',
      headers: { 'retry-after': '1' },
      body: JSON.stringify({ ingesta_id: 7, estado: 'listo', source_id: 11, texto_automatico: 'Texto' }),
    },
    {
      status: 200,
      contentType: 'application/json',
      headers: {},
      body: JSON.stringify({
        relatos: [{ titulo: 'Caso del URL', fecha: '2026-01-01', departamento: 'Putumayo', municipio: 'Mocoa' }],
        avisos: [],
      }),
    },
  ]
}

function agenteNotas(relatos: unknown[] = [{ titulo: 'Caso de notas', fecha: '2026-02-01' }]) {
  return [
    {
      status: 200,
      contentType: 'application/json',
      headers: {},
      body: JSON.stringify({ relatos, avisos: [] }),
    },
  ]
}

describe('POST /api/propuestas (propuesta de ciudadano)', () => {
  beforeEach(async () => {
    vi.resetModules()
    mockLlamarAgente.mockReset()
    creditosControl.gastoOk = true
    creditosControl.saldo = 100
    creditosControl.gastos = []
    creditosControl.devoluciones = []
    process.env.SIVEL3_NOTES_KEY = Buffer.alloc(32, 7).toString('base64')
    const { resetRateLimits } = await import('@/lib/rateLimit')
    resetRateLimits()
  })

  afterEach(() => {
    delete process.env.SIVEL3_NOTES_KEY
    vi.clearAllMocks()
  })

  it('convierte un URL en un borrador privado del ciudadano', async () => {
    const fake = crearDb({ insertada: { id: 21, status: 'draft' } })
    estado.db = fake.db
    for (const respuesta of agenteUrl()) mockLlamarAgente.mockResolvedValueOnce(respuesta)

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ url: 'https://ejemplo.test/nota' })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    const json = await res.json()

    expect(res.status).toBe(201)
    expect(json.pre_alert_id).toBe(21)
    expect(json.status).toBe('draft')
    expect(json.price_credits).toBe(20)
    expect(json.price_rule).toBe('prealerta:autor:20')
    expect(json.analysis_cost).toBe(20)
    expect(json.priority_until).toBeTruthy()
    expect(json.payment).toBeUndefined()
    expect(creditosControl.gastos).toHaveLength(1)
    expect(creditosControl.gastos[0]).toMatchObject({
      creditos: 20,
      motivo: 'propuesta_analisis',
      regla: 'propuesta:analisis:20',
      gasVersion: 2,
    })
    expect(fake.capturado.porTabla.pre_alert).toBeTruthy()
    const preAlert = fake.capturado.porTabla.pre_alert
    expect(preAlert.status).toBe('draft')
    expect(preAlert.origin).toBe('citizen')
    expect(preAlert.publisher_wallet).toBe(CIUDADANO.address.toLowerCase())
    expect(preAlert.source_urls).toBe('["https://ejemplo.test/nota"]')
    expect(preAlert.event_hash).toMatch(/^0x[0-9a-f]{64}$/)
    expect(preAlert.price_credits).toBe(20)
    expect(preAlert.price_rule).toBe('prealerta:autor:20')
    expect(preAlert.priority_until).toBeInstanceOf(Date)
    expect(fake.capturado.porTabla.pre_alert_note).toBeUndefined()

    const extraer = mockLlamarAgente.mock.calls[2][0]
    expect(extraer.ruta).toBe('/api/revision/extraer')
    expect(JSON.parse(extraer.cuerpo)).toMatchObject({ ingesta_id: 7, origen: 'noticia' })
  })

  it('convierte notas propias sin persistirlas en el agente', async () => {
    const fake = crearDb({ insertada: { id: 22, status: 'draft' } })
    estado.db = fake.db
    for (const respuesta of agenteNotas()) mockLlamarAgente.mockResolvedValueOnce(respuesta)

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)

    expect(res.status).toBe(201)
    expect(fake.capturado.porTabla.pre_alert.source_urls).toBe('[]')
    expect(fake.capturado.porTabla.pre_alert.source_summary).toBe('Propuesta del ciudadano (notas)')
    const nota = fake.capturado.porTabla.pre_alert_note
    expect(nota.pre_alert_id).toBe(22)
    expect(nota.kind).toBe('proposal')
    expect(nota.ciphertext).toBeTruthy()
    expect(nota.iv).toBeTruthy()
    expect(nota.auth_tag).toBeTruthy()
    expect(nota.key_version).toBe(1)
    expect(JSON.stringify(nota)).not.toContain('x'.repeat(200))
    const extraer = mockLlamarAgente.mock.calls[0][0]
    expect(extraer.ruta).toBe('/api/revision/extraer')
    expect(JSON.parse(extraer.cuerpo)).toMatchObject({ origen: 'notas' })
  })

  it('falla cerrado si no hay llave para cifrar notas', async () => {
    const fake = crearDb({ insertada: { id: 23, status: 'draft' } })
    estado.db = fake.db
    delete process.env.SIVEL3_NOTES_KEY

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.code).toBe('notas_no_configuradas')
    expect(body.motivo).toBe('key_faltante')
    expect(mockLlamarAgente).not.toHaveBeenCalled()
    expect(creditosControl.gastos).toHaveLength(0)
  })

  it('responde 422 sin_caso no reembolsable y ofrece apelación', async () => {
    const fake = crearDb({})
    estado.db = fake.db
    for (const respuesta of agenteNotas([])) mockLlamarAgente.mockResolvedValueOnce(respuesta)

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    const body = await res.json()
    expect(res.status).toBe(422)
    expect(body).toMatchObject({
      code: 'sin_caso',
      no_reembolsable: true,
      creditos: 20,
      apelacion: '/api/propuestas/apelacion',
    })
    expect(creditosControl.gastos).toHaveLength(1)
    expect(creditosControl.devoluciones).toHaveLength(0)
  })

  it('devuelve los 20 créditos si el agente falla', async () => {
    const fake = crearDb({})
    estado.db = fake.db
    mockLlamarAgente.mockResolvedValueOnce({
      status: 500,
      contentType: 'application/json',
      headers: {},
      body: JSON.stringify({ error: 'caido' }),
    })

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    expect(res.status).toBe(502)
    expect(creditosControl.gastos).toHaveLength(1)
    expect(creditosControl.devoluciones).toHaveLength(1)
    expect(creditosControl.devoluciones[0]).toMatchObject({
      creditos: 20,
      motivo: 'devolucion',
      regla: 'propuesta:devolucion',
    })
  })

  it('responde 402 creditos_insuficientes sin llamar al agente', async () => {
    const fake = crearDb({})
    estado.db = fake.db
    creditosControl.gastoOk = false
    creditosControl.saldo = 5

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    const body = await res.json()
    expect(res.status).toBe(402)
    expect(body.code).toBe('creditos_insuficientes')
    expect(body.creditos).toBe(20)
    expect(mockLlamarAgente).not.toHaveBeenCalled()
  })

  it('responde 409 si el caso ya tiene una prealerta', async () => {
    const fake = crearDb({ existente: { id: 33 } })
    estado.db = fake.db
    for (const respuesta of agenteNotas()) mockLlamarAgente.mockResolvedValueOnce(respuesta)

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    const json = await res.json()
    expect(res.status).toBe(409)
    expect(json.code).toBe('duplicada')
    expect(json.pre_alert_id).toBe(33)
    expect(creditosControl.devoluciones).toHaveLength(1)
    expect(creditosControl.devoluciones[0]).toMatchObject({
      creditos: 20,
      motivo: 'devolucion',
    })
  })

  it('aplica la cuota de 5 borradores por día', async () => {
    const fake = crearDb({ cuota: 5 })
    estado.db = fake.db

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    expect(res.status).toBe(429)
    expect((await res.json()).code).toBe('cuota_borradores')
    expect(mockLlamarAgente).not.toHaveBeenCalled()
    expect(creditosControl.gastos).toHaveLength(0)
  })

  it('rechaza url y notas en la misma propuesta', async () => {
    const fake = crearDb({})
    estado.db = fake.db

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ url: 'https://ejemplo.test/nota', texto: 'x'.repeat(200) })
    const req = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: await firmar(cuerpo),
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(req)
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('datos_invalidos')
  })

  it('rechaza firmas inválidas y nonces repetidos', async () => {
    const fake = crearDb({ insertada: { id: 24, status: 'draft' } })
    estado.db = fake.db
    for (const respuesta of agenteNotas()) mockLlamarAgente.mockResolvedValueOnce(respuesta)

    const { POST } = await import('@/app/api/propuestas/route')
    const cuerpo = JSON.stringify({ texto: 'x'.repeat(200) })
    const headers = await firmar(cuerpo)

    const ajena = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers: { ...headers, 'x-citizen-address': '0x1111111111111111111111111111111111111111' },
      body: cuerpo,
    })
    expect((await (POST as Ruta['POST'])(ajena)).status).toBe(401)

    const primera = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers,
      body: cuerpo,
    })
    expect((await (POST as Ruta['POST'])(primera)).status).toBe(201)

    const repetida = new NextRequest('http://localhost/api/propuestas', {
      method: 'POST',
      headers,
      body: cuerpo,
    })
    const res = await (POST as Ruta['POST'])(repetida)
    expect(res.status).toBe(401)
    expect((await res.json()).code).toBe('nonce_repetido')
  })
})
