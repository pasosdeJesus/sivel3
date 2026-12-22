'use client'

// Saldo de créditos de la billetera conectada (VISION.md §5, R-#17).
//
// Lo alimenta `GET /api/credits/balance?wallet=` (que recarga hasta 100 créditos si ya
// pasó un mes desde la última recarga al reconectar la billetera). Se refresca al
// cambiar de billetera y al volver a la pestaña, porque las operaciones (comprar una
// prealerta, consultar un caso, cambiar el filtro) lo consumen o lo acreditan en otra
// pantalla.
import { useCallback, useEffect, useState } from 'react'

import { alCambiarCreditos, avisarNotificaciones } from '@/lib/creditosEventos'

export interface UsoCreditos {
  creditos: number | null
  cargando: boolean
  refrescar: () => Promise<void>
}

export function useCreditos(wallet: string | null | undefined): UsoCreditos {
  const [creditos, setCreditos] = useState<number | null>(null)
  const [cargando, setCargando] = useState(false)

  const direccion = wallet ? wallet.toLowerCase() : null

  const refrescar = useCallback(async () => {
    if (!direccion) {
      setCreditos(null)
      return
    }
    setCargando(true)
    try {
      const respuesta = await fetch(`/api/credits/balance?wallet=${direccion}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!respuesta.ok) {
        setCreditos(null)
        return
      }
      const datos = (await respuesta.json()) as { credits?: unknown }
      setCreditos(typeof datos?.credits === 'number' ? datos.credits : null)
      // La consulta de saldo puede acreditar la cuota o el bono; que la campana
      // vuelva a leer las notificaciones ya creadas.
      avisarNotificaciones()
    } catch {
      setCreditos(null)
    } finally {
      setCargando(false)
    }
  }, [direccion])

  useEffect(() => {
    void refrescar()
  }, [refrescar])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const alVolver = () => {
      void refrescar()
    }
    window.addEventListener('focus', alVolver)
    // Quien cobra (detalle, filtro, prealerta) avisa con este evento: el número baja al instante.
    const dejarDeEscuchar = alCambiarCreditos(alVolver)
    return () => {
      window.removeEventListener('focus', alVolver)
      dejarDeEscuchar()
    }
  }, [refrescar])

  return { creditos, cargando, refrescar }
}
