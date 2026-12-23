'use client'

import { useEffect, useState } from 'react'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@pasosdejesus/m/shadcn-components/ui/card'

import type { EmbudoPrealertas as Embudo } from '@/lib/prealertasFunnel'

const TEXTOS = {
  en: {
    title: 'Pre-alert funnel',
    total: 'Total pre-alerts',
    labels: {
      draft: 'Drafts (priority window)',
      pending: 'In market',
      reserved: 'Reserved',
      converted: 'Submitted / in review',
      paid: 'Verified / paid',
      published: 'Published',
      rejected: 'Rejected',
      pending_reward: 'Pending reward',
      sin_estado: 'No status',
    } as Record<string, string>,
  },
  es: {
    title: 'Embudo de prealertas',
    total: 'Total de prealertas',
    labels: {
      draft: 'Borradores (ventana de prioridad)',
      pending: 'En el mercado',
      reserved: 'Reservadas',
      converted: 'Convertidas / en revisión',
      paid: 'Verificadas / pagadas',
      published: 'Publicadas',
      rejected: 'Rechazadas',
      pending_reward: 'Pendiente de recompensa',
      sin_estado: 'Sin estado',
    } as Record<string, string>,
  },
} as const

export default function EmbudoPrealertas({ locale = 'es' }: { locale?: string }) {
  const textos = locale === 'en' ? TEXTOS.en : TEXTOS.es
  const [embudo, setEmbudo] = useState<Embudo | null>(null)

  useEffect(() => {
    let cancelado = false
    fetch('/api/pre-alerts/funnel', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null
        return (await res.json()) as Embudo
      })
      .then((datos) => {
        if (!cancelado) setEmbudo(datos)
      })
      .catch(() => {
        if (!cancelado) setEmbudo(null)
      })
    return () => {
      cancelado = true
    }
  }, [])

  if (!embudo) return null

  return (
    <section data-testid="prealert-funnel">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">{textos.title}</CardTitle>
            <span className="text-sm text-gray-600">
              {textos.total}: <strong>{embudo.total}</strong>
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {embudo.stages.map((etapa) => (
            <div key={etapa.status} data-testid={`prealert-funnel-${etapa.status}`}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span>{textos.labels[etapa.status] || etapa.status}</span>
                <span className="font-medium">
                  {etapa.count} ({etapa.percent}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded bg-gray-100">
                <div
                  className="h-full rounded bg-blue-600"
                  style={{ width: `${Math.min(100, Math.max(etapa.percent, etapa.count > 0 ? 2 : 0))}%` }}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </section>
  )
}
