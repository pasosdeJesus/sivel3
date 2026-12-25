'use client'

import { useState } from 'react'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@pasosdejesus/m/shadcn-components/ui/card'
import { Button } from '@pasosdejesus/m/shadcn-components/ui/button'
import { Badge } from '@pasosdejesus/m/shadcn-components/ui/badge'
import { Separator } from '@pasosdejesus/m/shadcn-components/ui/separator'
import { ScrollArea } from '@pasosdejesus/m/shadcn-components/ui/scroll-area'
import { Skeleton } from '@pasosdejesus/m/shadcn-components/ui/skeleton'
import { MapPin, Calendar, Globe, AlertTriangle, DollarSign } from 'lucide-react'
import type { PreAlertDetail } from '@/hooks/usePreAlerts'

const tS = {
  en: {
    title: '🔎 Pre-Alert',
    sources: 'Sources',
    price: 'Price',
    buy: 'Buy with credits',
    buying: 'Processing…',
    noRefund: 'No refunds. The pre-alert is charged in credits and only then you see the case.',
    funded: 'Rewards depend on available funds and documenter approval.',
    expires: 'Expires',
    convert: 'Convert to Alert',
    converting: 'Converting…',
    owned: 'Owned',
    myPreAlerts: 'My Pre-Alerts',
    noAlerts: 'No pending pre-alerts',
    dashboardTitle: 'My Dashboard',
    pendingReward: 'Awaiting reward',
    paid: 'Paid',
    verifyRequired: '🔐 Verify on learn.tg to purchase',
    verifyExplanation: 'Buying pre-alerts requires identity verification to prevent spam. It takes less than 2 minutes.',
    verifyLink: 'Verify on learn.tg →',
    improvements: 'Improvements to pre-alert',
    improvementsPlaceholder: 'Add details, corrections, or new information you found… (optional)',
  },
  es: {
    title: '🔎 Pre-Alerta',
    sources: 'Fuentes',
    price: 'Precio',
    buy: 'Comprar con créditos',
    buying: 'Procesando…',
    noRefund: 'Sin reembolsos. La prealerta se cobra en créditos y sólo entonces ves el caso.',
    funded: 'Las recompensas dependen de fondos disponibles y aprobación del documentador.',
    expires: 'Expira',
    convert: 'Convertir a Alerta',
    converting: 'Convirtiendo…',
    owned: 'Adquirida',
    myPreAlerts: 'Mis Pre-Alertas',
    noAlerts: 'No hay pre-alertas pendientes',
    dashboardTitle: 'Mi Tablero',
    pendingReward: 'Pendiente de recompensa',
    paid: 'Pagado',
    verifyRequired: '🔐 Verifícate en learn.tg para comprar',
    verifyExplanation: 'Comprar pre-alertas requiere verificación de identidad para prevenir spam. Toma menos de 2 minutos.',
    verifyLink: 'Verifícate en learn.tg →',
    improvements: 'Mejoras a la prealerta',
    improvementsPlaceholder: 'Agrega detalles, correcciones o nueva información que hayas encontrado… (opcional)',
  },
}

interface PreAlertModalProps {
  preAlert: PreAlertDetail | null
  loading: boolean
  isConnected: boolean
  isVerified: boolean
  wallet: string | null
  locale?: string
  onBuy: (id: number) => Promise<void>
  onConvert: (id: number, citizenNotes?: string) => Promise<void>
  onClose: () => void
}

export function PreAlertModal({
  preAlert,
  loading,
  isConnected,
  isVerified,
  wallet,
  locale = 'en',
  onBuy,
  onConvert,
  onClose,
}: PreAlertModalProps) {
  const t = (key: keyof typeof tS.en) => (tS[locale as keyof typeof tS]?.[key] || tS.en[key]) as string
  const [actionLoading, setActionLoading] = useState(false)
  const [citizenNotes, setCitizenNotes] = useState('')

  if (!preAlert && !loading) return null

  return (
    <Card
      className="absolute inset-x-4 top-4 sm:inset-x-auto sm:right-4 sm:w-80 max-h-[70vh] sm:max-h-[90vh] z-40 shadow-xl flex flex-col"
      data-testid="prealert-detalle"
      data-prealert-id={preAlert?.id}
    >
      <CardHeader className="pb-3 relative flex-shrink-0">
        <CardTitle className="text-lg flex items-center gap-2">
          {t('title')} #{preAlert?.id}
        </CardTitle>
        <button
          type="button"
          aria-label="Cerrar prealerta"
          data-testid="prealert-cerrar"
          onClick={onClose}
          className="absolute right-4 top-4 text-gray-500 hover:text-gray-700 text-2xl"
        >
          &times;
        </button>
      </CardHeader>

      <ScrollArea className="flex-grow px-4" style={{ overflow: 'auto' }}>
        {loading || !preAlert ? (
          <div className="space-y-4 p-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : (
          <div className="space-y-4 pb-2">
            <div>
              <h3 className="font-semibold text-lg mb-2">{preAlert.titulo}</h3>
              {preAlert.json_data && (preAlert.json_data as any).hechos && (
                <p className="text-sm text-gray-700">{String((preAlert.json_data as any).hechos)}</p>
              )}
            </div>

            <Separator />

            <div className="space-y-2 text-sm">
              {preAlert.fecha && (
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-gray-500" />
                  <span>{preAlert.fecha}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-gray-500" />
                <span>{preAlert.departamento}, {preAlert.municipio}</span>
              </div>
            </div>

            {preAlert.source_urls && preAlert.source_urls.length > 0 && (
              <>
                <Separator />
                <div>
                  <h4 className="font-medium mb-2 flex items-center gap-2">
                    <Globe className="h-4 w-4" />
                    {t('sources')}
                  </h4>
                  <ul className="text-xs space-y-1">
                    {preAlert.source_urls.map((url, i) => (
                      <li key={i}>
                        <a href={url} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline break-all">
                          {url.length > 60 ? url.slice(0, 60) + '…' : url}
                        </a>
                      </li>
                    ))}
                  </ul>
                  {preAlert.source_summary && (
                    <p className="text-xs text-gray-500 mt-1">{preAlert.source_summary}</p>
                  )}
                </div>
              </>
            )}

            {preAlert.can_purchase && (
              <>
                <Separator />
                <div className="bg-yellow-50 border border-yellow-200 rounded p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-yellow-800">{t('noRefund')}</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <DollarSign className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-yellow-800">{t('funded')}</p>
                  </div>
                </div>

                {!isVerified && (
                  <p className="text-xs text-blue-700">
                    {t('verifyExplanation')}{' '}
                    <a
                      href={process.env.NEXT_PUBLIC_NETWORK === 'celo' ? 'https://learn.tg' : 'https://learn.tg:9001'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-blue-900"
                    >
                      {t('verifyLink')}
                    </a>
                  </p>
                )}

                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {t('price')}: {preAlert.price_credits ?? 50} créditos
                  </span>
                  <Button
                    size="sm"
                    data-testid="prealert-comprar"
                    disabled={!isConnected || !isVerified || actionLoading}
                    onClick={async () => {
                      setActionLoading(true)
                      try { await onBuy(preAlert.id) } finally { setActionLoading(false) }
                    }}
                  >
                    {actionLoading ? t('buying') : t('buy')}
                  </Button>
                </div>
              </>
            )}

            {preAlert.status === 'reserved' && preAlert.conversion_deadline && (
              <>
                <Separator />
                <Badge variant="secondary" className="w-full justify-center">
                  {t('owned')}
                </Badge>
                <p className="text-xs text-gray-500 text-center">
                  {t('expires')}: {new Date(preAlert.conversion_deadline).toLocaleDateString()}
                </p>
                {preAlert.citizen_notes && (
                  <div className="bg-gray-50 border rounded p-2 text-xs italic text-gray-600">
                    {preAlert.citizen_notes}
                  </div>
                )}
                <div className="space-y-2">
                  <label className="text-xs font-medium text-gray-600">
                    {t('improvements')}
                  </label>
                  <textarea
                    data-testid={`prealert-notas-${preAlert.id}`}
                    className="w-full border rounded px-2 py-1 text-sm resize-y"
                    rows={3}
                    maxLength={5000}
                    placeholder={t('improvementsPlaceholder')}
                    value={citizenNotes}
                    onChange={e => setCitizenNotes(e.target.value)}
                  />
                </div>
                <Button
                  size="sm"
                  data-testid="prealert-convertir"
                  className="w-full"
                  disabled={actionLoading}
                  onClick={async () => {
                    setActionLoading(true)
                    try { await onConvert(preAlert.id, citizenNotes) } finally { setActionLoading(false) }
                  }}
                >
                  {actionLoading ? t('converting') : t('convert')}
                </Button>
              </>
            )}

            {!preAlert.can_purchase && preAlert.status !== 'reserved' && preAlert.bought_at && (
              <Badge variant="outline" className="w-full justify-center">
                {preAlert.status === 'converted' ? t('pendingReward') : t('paid')}
              </Badge>
            )}
          </div>
        )}
      </ScrollArea>
    </Card>
  )
}
