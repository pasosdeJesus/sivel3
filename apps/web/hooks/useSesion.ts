'use client'

// Estado de la sesión de sitio en el navegador (https://gitlab.com/pasosdeJesus/m/-/work_items/82).
//
// La sesión pertenece a una billetera: si la billetera efectiva no es la de la cookie, la
// sesión no vale para esa persona (`activa` es falso) aunque el servidor la siga teniendo.
// Desconectar la billetera no borra la cookie: se cierra con `salir()`.
import { useCallback, useEffect, useState } from 'react'

import { useWallet } from '@/contexts/WalletContext'
import {
  estadoSesion,
  entrarConBilletera,
  salirDeSesion,
  type EstadoSesion,
  type MotivoFallo,
} from '@/lib/sesionClient'

export interface UsoSesion {
  /** Lo que dijo el servidor; `null` mientras no se sabe. */
  sesion: EstadoSesion | null
  /** Hay sesión y es de la billetera conectada. */
  activa: boolean
  cargando: boolean
  ocupado: boolean
  error: MotivoFallo | null
  entrar: () => Promise<boolean>
  salir: () => Promise<void>
}

export function useSesion(): UsoSesion {
  const { isConnected, effectiveAddress, provider } = useWallet()
  const [sesion, setSesion] = useState<EstadoSesion | null>(null)
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<MotivoFallo | null>(null)

  const refrescar = useCallback(async () => {
    const estado = await estadoSesion()
    setSesion(estado)
    setCargando(false)
    return estado
  }, [])

  useEffect(() => {
    // Sin billetera no hay sesión que consultar: no se gasta una petición por visita anónima.
    if (!isConnected) {
      setSesion(null)
      setCargando(false)
      return
    }
    let cancelado = false
    setCargando(true)
    void (async () => {
      const estado = await estadoSesion()
      if (!cancelado) {
        setSesion(estado)
        setCargando(false)
      }
    })()
    return () => {
      cancelado = true
    }
  }, [isConnected])

  const entrar = useCallback(async () => {
    if (!isConnected || !effectiveAddress) {
      setError('sin_proveedor')
      return false
    }
    setOcupado(true)
    setError(null)
    try {
      const resultado = await entrarConBilletera({ provider, address: effectiveAddress })
      if (!resultado.ok) {
        setError(resultado.motivo)
        return false
      }
      setSesion(resultado.sesion)
      return true
    } finally {
      setOcupado(false)
    }
  }, [isConnected, effectiveAddress, provider])

  const salir = useCallback(async () => {
    setOcupado(true)
    setError(null)
    try {
      await salirDeSesion()
    } finally {
      await refrescar()
      setOcupado(false)
    }
  }, [refrescar])

  const activa =
    !!sesion?.autenticado &&
    !!effectiveAddress &&
    sesion.wallet === effectiveAddress.toLowerCase()

  return { sesion, activa, cargando, ocupado, error, entrar, salir }
}
