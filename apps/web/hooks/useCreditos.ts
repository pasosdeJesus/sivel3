'use client'

// Saldo de créditos de la billetera conectada (VISION.md §5, R-#17).
//
// Lo alimenta `GET /api/credits/balance?wallet=` (que acredita la cuota gratuita del mes si
// aún no se había hecho). Se refresca al cambiar de billetera y al volver a la pestaña,
// porque las operaciones (comprar una prealerta, consultar un caso, cambiar el filtro) lo
// consumen o lo acreditan en otra pantalla.
import { useCallback, useEffect, useState } from 'react'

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
    return () => window.removeEventListener('focus', alVolver)
  }, [refrescar])

  return { creditos, cargando, refrescar }
}
