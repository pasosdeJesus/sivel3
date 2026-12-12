import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const control = {
  caso: {
    id: 7,
    titulo: 'Caso de prueba <con> & símbolos',
    hechos: 'Hechos',
    fecha: '2026-01-01',
    hora: '10:00',
    ubicacion: { departamento: 'Cauca', municipio: 'Popayán', latitud: 2.44, longitud: -76.6 },
    victimas: { total: 2, colectivas: [{ grupo: 'Consejo comunitario', personas_aprox: 30 }] },
    presuntos_responsables: ['Ejército'],
    actos: [{ categoria: 'AMENAZA INDIVIDUAL', presunto_responsable: 'Ejército' }],
    contextos: ['CONFLICTO ARMADO'],
    fuentes: [{ nombre_fuente: 'El Tiempo', fecha_fuente: '2026-01-02' }],
  } as any,
  cobro: { ok: true, saldo: 150, regla: 'caso:estructurado' },
  consulta: { activa: false, expires_at: null as Date | null },
}

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => ({}) }))
vi.mock('@/lib/exportacion', async () => {
  const real = await vi.importActual<typeof import('@/lib/exportacion')>('@/lib/exportacion')
  return { ...real, casoEstructurado: async () => control.caso }
})
vi.mock('@/lib/cobros', async () => {
  const real = await vi.importActual<typeof import('@/lib/cobros')>('@/lib/cobros')
  return { ...real, cobrarOperacion: async () => control.cobro }
})
vi.mock('@/lib/consulta', async () => {
  const real = await vi.importActual<typeof import('@/lib/consulta')>('@/lib/consulta')
  return {
    ...real,
    consultaDe: async () => control.consulta,
    activarConsulta: async () => new Date('2026-12-12T12:00:00Z'),
  }
})

const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'

async function pedir(ruta: string, wallet = WALLET) {
  const separador = ruta.includes('?') ? '&' : '?'
  const url = `http://localhost${ruta}${separador}wallet=${wallet}`
  const req = new Request(url) as any
  req.nextUrl = new URL(url)
  return req
}

describe('caso estructurado y exportación (VISION.md §5, R-#72)', () => {
  beforeEach(() => {
    control.cobro = { ok: true, saldo: 150, regla: 'caso:estructurado' }
  })

  it('el caso estructurado cuesta 10 créditos y no expone nombres de víctimas', async () => {
    const { GET } = await import('@/app/api/cases/[id]/estructurado/route')
    const res = await (GET as any)(await pedir('/api/cases/7/estructurado'), {
      params: Promise.resolve({ id: '7' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.cuota).toMatchObject({ creditos: 10, saldo: 150 })
    expect(body.caso.victimas.total).toBe(2)
    expect(JSON.stringify(body)).not.toMatch(/"nombre"\s*:/)
    expect(JSON.stringify(body)).not.toMatch(/documento/i)
  })

  it('responde 402 sin créditos y 400 sin billetera', async () => {
    control.cobro = { ok: false, saldo: 3, regla: 'caso:estructurado' }
    const { GET } = await import('@/app/api/cases/[id]/estructurado/route')
    const sinSaldo = await (GET as any)(await pedir('/api/cases/7/estructurado'), {
      params: Promise.resolve({ id: '7' }),
    })
    expect(sinSaldo.status).toBe(402)
    expect((await sinSaldo.json()).code).toBe('creditos_insuficientes')

    const sinWallet = await (GET as any)(await pedir('/api/cases/7/estructurado', 'nope'), {
      params: Promise.resolve({ id: '7' }),
    })
    expect(sinWallet.status).toBe(400)
  })

  it('exporta JSON con el esquema del relato y XRLAT como XML escapado', async () => {
    const { GET } = await import('@/app/api/cases/[id]/exportar/route')

    const json = await (GET as any)(await pedir('/api/cases/7/exportar?formato=json'), {
      params: Promise.resolve({ id: '7' }),
    })
    expect(json.status).toBe(200)
    expect(json.headers.get('content-type')).toMatch(/application\/json/)
    expect(json.headers.get('content-disposition')).toMatch(/caso-7\.json/)
    const cuerpo = JSON.parse(await json.text())
    expect(cuerpo.relatos[0]).toMatchObject({
      id_relato: '7',
      organizacion_responsable: 'Banco de Datos del CINEP',
      departamento: 'Cauca',
    })

    const xml = await (GET as any)(await pedir('/api/cases/7/exportar?formato=xrlat'), {
      params: Promise.resolve({ id: '7' }),
    })
    expect(xml.status).toBe(200)
    expect(xml.headers.get('content-type')).toMatch(/application\/xml/)
    const texto = await xml.text()
    expect(texto).toContain('<relatos>')
    expect(texto).toContain('<id_relato>7</id_relato>')
    // Los caracteres especiales del título van escapados.
    expect(texto).toContain('&lt;con&gt; &amp; símbolos')
  })

  it('rechaza un formato desconocido', async () => {
    const { GET } = await import('@/app/api/cases/[id]/exportar/route')
    const res = await (GET as any)(await pedir('/api/cases/7/exportar?formato=csv'), {
      params: Promise.resolve({ id: '7' }),
    })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('formato_invalido')
  })
})

describe('día de consulta (300 créditos)', () => {
  afterEach(() => {
    control.consulta = { activa: false, expires_at: null }
    control.cobro = { ok: true, saldo: 150, regla: 'consulta:dia' }
  })

  it('informa el estado del pase', async () => {
    control.consulta = { activa: true, expires_at: new Date('2026-12-12T12:00:00Z') }
    const { GET } = await import('@/app/api/credits/consulta/route')
    const res = await (GET as any)(await pedir('/api/credits/consulta'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ activa: true, costo_creditos: 300, horas: 24 })
  })

  it('compra el pase y responde 402 si no alcanzan los créditos', async () => {
    const { POST } = await import('@/app/api/credits/consulta/route')
    const comprar = async () =>
      (POST as any)(
        new Request('http://localhost/api/credits/consulta', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ wallet: WALLET }),
        }),
      )

    const res = await comprar()
    expect(res.status).toBe(200)
    expect((await res.json()).activa).toBe(true)

    control.cobro = { ok: false, saldo: 10, regla: 'consulta:dia' }
    const sinSaldo = await comprar()
    expect(sinSaldo.status).toBe(402)
    expect((await sinSaldo.json()).creditos).toBe(300)
  })
})
