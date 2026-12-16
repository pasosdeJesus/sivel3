import { describe, expect, it } from 'vitest'

import { serializarCasoJson, serializarCasoXrlat, type CasoEstructurado } from '@/lib/casoEstructurado'

const base: CasoEstructurado = {
  id: '42',
  titulo: 'Caso <especial> & "comillas"',
  hechos: 'Hechos del caso',
  fecha: '2024-01-15',
  hora: null,
  departamento: 'Cauca',
  municipio: 'Popayán',
  centro_poblado: null,
  lugar: null,
  presuntos_responsables: ['Ejército Nacional'],
  victimas: [
    {
      id: 1,
      nombres: 'Ana',
      apellidos: 'Pérez',
      anonimizado: false,
      sexo: 'F',
    },
    {
      id: 2,
      nombres: null,
      apellidos: null,
      anonimizado: true,
      sexo: 'M',
    },
  ],
  victimas_colectivas: [],
  actos: [],
  contextos: ['CONFLICTO ARMADO'],
  observaciones: [],
}

describe('serialización del caso estructurado', () => {
  it('genera JSON con formato y licencia', () => {
    const contenido = JSON.parse(serializarCasoJson(base))
    expect(contenido).toMatchObject({ formato: 'sivel3-caso-json', version: 1, licencia: 'CC BY' })
    expect(contenido.caso.id).toBe('42')
    expect(contenido.caso.victimas[1].nombres).toBeNull()
  })

  it('genera XRLAT XML escapando caracteres y respetando la anonimización', () => {
    const xml = serializarCasoXrlat(base)
    expect(xml).toContain('<id_relato>42</id_relato>')
    expect(xml).toContain('Caso &lt;especial&gt; &amp; &quot;comillas&quot;')
    expect(xml).toContain('<nombre>Ana</nombre>')
    expect(xml).not.toContain('<nombre>null</nombre>')
    expect(xml).toContain('<contexto>CONFLICTO ARMADO</contexto>')
  })
})
