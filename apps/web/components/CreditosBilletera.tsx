'use client'

import { Badge } from '@pasosdejesus/m/shadcn-components/ui/badge'

import { useCreditos } from '@/hooks/useCreditos'
import { useTranslation } from '@/hooks/useTranslation'

/**
 * Saldo de créditos de la billetera conectada, en el encabezado.
 *
 * Sustituye al antiguo distintivo «Sesión activa», que repetía lo que ya dice la píldora de
 * la billetera. Se muestra cuando llega el saldo de `GET /api/credits/balance`.
 */
export default function CreditosBilletera({ wallet }: { wallet: string }) {
  const { t } = useTranslation({})
  const { creditos } = useCreditos(wallet)

  if (creditos === null) return null

  return (
    <Badge
      variant="secondary"
      data-testid="wallet-credits"
      title={t('creditsLabel')}
      className="whitespace-nowrap"
    >
      {creditos} {t('creditsLabel')}
    </Badge>
  )
}
