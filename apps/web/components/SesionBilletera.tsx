'use client'

import { Button } from '@pasosdejesus/m/shadcn-components/ui/button'

import { useWallet } from '@/contexts/WalletContext'
import { useTranslation } from '@/hooks/useTranslation'
import { useSesion } from '@/hooks/useSesion'

/**
 * Entrada y salida de la sesión de sitio
 * (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2).
 *
 * Una sola firma SIWE al entrar; después la cookie firmada identifica la billetera al
 * navegar y en los endpoints que la usan (cuota de detalle, requisitos por acción). El
 * botón sólo aparece con billetera conectada: sin billetera no hay a quién identificar.
 */
export default function SesionBilletera() {
  const { isConnected, effectiveAddress } = useWallet()
  const { t } = useTranslation({})
  const { activa, cargando, ocupado, error, entrar, salir } = useSesion()

  if (!isConnected || !effectiveAddress) return null

  const corta = `${effectiveAddress.slice(0, 6)}…${effectiveAddress.slice(-4)}`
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
        <>
          <span className="hidden text-xs text-gray-600 sm:inline" title={effectiveAddress}>
            {t('sessionActive')} · {corta}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={ocupado}
            onClick={() => void salir()}
            data-testid="sesion-salir"
          >
            {t('sessionExit')}
          </Button>
        </>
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
