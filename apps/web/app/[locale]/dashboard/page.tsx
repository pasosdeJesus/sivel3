'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@pasosdejesus/m/shadcn-components/ui/card'
import { Badge } from '@pasosdejesus/m/shadcn-components/ui/badge'
import { Button } from '@pasosdejesus/m/shadcn-components/ui/button'
import { Separator } from '@pasosdejesus/m/shadcn-components/ui/separator'
import { Skeleton } from '@pasosdejesus/m/shadcn-components/ui/skeleton'
import { useToast } from '@pasosdejesus/m/shadcn-components/ui/use-toast'
import { MapPin, Calendar, Clock, DollarSign } from 'lucide-react'
import { useWallet } from '@/contexts/WalletContext'
import { usePreAlerts } from '@/hooks/usePreAlerts'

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
    convert: 'Convert to Alert',
    converting: 'Converting…',
    improvements: 'Improvements to pre-alert',
    improvementsPlaceholder: 'Add details, corrections, or new information you found… (optional)',
    convertSuccess: 'Pre-alert converted to alert',
    convertError: 'Could not convert the pre-alert',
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
    convert: 'Convertir a Alerta',
    converting: 'Convirtiendo…',
    improvements: 'Mejoras a la prealerta',
    improvementsPlaceholder: 'Agrega detalles, correcciones o nueva información que hayas encontrado… (opcional)',
    convertSuccess: 'Prealerta convertida en alerta',
    convertError: 'No se pudo convertir la prealerta',
    rejected: 'Rechazada',
  },
}

export default function DashboardPage() {
  const params = useParams()
  const locale = Array.isArray(params.locale) ? params.locale[0] : params.locale || 'en'
  const t = (k: keyof typeof tS.en) => (tS[locale as keyof typeof tS]?.[k] || tS.en[k]) as string
  const { isConnected, effectiveAddress, provider } = useWallet()
  const { convertPreAlert } = usePreAlerts()
  const { toast } = useToast()
  const [purchases, setPurchases] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [convirtiendo, setConvirtiendo] = useState<number | null>(null)
  const [notas, setNotas] = useState<Record<number, string>>({})

  const cargarPrealerts = (wallet: string) =>
    fetch(`/api/pre-alerts?wallet=${wallet}&limit=100`)
      .then(r => r.json())
      .then(d => setPurchases(d.pre_alerts || []))
      .catch(() => {})

  useEffect(() => {
    if (!effectiveAddress) { setLoading(false); return }
    cargarPrealerts(effectiveAddress).finally(() => setLoading(false))
  }, [effectiveAddress])

  async function convertir(p: any) {
    if (!effectiveAddress || !provider) {
      toast({ title: t('convertError'), variant: 'destructive' })
      return
    }
    setConvirtiendo(p.id)
    try {
      await convertPreAlert(p.id, effectiveAddress, provider, notas[p.id] || undefined)
      toast({ title: t('convertSuccess'), duration: 3000 })
      await cargarPrealerts(effectiveAddress)
    } catch (error: any) {
      toast({
        title: t('convertError'),
        description: error?.message || '',
        variant: 'destructive',
      })
    } finally {
      setConvirtiendo(null)
    }
  }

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
                {p.status === 'draft' && (
                  <Link
                    href={`/${locale}/cases/osmmap`}
                    className="inline-block mt-2 text-sm text-blue-600 underline hover:text-blue-800"
                  >
                    {t('payOnMap')} →
                  </Link>
                )}
                {p.status === 'reserved' && (
                  <div className="space-y-2 pt-2">
                    <label className="block text-xs font-medium text-gray-600">
                      {t('improvements')}
                    </label>
                    <textarea
                      className="w-full rounded border px-2 py-1 text-sm"
                      rows={3}
                      maxLength={5000}
                      placeholder={t('improvementsPlaceholder')}
                      value={notas[p.id] || ''}
                      onChange={(e) => setNotas({ ...notas, [p.id]: e.target.value })}
                      data-testid={`prealerta-notas-${p.id}`}
                    />
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={convirtiendo === p.id}
                      onClick={() => void convertir(p)}
                      data-testid={`prealerta-convertir-${p.id}`}
                    >
                      {convirtiendo === p.id ? t('converting') : t('convert')}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
