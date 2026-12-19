import { describe, expect, it } from 'vitest'

import {
  creditosConPrecio,
  multiplicadorTier,
  precioConTier,
  tierValido,
} from '@/lib/tiers'
import { reglaCompra } from '@/lib/precios'

describe('niveles profesionales y multiplicadores de precio (R-#88)', () => {
  it('sólo acepta los niveles definidos', () => {
    expect(tierValido('standard')).toBe('standard')
    expect(tierValido('basic_researcher')).toBe('basic_researcher')
    expect(tierValido('professional')).toBe('professional')
    expect(tierValido('institutional')).toBe('institutional')
    expect(tierValido('hacker')).toBeNull()
    expect(tierValido(undefined)).toBeNull()
  })

  it('aplica el multiplicador al precio por 100 y redondea a 0,05', () => {
    expect(multiplicadorTier('standard')).toBe(1)
    expect(multiplicadorTier('professional')).toBe(1.25)
    expect(multiplicadorTier('institutional')).toBe(1.5)
    expect(precioConTier(1, 'standard')).toBe(1)
    expect(precioConTier(1, 'professional')).toBe(1.25)
    expect(precioConTier(0.35, 'institutional')).toBe(0.55)
    expect(precioConTier(0.1, 'professional')).toBe(0.15)
    expect(creditosConPrecio(2, 1.25)).toBe(160)
    expect(creditosConPrecio(2, 1.5)).toBe(133)
  })

  it('guarda el nivel en la regla del libro mayor sólo cuando no es standard', () => {
    expect(reglaCompra(4, 1)).toBe('compra:banda:4@1')
    expect(reglaCompra(4, 1, 'standard')).toBe('compra:banda:4@1')
    expect(reglaCompra(4, 1, 'professional')).toBe('compra:banda:4@1:rol:professional')
  })
})
