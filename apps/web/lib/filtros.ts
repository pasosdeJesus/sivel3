// Cambio de filtro del mapa: cuota anónima diaria y cobro con billetera (VISION.md §5,
// R-#17, R-#72).
//
// - Sin billetera: 5 cambios de filtro por día y por IP (`LIMITES_FILTRO`). Pasado el
//   límite se pide billetera; el mapa, el zoom y el desplazamiento siguen libres.
// - Con billetera: cada cambio cuesta `GAS.filtro` créditos (2), cobrados con la cuota
//   gratuita del mes primero (`cobrarOperacion`).
//
// La operación se pide **una vez por cambio aplicado** (`POST /api/cases/filtro`), no por
// petición de datos: numerar y acotar no cuesta, cambiar de filtro sí.
import { type Kysely } from 'kysely'

import { cobrarOperacion } from '@/lib/cobros'
import { GAS, GAS_VERSION } from '@/lib/precios'
import { consumirVista, LIMITES_FILTRO, periodoDe } from '@/lib/quota'

export type ResultadoFiltro =
  | { permitido: true; wallet: string | null; restantes?: number; saldo?: number }
  | {
      permitido: false
      code: 'cuota_filtro' | 'creditos_insuficientes'
      requiereBilletera?: boolean
      saldo?: number
      creditos?: number
    }

export async function consumirCambioDeFiltro(
  db: Kysely<any>,
  opciones: { wallet?: string | null; ip: string; ahora?: Date; referenciaExtra?: string },
): Promise<ResultadoFiltro> {
  const wallet = opciones.wallet?.toLowerCase() || null

  if (wallet) {
    const cobro = await cobrarOperacion(db, {
      wallet,
      creditos: GAS.filtro,
      motivo: 'filtro',
      referencia: `filtro:${wallet}:${opciones.ahora?.getTime() ?? Date.now()}:${opciones.referenciaExtra ?? ''}`,
      regla: `filtro:v${GAS_VERSION}`,
    })
    if (!cobro.ok) {
      return {
        permitido: false,
        code: 'creditos_insuficientes',
        saldo: cobro.saldo,
        creditos: GAS.filtro,
      }
    }
    return { permitido: true, wallet, saldo: cobro.saldo }
  }

  const cuota = await consumirVista(
    db,
    `filtro:ip:${opciones.ip}`,
    periodoDe('anonimo', opciones.ahora),
    LIMITES_FILTRO.anonimo,
  )
  if (!cuota.permitido) {
    return { permitido: false, code: 'cuota_filtro', requiereBilletera: true }
  }
  return { permitido: true, wallet: null, restantes: cuota.restantes }
}
