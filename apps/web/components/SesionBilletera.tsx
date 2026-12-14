'use client'

import { Badge } from '@pasosdejesus/m/shadcn-components/ui/badge'
import { Button } from '@pasosdejesus/m/shadcn-components/ui/button'

import { useWallet } from '@/contexts/WalletContext'
import { useTranslation } from '@/hooks/useTranslation'
import { useSesion } from '@/hooks/useSesion'

/**
 * Estado de la sesión de sitio
 * (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2).
 *
 * Conectar la billetera inicia la sesión (`useSesion` firma el SIWE una vez); aquí sólo se
 * muestra un distintivo. No se repite la dirección (ya la muestra `ConnectWalletButton`) ni hay
 * botón de salida propio: desconectar la billetera cierra la sesión, porque la cookie se emite
 * para esa billetera. El botón de entrada sólo aparece como respaldo cuando la firma automática
 * falló o el usuario no tiene sesión todavía.
 */
export default function SesionBilletera() {
  const { isConnected, effectiveAddress } = useWallet()
  const { t } = useTranslation({})
  const { activa, cargando, ocupado, error, entrar } = useSesion()

  if (!isConnected || !effectiveAddress) return null

  const mensaje =
    error === 'rechazada'
      ? t('sessionRejected')
      : error === 'sin_secreto'
        ? t('sessionNoSecret')
        : error
          ? t('sessionUnavailable')
          : null

  return (
    <div className="flex items-center gap-2" data-testid="sesion-billetera">
      {activa ? (
        <Badge variant="secondary" data-testid="sesion-activa" title={t('sessionActive')}>
          {t('sessionActive')}
        </Badge>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          disabled={cargando || ocupado}
          onClick={() => void entrar()}
          data-testid="sesion-entrar"
        >
          {ocupado ? t('sessionEntering') : t('sessionEnter')}
        </Button>
      )}
      {mensaje && (
        <span className="max-w-[16rem] text-xs text-red-600" role="alert">
          {mensaje}
        </span>
      )}
    </div>
  )
}
