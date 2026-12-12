// Cobros de créditos por operación (VISION.md §5, R-#72).
//
// Cada operación se cobra contra el saldo de la billetera con una **referencia
// idempotente** y la regla aplicada, así un reintento del mismo cobro no debita dos veces.
// Antes de cobrar se acredita la cuota gratuita del mes, para que una billetera nueva pueda
// usar su primera operación sin pasar por la compra de créditos.
import { type Kysely } from 'kysely'

import { cuotaMensual, gastar, type MotivoCredito } from '@/lib/creditos'
import { GAS_VERSION } from '@/lib/precios'

export interface ResultadoCobro {
  ok: boolean
  saldo: number
  regla: string
}

export async function cobrarOperacion(
  db: Kysely<any>,
  opciones: {
    wallet: string
    creditos: number
    motivo: MotivoCredito
    referencia: string
    regla: string
  },
): Promise<ResultadoCobro> {
  await cuotaMensual(db, opciones.wallet)
  if (opciones.creditos <= 0) {
    return { ok: true, saldo: 0, regla: opciones.regla }
  }
  const consumo = await gastar(db, {
    wallet: opciones.wallet,
    creditos: opciones.creditos,
    motivo: opciones.motivo,
    referencia: opciones.referencia,
    regla: opciones.regla,
    gasVersion: GAS_VERSION,
  })
  return { ok: consumo.ok, saldo: consumo.saldo, regla: opciones.regla }
}

export function respuestaSinCreditos(codigo: 'creditos_insuficientes', creditos: number, saldo: number) {
  return {
    error: 'No te quedan créditos para esta operación',
    code: codigo,
    creditos,
    saldo,
    comprar_creditos: '/api/credits/purchase',
  }
}
