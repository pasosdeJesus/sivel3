'use client'

import { useState, useCallback } from 'react'
import type { Eip1193Like } from '@/lib/walletPassClient'

export interface PreAlertSummary {
  id: number
  // Antes de pagar sólo llegan la fecha y la ubicación (VISION.md §5, R-#72).
  titulo?: string
  fecha?: string
  departamento?: string
  municipio?: string
  status: string
  source_urls?: string[]
  source_summary?: string | null
  price_credits?: number | null
}

export interface PreAlertDetail extends PreAlertSummary {
  json_data?: Record<string, unknown>
  can_purchase?: boolean
  bought_at?: string
  conversion_deadline?: string
  citizen_notes?: string | null
  score?: number | null
  feedback?: string | null
  price_rule?: string | null
}

export function usePreAlerts() {
  const [preAlerts, setPreAlerts] = useState<PreAlertSummary[]>([])
  const [loading, setLoading] = useState(false)

  const fetchPreAlerts = useCallback(async (filters?: { departamento?: string; municipio?: string; buyer?: string }) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filters?.departamento) params.set('departamento', filters.departamento)
      if (filters?.municipio) params.set('municipio', filters.municipio)
      if (filters?.buyer) params.set('buyer', filters.buyer)
      params.set('limit', '100')

      const qs = params.toString()
      const res = await fetch(`/api/pre-alerts${qs ? '?' + qs : ''}`)
      if (!res.ok) return
      const data = await res.json()
      setPreAlerts(data.pre_alerts || [])
    } catch {
      // Silently handle — pre-alerts are optional display
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchDetail = useCallback(async (id: number, wallet?: string | null): Promise<PreAlertDetail | null> => {
    try {
      const base = `/api/pre-alerts/${id}`
      const url = wallet ? `${base}?wallet=${wallet}` : base
      const res = await fetch(url)
      if (!res.ok) return null
      return await res.json()
    } catch {
      return null
    }
  }, [])

  const buyPreAlert = useCallback(async (id: number, buyerWallet: string, txHash?: string) => {
    const res = await fetch(`/api/pre-alerts/${id}/buy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buyer_wallet: buyerWallet, tx_hash: txHash }),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.error || 'Purchase failed')
    }
    return await res.json()
  }, [])

  // La conversión la firma el comprador (`convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce}`):
  // sin firma, quien conociera su billetera podría mover su prealerta.
  const convertPreAlert = useCallback(
    async (
      preAlertId: number,
      buyerWallet: string,
      provider: Eip1193Like,
      citizenNotes?: string,
    ) => {
      const cuerpo = JSON.stringify({
        pre_alert_id: preAlertId,
        buyer_wallet: buyerWallet,
        citizen_notes: citizenNotes,
      })
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cuerpo))),
      )
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
      const timestamp = Math.floor(Date.now() / 1000)
      const nonce = crypto.randomUUID().replace(/-/g, '')
      const mensaje = `convertir:${preAlertId}:${hash}:${timestamp}:${nonce}`
      const signature = (await provider.request({
        method: 'personal_sign',
        params: [mensaje, buyerWallet],
      })) as string

      const res = await fetch('/api/pre-alerts/convert', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-buyer-address': buyerWallet,
          'x-buyer-signature': signature,
          'x-buyer-timestamp': String(timestamp),
          'x-buyer-nonce': nonce,
        },
        body: cuerpo,
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Conversion failed')
      }
      return await res.json()
    },
    [],
  )

  return { preAlerts, loading, fetchPreAlerts, fetchDetail, buyPreAlert, convertPreAlert }
}
