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
  precioCredito100,
  reglaCompra,
  creditosPorUsdt,
  precioDesdePromedioGni,
} from '@/lib/precios'

describe('tabla de precios de créditos (VISION.md §5, R-#72)', () => {
  it('la tabla de gas es la de la visión', () => {
    expect(GAS_VERSION).toBe(2)
    expect(GAS.mapa).toBe(0)
    expect(GAS.filtro).toBe(2)
    expect(GAS.ficha).toBe(4)
    expect(GAS.caso).toBe(10)
    expect(GAS.exportacion).toBe(50)
    expect(GAS.dia_consulta).toBe(300)
    expect(GAS.api_por_mil_llamadas).toBe(500)
    expect(GAS.propuesta_analisis).toBe(20)
    expect(GAS.prealerta_autor).toBe(20)
    expect(GAS.prealerta_mercado).toBe(60)
    expect(CUOTA_MENSUAL).toBe(100)
    expect(BANDAS_CORTES_VERSION).toBe(1)
  })

  it('una prealerta cuesta 60 en el mercado y 20 para el autor prioritario', () => {
    expect(precioPrealerta()).toEqual({
      creditos: 60,
      regla: 'prealerta:mercado:60',
      gasVersion: 2,
    })
    expect(precioPrealerta({ ambito: 'autor' })).toEqual({
      creditos: 20,
      regla: 'prealerta:autor:20',
      gasVersion: 2,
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
    expect(usdtPorCreditos(100, 3)).toBe(0.35)
    expect(usdtPorCreditos(100, 5)).toBe(2.75)
    expect(usdtPorCreditos(100, null)).toBe(3.05)
    expect(usdtPorCreditos(400, 5)).toBe(11)
  })

  it('convierte USDT a créditos según la banda y aplica 3,05 sin verificar', () => {
    expect(creditosPorUsdt(2, 3, 1)).toBe(571)
    expect(creditosPorUsdt(1, 1, 1)).toBe(1000)
    expect(creditosPorUsdt(2, null, null)).toBe(65)
    expect(creditosPorUsdt(0, 1, 1)).toBe(0)
    expect(creditosPorUsdt(-1, 1, 1)).toBe(0)
  })

  it('la recompensa es score × 100 y sólo entre 2 y 5', () => {
    expect(recompensaCreditos(2)).toBe(200)
    expect(recompensaCreditos(5)).toBe(500)
    expect(recompensaCreditos(0)).toBe(0)
    expect(recompensaCreditos(1)).toBe(0)
    expect(recompensaCreditos(6)).toBe(0)
  })
})

describe('precio del crédito por banda publicada por learn.tg (R-#72, learn.tg R-#312/R-#313)', () => {
  it('usa el precio de la banda cuando los cortes son la versión conocida', () => {
    expect(precioCredito100(1, 1)).toBe(0.1)
    expect(precioCredito100(4, 1)).toBe(1)
    expect(precioCredito100(5, 1)).toBe(2.75)
    expect(reglaCompra(4, 1)).toBe('compra:banda:4@1')
  })

  it('cae a la tarifa sin verificar sin banda o con cortes de otra versión', () => {
    expect(precioCredito100(null, 1)).toBe(3.05)
    expect(precioCredito100(4, null)).toBe(3.05)
    expect(precioCredito100(5, 2)).toBe(3.05)
    expect(reglaCompra(null, 1)).toBe('compra:sin_verificar')
    expect(reglaCompra(5, 2)).toBe('compra:sin_verificar:cortes:2')
  })

  it('acredita créditos hacia abajo para no regalar saldo', () => {
    // 2 USDT: 200 créditos en la banda 4 (1,00 por 100) y 65 sin verificar (3,05).
    expect(creditosPorUsdt(2, 4, 1)).toBe(200)
    expect(creditosPorUsdt(2, null, null)).toBe(65)
    expect(creditosPorUsdt(0.005, 4, 1)).toBe(0)
    expect(creditosPorUsdt(0.01, 4, 1)).toBe(1)
    expect(creditosPorUsdt(1, 1, 1)).toBe(1000)
  })
})

describe('precio del crédito a partir del promedio de GNI de la banda', () => {
  it('aplica gni ÷ 22.250, redondea a 0,05 y respeta el piso de 0,10', () => {
    // Promedios publicados por learn.tg R-#312 con el archivo de 2026-11.
    expect(precioDesdePromedioGni(1662.5)).toBe(0.1)
    expect(precioDesdePromedioGni(3617.39)).toBe(0.15)
    expect(precioDesdePromedioGni(9513.48)).toBe(0.35)
    expect(precioDesdePromedioGni(25541.21)).toBe(1)
    expect(precioDesdePromedioGni(70514.33)).toBe(2.75)
    expect(precioDesdePromedioGni(0)).toBe(3.05)
  })

  it('con promedio publicado manda el promedio, no la tabla de respaldo', () => {
    expect(precioCredito100(4, 1, 25541.21)).toBe(1)
    expect(creditosPorUsdt(2, 4, 1, 25541.21)).toBe(200)
    expect(creditosPorUsdt(2, 2, 1, 3617.39)).toBe(1333)
  })
})
