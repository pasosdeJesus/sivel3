'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@pasosdejesus/m/shadcn-components/ui/card'
import { Badge } from '@pasosdejesus/m/shadcn-components/ui/badge'
import { Separator } from '@pasosdejesus/m/shadcn-components/ui/separator'
import { Skeleton } from '@pasosdejesus/m/shadcn-components/ui/skeleton'
import { MapPin, Calendar, Clock, DollarSign } from 'lucide-react'
import { useWallet } from '@/contexts/WalletContext'

const tS = {
  en: {
    title: 'My Pre-Alerts',
    noWallet: 'Connect your wallet to see your purchases.',
    noAlerts: 'You have not purchased any pre-alerts yet.',
    pendingReward: 'Pending reward',
    paid: 'Paid',
    converted: 'Converted',
    reserved: 'Reserved',
    draft: 'Awaiting acquisition',
    payOnMap: 'Acquire with credits on the map',
    expires: 'Expires',
    buyOnMap: 'Browse pre-alerts on the map',
    viewOnMap: 'View on map to convert',
    rejected: 'Rejected',
  },
  es: {
    title: 'Mis Pre-Alertas',
    noWallet: 'Conecta tu billetera para ver tus compras.',
    noAlerts: 'Aún no has comprado pre-alertas.',
    pendingReward: 'Pendiente de recompensa',
    paid: 'Pagado',
    converted: 'Convertida',
    reserved: 'Reservada',
    draft: 'Pendiente de adquisición',
    payOnMap: 'Adquirir con créditos en el mapa',
    expires: 'Expira',
    buyOnMap: 'Explora pre-alertas en el mapa',
    viewOnMap: 'Ver en mapa para convertir',
    rejected: 'Rechazada',
  },
}

export default function DashboardPage() {
  const params = useParams()
  const locale = Array.isArray(params.locale) ? params.locale[0] : params.locale || 'en'
  const t = (k: keyof typeof tS.en) => (tS[locale as keyof typeof tS]?.[k] || tS.en[k]) as string
  const { isConnected, effectiveAddress } = useWallet()
  const [purchases, setPurchases] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!effectiveAddress) { setLoading(false); return }
    fetch(`/api/pre-alerts?wallet=${effectiveAddress}&limit=100`)
      .then(r => r.json())
      .then(d => setPurchases(d.pre_alerts || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [effectiveAddress])

  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="w-96">
          <CardContent className="pt-6 text-center">
            <p className="text-gray-500">{t('noWallet')}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <Link href={`/${locale}/cases/osmmap`} className="text-blue-600 text-sm hover:underline">
            {t('buyOnMap')} →
          </Link>
        </div>

        {purchases.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-center text-gray-500">
              {t('noAlerts')}
            </CardContent>
          </Card>
        ) : (
          purchases.map((p: any) => (
            <Card key={p.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{p.titulo || `#${p.id}`}</CardTitle>
                  <Badge variant={
                    p.status === 'paid' ? 'default' :
                    p.status === 'pending_reward' ? 'secondary' :
                    p.status === 'converted' ? 'outline' :
                    p.status === 'rejected' ? 'destructive' : 'secondary'
                  }>
                    {p.status === 'pending_reward' ? t('pendingReward') :
                     p.status === 'paid' ? t('paid') :
                     p.status === 'converted' ? t('converted') :
                     p.status === 'rejected' ? t('rejected') :
                     p.status === 'draft' ? t('draft') : t('reserved')}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {p.fecha && (
                  <div className="flex items-center gap-2 text-gray-600">
                    <Calendar className="h-4 w-4" />
                    <span>{p.fecha}</span>
                  </div>
                )}
                {p.departamento && (
                  <div className="flex items-center gap-2 text-gray-600">
                    <MapPin className="h-4 w-4" />
                    <span>{p.departamento}, {p.municipio}</span>
                  </div>
                )}
                {p.conversion_deadline && p.status === 'reserved' && (
                  <div className="flex items-center gap-2 text-yellow-600">
                    <Clock className="h-4 w-4" />
                    <span>{t('expires')}: {new Date(p.conversion_deadline).toLocaleDateString()}</span>
                  </div>
                )}
                {p.score != null && (
                  <div className="flex items-center gap-2 text-green-600 font-medium">
                    <DollarSign className="h-4 w-4" />
                    <span>{p.score}/5 — {p.status === 'paid' ? `$${p.score} USDT` : t('pendingReward')}</span>
                  </div>
                )}
                {p.feedback && (
                  <div className="text-xs text-gray-500 italic">"{p.feedback}"</div>
                )}
                {(p.status === 'reserved' || p.status === 'draft') && (
                  <Link
                    href={`/${locale}/cases/osmmap`}
                    className="inline-block mt-2 text-sm text-blue-600 underline hover:text-blue-800"
                  >
                    {p.status === 'draft' ? t('payOnMap') : t('viewOnMap')} →
                  </Link>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
