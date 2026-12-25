'use client'

// Estado de la sesión de sitio en el navegador (https://gitlab.com/pasosdeJesus/m/-/work_items/82).
//
// La sesión pertenece a una billetera: si la billetera efectiva no es la de la cookie, la
// sesión no vale para esa persona (`activa` es falso) aunque el servidor la siga teniendo.
//
// Con `autoEntrar` (por omisión) la sesión empieza **al conectar** la billetera: una firma SIWE
// y listo, sin un botón extra que el usuario tenga que descubrir. Si la firma se rechaza no se
// insiste sola (el componente ofrece el botón de entrada como respaldo); al reconectar, o al
// desbloquear tras recargar, se vuelve a intentar.
import { useCallback, useEffect, useRef, useState } from 'react'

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

export interface OpcionesSesion {
  /** Intenta entrar sola al conectar la billetera (por omisión `true`). */
  autoEntrar?: boolean
}

export function useSesion(opciones: OpcionesSesion = {}): UsoSesion {
  const { autoEntrar = true } = opciones
  const { isConnected, effectiveAddress, provider } = useWallet()
  const [sesion, setSesion] = useState<EstadoSesion | null>(null)
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<MotivoFallo | null>(null)
  /** Billetera con la que ya se intentó entrar sola, para no repetir la firma. */
  const intentada = useRef<string | null>(null)

  const refrescar = useCallback(async () => {
    const estado = await estadoSesion()
    setSesion(estado)
    setCargando(false)
    return estado
  }, [])

  useEffect(() => {
    if (!isConnected) {
      intentada.current = null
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

  const activa =
    !!sesion?.autenticado &&
    !!effectiveAddress &&
    sesion.wallet === effectiveAddress.toLowerCase()

  // Entrada automática al conectar: una sola firma por billetera. No se repite si el usuario la
  // rechazó (lo deja en `error`) ni mientras hay una petición en curso.
  useEffect(() => {
    if (!autoEntrar) return
    if (!isConnected || !effectiveAddress) return
    if (cargando || sesion === null || ocupado || activa) return
    if (error) return
    const wallet = effectiveAddress.toLowerCase()
    if (intentada.current === wallet) return
    intentada.current = wallet
    void entrar()
  }, [autoEntrar, isConnected, effectiveAddress, cargando, sesion, ocupado, activa, error, entrar])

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

  return { sesion, activa, cargando, ocupado, error, entrar, salir }
}
