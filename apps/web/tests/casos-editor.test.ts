import { describe, expect, it, vi } from 'vitest'

import {
  comoPrealertaEditor,
  dbEnTransaccion,
  evaluarAccesoPrealerta,
  normalizarActos,
  normalizarEntradaCaso,
  prefillDesdePrealerta,
  type CatalogosCaso,
  type PrealertaEditor,
} from '@/lib/casosEditor'

const catalogos: CatalogosCaso = {
  departamentos: [
    { id: 1, nombre: 'Putumayo', paisId: 170 },
    { id: 2, nombre: 'Antioquia', paisId: 170 },
  ],
  municipios: [
    { id: 10, nombre: 'Mocoa', departamentoId: 1 },
    { id: 20, nombre: 'Medellín', departamentoId: 2 },
  ],
  presponsables: [{ id: 3, nombre: 'Grupo Armado' }],
  categorias: [{ id: 4, nombre: 'Homicidio' }],
  contextos: [{ id: 5, nombre: 'Conflicto armado' }],
  fuentes: [{ id: 6, nombre: 'El Tiempo' }],
  etiquetas: [{ id: 7, nombre: 'Prioritario' }],
  personas: [{ id: 8, nombre: 'Ana Pérez' }],
  usuarioId: 1,
}

function prealerta(extra: Partial<PrealertaEditor> = {}): PrealertaEditor {
  return {
    id: 42,
    status: 'reserved',
    origin: 'agent',
    caso_id: null,
    buyer_wallet: '0xbuyer',
    publisher_wallet: '0xagent',
    conversion_deadline: '2030-01-01T00:00:00Z',
    citizen_notes: 'Una nota ciudadana',
    price_rule: 'prealerta:mercado:50',
    price_credits: 50,
    json_data: {
      titulo: 'Hecho de prueba',
      fecha: '2026-01-15',
      hechos: 'Descripción original',
      departamento: 'PUTUMAYO',
      municipio: 'MOCOA',
      lugar: 'Vereda La Paz',
      presuntos: ['Grupo Armado'],
      contextos: ['Conflicto armado'],
      etiquetas: ['Prioritario'],
    },
    source_urls: ['https://example.org/nota'],
    source_summary: 'Resumen de la fuente',
    ...extra,
  }
}

describe('prefillDesdePrealerta', () => {
  it('precarga datos básicos, ubicación, presuntos y fuentes sin perder notas', () => {
    const prefill = prefillDesdePrealerta(prealerta(), catalogos)
    expect(prefill.caso.fecha).toBe('2026-01-15')
    expect(prefill.caso.titulo).toBe('Hecho de prueba')
    expect(prefill.caso.memo).toContain('Descripción original')
    expect(prefill.caso.memo).toContain('Notas ciudadanas: Una nota ciudadana')
    expect(prefill.caso.ubicaciones?.[0]).toMatchObject({
      paisId: 170,
      departamentoId: 1,
      municipioId: 10,
      lugar: 'Vereda La Paz',
      principal: true,
    })
    expect(prefill.caso.presuntosResponsables).toEqual([
      { presponsableId: 3, tipo: 0 },
    ])
    expect(prefill.caso.contextos).toEqual([5])
    expect(prefill.caso.etiquetas).toEqual([{ etiquetaId: 7 }])
    expect(prefill.caso.otrasFuentes?.[0]).toMatchObject({
      nombre: 'https://example.org/nota',
      fecha: '2026-01-15',
      tfuente: 'Indirecta',
    })
  })

  it('tolera prealerta sin ubicación reconocida y conserva la sugerencia', () => {
    const prefill = prefillDesdePrealerta(
      prealerta({ json_data: { fecha: '2026-01-15', departamento: 'Desconocido', municipio: 'Nada' } }),
      catalogos,
    )
    expect(prefill.caso.ubicaciones).toEqual([])
    expect(prefill.ubicacionSugerida).toEqual({
      departamento: 'Desconocido',
      municipio: 'Nada',
    })
    expect(prefill.caso.memo).toBe('Notas ciudadanas: Una nota ciudadana')
  })
})

describe('normalizarEntradaCaso', () => {
  it('conserva sólo campos conocidos y arreglos de objetos', () => {
    const entrada = normalizarEntradaCaso({
      fecha: '2026-01-01',
      memo: 'Hechos',
      titulo: 'Título',
      desconocido: 'no debe pasar',
      victimas: [{ personaId: 8 }, null, 'texto'],
      contextos: [1, '2', -1],
    })
    expect(entrada).toBeTruthy()
    expect((entrada as any).desconocido).toBeUndefined()
    expect(entrada?.victimas).toEqual([{ personaId: 8 }])
    expect(entrada?.contextos).toEqual([1, 2])
  })

  it('rechaza valores que no son objeto', () => {
    expect(normalizarEntradaCaso(null)).toBeNull()
    expect(normalizarEntradaCaso([])).toBeNull()
  })
})

describe('normalizarActos', () => {
  it('acepta undefined para conservar los actos existentes', () => {
    expect(normalizarActos(undefined)).toEqual({ ok: true, actos: undefined })
  })

  it('valida ids de categoría, presunto y persona', () => {
    const invalido = normalizarActos([{ categoriaId: 1, presponsableId: '', personaId: 0 }])
    expect(invalido.ok).toBe(false)
    const valido = normalizarActos([
      { categoriaId: 4, presponsableId: 3, personaId: 8 },
    ])
    expect(valido).toEqual({
      ok: true,
      actos: [{ categoriaId: 4, presponsableId: 3, personaId: 8 }],
    })
  })
})

describe('evaluarAccesoPrealerta', () => {
  it('permite al comprador con prealerta reservada vigente', () => {
    expect(evaluarAccesoPrealerta(prealerta(), '0xBUYER')).toMatchObject({
      ok: true,
      modo: 'comprador',
      yaCreado: false,
    })
  })

  it('rechaza prealerta vencida, ajena o en estado distinto de reserved', () => {
    expect(
      evaluarAccesoPrealerta(
        prealerta({ conversion_deadline: '2020-01-01T00:00:00Z' }),
        '0xbuyer',
      ),
    ).toMatchObject({ ok: false, status: 410, code: 'plazo_vencido' })
    expect(evaluarAccesoPrealerta(prealerta(), '0xotro')).toMatchObject({
      ok: false,
      status: 403,
    })
    expect(
      evaluarAccesoPrealerta(prealerta({ status: 'pending' }), '0xbuyer'),
    ).toMatchObject({ ok: false, status: 409, code: 'estado_invalido' })
  })

  it('permite al documentador con alerta adquirida y distingue ya creado', () => {
    const anterior = process.env.DOCUMENTER_WALLETS
    process.env.DOCUMENTER_WALLETS = '0xdoc'
    try {
      const p = prealerta({
        status: 'converted',
        origin: 'documenter',
        publisher_wallet: '0xdoc',
        buyer_wallet: null,
      })
      expect(evaluarAccesoPrealerta(p, '0xdoc')).toMatchObject({
        ok: true,
        modo: 'documenter',
        yaCreado: false,
      })
      expect(evaluarAccesoPrealerta({ ...p, caso_id: 12 }, '0xdoc')).toMatchObject({
        ok: true,
        yaCreado: true,
      })
    } finally {
      if (anterior === undefined) delete process.env.DOCUMENTER_WALLETS
      else process.env.DOCUMENTER_WALLETS = anterior
    }
  })
})

describe('comoPrealertaEditor y dbEnTransaccion', () => {
  it('normaliza la fila de prealerta y parsea json_data', () => {
    const p = comoPrealertaEditor({
      id: '42',
      status: 'reserved',
      buyer_wallet: '0xABC',
      publisher_wallet: '0xDEF',
      caso_id: null,
      json_data: '{"titulo":"X"}',
    })
    expect(p.id).toBe(42)
    expect(p.buyer_wallet).toBe('0xabc')
    expect(p.json_data.titulo).toBe('X')
  })

  it('reutiliza la transacción externa cuando el motor pide transaction()', async () => {
    const ejecutadas: string[] = []
    const trx = {
      selectFrom: (tabla: string) => ({
        select: () => ({
          execute: async () => {
            ejecutadas.push(tabla)
            return [{ ok: 1 }]
          },
        }),
      }),
    }
    const proxy = dbEnTransaccion(trx as any)
    const resultado = await proxy.transaction().execute(async (t: any) => {
      return t.selectFrom('sivel2_gen_caso').select('id').execute()
    })
    expect(resultado).toEqual([{ ok: 1 }])
    expect(ejecutadas).toEqual(['sivel2_gen_caso'])
  })
})
