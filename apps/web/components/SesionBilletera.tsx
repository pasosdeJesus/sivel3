'use client'

import { Button } from '@pasosdejesus/m/shadcn-components/ui/button'

import CreditosBilletera from '@/components/CreditosBilletera'
import MenuOperador from '@/components/MenuOperador'
import NotificacionesBilletera from '@/components/NotificacionesBilletera'
import { useWallet } from '@/contexts/WalletContext'
import { useTranslation } from '@/hooks/useTranslation'
import { useSesion } from '@/hooks/useSesion'

/**
 * Estado de la sesión de sitio
 * (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2) en el encabezado.
 *
 * Conectar la billetera inicia la sesión (`useSesion` firma el SIWE una vez). El
 * encabezado ya tiene la píldora de la billetera con su dirección, así que aquí no se repite
 * ni se pone un distintivo de «sesión activa»: lo que se muestra son los **créditos** de la
 * billetera (VISION.md §5, R-#17). No hay botón de salida aparte: desconectar la billetera
 * cierra la sesión (`ConnectWalletButton`). El botón de entrada queda como respaldo cuando
 * la firma automática falló; el atributo `data-sesion` dice si hay sesión activa.
 */
export default function SesionBilletera({ lang = 'es' }: { lang?: string }) {
  const { isConnected, effectiveAddress } = useWallet()
  const { t } = useTranslation({})
  const { sesion, activa, cargando, ocupado, error, entrar } = useSesion()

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
    <div
      className="flex min-w-0 flex-wrap items-center justify-end gap-2"
      data-testid="sesion-billetera"
      data-sesion={activa ? 'activa' : 'anonima'}
    >
      {activa ? (
        <>
          <MenuOperador lang={lang} esOperador={sesion?.operador === true} />
          <NotificacionesBilletera lang={lang} />
          <CreditosBilletera wallet={effectiveAddress} />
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
