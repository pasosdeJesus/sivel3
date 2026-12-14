'use client'

import { useParams } from 'next/navigation'

import { useWallet } from '@/contexts/WalletContext'
import { useSesion } from '@/hooks/useSesion'
import { WalletConnect } from 'generated-wallet/next'

/**
 * Header wallet entry point.
 *
 * Since https://gitlab.com/pasosdeJesus/m/-/work_items/75 the engine's
 * `WalletConnect` already composes the whole `WalletDialog` (create, import,
 * protect, recovery + 3-word quiz, unlock with gesture or password, biometrics
 * and delete) and keeps its own choice dialog (`connect-wallet` → in-app or
 * external), so sivel3 only injects the connection state of its
 * `WalletContext`, its i18n language and the storage namespace it configured in
 * `AppProvider`.
 *
 * `onSignIn` stays omitted: the site session is sivel3's own (SIWE + `POST /api/session`, see
 * https://gitlab.com/pasosdeJesus/m/-/work_items/82), not the engine's, and it starts by itself
 * when the wallet connects.
 *
 * Disconnecting the wallet is also signing out: the session cookie belongs to that wallet, so
 * closing it here avoids leaving a session for a wallet that is no longer in use.
 */
export default function ConnectWalletButton() {
  const params = useParams()
  const lang = params?.locale === 'es' ? 'es' : 'en'
  const { isConnected, effectiveAddress, isInApp, externalAvailable, disconnect } = useWallet()
  // Sin entrada automática desde aquí: `SesionBilletera` ya la dispara una sola vez.
  const { salir } = useSesion({ autoEntrar: false })

  return (
    <WalletConnect
      lang={lang}
      isConnected={isConnected}
      effectiveAddress={effectiveAddress}
      isInApp={isInApp}
      externalAvailable={externalAvailable}
      onDisconnect={() => {
        void salir()
        disconnect()
      }}
      appName="sivel.xyz"
      backup={{ storageKey: 'sivel3-wallet-backup' }}
    />
  )
}
