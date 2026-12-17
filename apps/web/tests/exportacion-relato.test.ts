import { describe, expect, it } from 'vitest'

import { aJson, aXrlat, relatoDeCaso, type CasoEstructurado } from '@/lib/exportacion'

const CASO: CasoEstructurado = {
  id: 7,
  titulo: 'Caso <con> & símbolos',
  hechos: 'Hechos',
  fecha: '2026-01-01',
  hora: '10:00',
  ubicacion: {
    departamento: 'Cauca',
    municipio: 'Popayán',
    latitud: 2.44,
    longitud: -76.6,
  },
  victimas: { total: 2, colectivas: [{ grupo: 'Consejo comunitario', personas_aprox: 30 }] },
  presuntos_responsables: ['Ejército'],
  actos: [{ categoria: 'AMENAZA INDIVIDUAL', presunto_responsable: 'Ejército' }],
  contextos: ['CONFLICTO ARMADO'],
  fuentes: [{ nombre_fuente: 'El Tiempo', fecha_fuente: '2026-01-02' }],
}

describe('exportación de relato (DTD relatos-099 / doc/relato.schema.json)', () => {
  it('arma el relato con los campos requeridos por el esquema', () => {
    const relato = relatoDeCaso(CASO)
    expect(relato).toMatchObject({
      organizacion_responsable: 'Banco de Datos del CINEP',
      derechos: 'Creative Commons Atribución 2.5 Colombia',
      id_relato: '7',
      forma_compartir: 'publico',
      hechos: 'Hechos',
      departamento: 'Cauca',
      municipio: 'Popayán',
      actos: [{ agresion_particular: 'AMENAZA INDIVIDUAL', presunto_responsable: 'Ejército' }],
      victimas: [{ grupo: 'Consejo comunitario', personas_aprox: 30 }],
      contextos: ['CONFLICTO ARMADO'],
    })
  })

  it('serializa JSON como { relatos: [relato] }', () => {
    const cuerpo = JSON.parse(aJson(CASO))
    expect(cuerpo.relatos).toHaveLength(1)
    expect(cuerpo.relatos[0].id_relato).toBe('7')
    expect(cuerpo.relatos[0].organizacion_responsable).toBe('Banco de Datos del CINEP')
  })

  it('serializa XRLAT con las secciones del DTD y escapa XML', () => {
    const xml = aXrlat(CASO)
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain('<relatos>')
    expect(xml).toContain('<relato>')
    expect(xml).toContain('<id_relato>7</id_relato>')
    expect(xml).toContain('<forma_compartir>publico</forma_compartir>')
    expect(xml).toContain('<actos>')
    expect(xml).toContain('<agresion_particular>AMENAZA INDIVIDUAL</agresion_particular>')
    expect(xml).toContain('<victimas>')
    expect(xml).toContain('<grupo>Consejo comunitario</grupo>')
    expect(xml).toContain('<fuentes>')
    expect(xml).toContain('<contextos>')
    expect(xml).toContain('&lt;con&gt; &amp; símbolos')
  })
})
