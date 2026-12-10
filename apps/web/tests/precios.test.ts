import { describe, expect, it } from 'vitest'

import {
  BANDAS_CORTES_VERSION,
  CUOTA_MENSUAL,
  GAS,
  GAS_VERSION,
  bandaValida,
  precioPrealerta,
  recompensaCreditos,
  usdtPorCreditos,
} from '@/lib/precios'

describe('tabla de precios de créditos (VISION.md §5, R-#72)', () => {
  it('la tabla de gas es la de la visión', () => {
    expect(GAS_VERSION).toBe(1)
    expect(GAS.mapa).toBe(0)
    expect(GAS.ficha).toBe(4)
    expect(GAS.caso).toBe(10)
    expect(GAS.exportacion).toBe(50)
    expect(GAS.dia_consulta).toBe(300)
    expect(GAS.api_por_mil_llamadas).toBe(500)
    expect(GAS.prealerta).toBe(100)
    expect(CUOTA_MENSUAL).toBe(100)
    expect(BANDAS_CORTES_VERSION).toBe(1)
  })

  it('una prealerta cuesta 100 créditos y las víctimas están exentas', () => {
    expect(precioPrealerta()).toEqual({
      creditos: 100,
      regla: 'prealerta:base',
      gasVersion: 1,
    })
    expect(precioPrealerta({ rol: 'victima' })).toMatchObject({
      creditos: 0,
      regla: 'prealerta:victima_exenta',
    })
  })

  it('sólo acepta bandas 1 a 5', () => {
    expect(bandaValida(3)).toBe(3)
    expect(bandaValida('5')).toBe(5)
    expect(bandaValida(0)).toBeNull()
    expect(bandaValida('sin banda')).toBeNull()
  })

  it('convierte la banda en USDT por 100 créditos, sin verificar la tarifa mayor', () => {
    expect(usdtPorCreditos(100, 1)).toBe(0.1)
    expect(usdtPorCreditos(100, 3)).toBe(0.4)
    expect(usdtPorCreditos(100, 5)).toBe(2.95)
    expect(usdtPorCreditos(100, null)).toBe(3.25)
    expect(usdtPorCreditos(400, 5)).toBe(11.8)
  })

  it('la recompensa es score × 100 y sólo entre 2 y 5', () => {
    expect(recompensaCreditos(2)).toBe(200)
    expect(recompensaCreditos(5)).toBe(500)
    expect(recompensaCreditos(0)).toBe(0)
    expect(recompensaCreditos(1)).toBe(0)
    expect(recompensaCreditos(6)).toBe(0)
  })
})
