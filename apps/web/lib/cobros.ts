// Cobros de créditos por operación (VISION.md §5, R-#72).
//
// Único punto de cobro para las rutas: recarga la cuota si toca y debita con el
// libro mayor (`gastar`) usando la regla, la versión de la tabla y una referencia
// idempotente por billetera. Indica si el débito fue duplicado para que las rutas
// con efectos laterales (clave de API, pase de día) no los repitan.
import { type Kysely } from 'kysely'

import { cuotaMensual, gastar, type MotivoCredito } from '@/lib/creditos'
import { GAS_VERSION } from '@/lib/precios'

export interface ResultadoCobro {
  ok: boolean
  saldo: number
  regla: string
  duplicada: boolean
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
    return { ok: true, saldo: 0, regla: opciones.regla, duplicada: false }
  }
  const consumo = await gastar(db, {
    wallet: opciones.wallet,
    creditos: opciones.creditos,
    motivo: opciones.motivo,
    referencia: opciones.referencia,
    regla: opciones.regla,
    gasVersion: GAS_VERSION,
  })
  return {
    ok: consumo.ok,
    saldo: consumo.saldo,
    regla: opciones.regla,
    duplicada: consumo.motivo === 'duplicada',
  }
}

export function respuestaSinCreditos(codigo: 'creditos_insuficientes', creditos: number, saldo: number) {
  return {
    error: 'No te quedan créditos para esta operación',
    code: codigo,
    creditos,
    saldo,
  }
}
