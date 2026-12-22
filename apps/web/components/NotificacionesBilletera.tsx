'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  NotificationsBell,
  type NotificationItem,
} from '@pasosdejesus/m/notifications/react'

import { alCambiarNotificaciones } from '@/lib/creditosEventos'

const POLL_MS = 60_000

/**
 * Campana de notificaciones de la billetera con sesión activa (R-#90): lee
 * `GET /api/notifications/me` y marca leídas con `POST /api/notifications/me/read`.
 * La sesión y el cobro viven en el cliente; la campana es el componente
 * reutilizable de `@pasosdejesus/m/notifications/react`.
 */
export default function NotificacionesBilletera({ lang = 'es' }: { lang?: string }) {
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(false)

  const cargar = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/notifications/me?limit=50', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) return
      const data = (await res.json()) as {
        notifications?: NotificationItem[]
        unread?: number
      }
      setItems(Array.isArray(data.notifications) ? data.notifications : [])
      setUnread(typeof data.unread === 'number' ? data.unread : 0)
    } catch {
      // Errores transitorios se reintentan en el siguiente sondeo.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
    const id = setInterval(() => void cargar(), POLL_MS)
    const dejarDeEscuchar = alCambiarNotificaciones(() => void cargar())
    return () => {
      clearInterval(id)
      dejarDeEscuchar()
    }
  }, [cargar])

  const marcarTodasLeidas = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/me/read', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!res.ok) return
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })))
      setUnread(0)
    } catch {
      // Se reintenta cuando el usuario vuelva a abrir la campana.
    }
  }, [])

  return (
    <NotificationsBell
      notifications={items}
      unread={unread}
      lang={lang}
      loading={loading}
      onRefresh={cargar}
      onMarkAllRead={marcarTodasLeidas}
    />
  )
}
