import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount } from 'viem/accounts'
import { createHash, randomUUID } from 'node:crypto'

const LLAVE_CIUDADANO = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
const CIUDADANO = privateKeyToAccount(LLAVE_CIUDADANO)

const mockLlamarAgente = vi.fn()

vi.mock('@/lib/sivel3agent', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/sivel3agent')>()
  return {
    ...real,
    agenteConfigurado: () => true,
    llamarAgente: (...args: unknown[]) => mockLlamarAgente(...args),
  }
})

const estado = (globalThis as unknown as Record<string, any>).__propuestasPrueba ?? {}
;(globalThis as unknown as Record<string, any>).__propuestasPrueba = estado

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: () => (globalThis as unknown as Record<string, any>).__propuestasPrueba.db,
}))

function crearDb(opciones: { cuota?: number; existente?: unknown; insertada?: unknown }) {
  const capturado: Record<string, any> = {}
  const colaSeleccion: unknown[] = []
  colaSeleccion.push({ total: String(opciones.cuota ?? 0) })
  colaSeleccion.push(opciones.existente ?? null)

  const constructor = (): any => {
    const cadena: any = {
      select: () => cadena,
      where: () => cadena,
      values: (valores: any) => {
        capturado.valores = valores
        return cadena
      },
      onConflict: () => cadena,
      returning: () => cadena,
      executeTakeFirst: async () => {
        if (capturado.fase === 'insertar') return opciones.insertada ?? null
        capturado.fase = 'seleccion'
        return colaSeleccion.shift() ?? null
      },
    }
    return cadena
  }

  return {
    db: {
      selectFrom: (tabla: string) => {
        capturado.tablaSeleccion = tabla
        capturado.fase = 'seleccion'
        return constructor()
      },
      insertInto: (tabla: string) => {
        capturado.tabla = tabla
        capturado.fase = 'insertar'
        return constructor()
      },
    },
    capturado,
  }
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
    const { resetRateLimits } = await import('@/lib/rateLimit')
    resetRateLimits()
  })

  afterEach(() => {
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
    expect(json.payment.amount).toBe('1000000')
    expect(fake.capturado.tabla).toBe('pre_alert')
    expect(fake.capturado.valores.status).toBe('draft')
    expect(fake.capturado.valores.publisher_wallet).toBe(CIUDADANO.address.toLowerCase())
    expect(fake.capturado.valores.source_urls).toBe('["https://ejemplo.test/nota"]')
    expect(fake.capturado.valores.event_hash).toMatch(/^0x[0-9a-f]{64}$/)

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
    expect(fake.capturado.valores.source_urls).toBe('[]')
    expect(fake.capturado.valores.source_summary).toBe('Propuesta del ciudadano (notas)')
    const extraer = mockLlamarAgente.mock.calls[0][0]
    expect(extraer.ruta).toBe('/api/revision/extraer')
    expect(JSON.parse(extraer.cuerpo)).toMatchObject({ origen: 'notas' })
  })

  it('responde 422 sin_caso si el modelo no propone un caso', async () => {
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
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('sin_caso')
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
