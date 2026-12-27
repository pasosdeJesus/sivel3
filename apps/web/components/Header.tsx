'use client'

import { Map } from 'lucide-react'
import { useRouter, usePathname } from 'next/navigation'
import { useTranslation } from '@/hooks/useTranslation'

import ConnectWalletButton from './ConnectWalletButton'
import SesionBilletera from './SesionBilletera'

interface HeaderProps {
  lang: string;
}

export default function Header({ lang }: HeaderProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { t } = useTranslation({})

  // Dynamic title based on current route
  const pageTitle = pathname.includes('/stats') ? 'siteStatistics'
    : pathname.includes('/wallet') ? 'walletProfile'
    : 'mapOfCases'

  const changeLanguage = (newLocale: string) => {
    // Reemplaza el locale actual en la URL con el nuevo
    const newPath = pathname.replace(`/${lang}`, `/${newLocale}`)
    router.push(newPath)
  }

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/90 backdrop-blur-sm">
      <div className="container mx-auto px-3 py-2 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Map className="h-6 w-6 shrink-0 text-blue-600 sm:h-8 sm:w-8" />
            <h1 className="truncate text-base font-bold text-gray-900 sm:text-xl">
              {t(pageTitle)}
            </h1>
          </div>

          <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-nowrap sm:gap-4">
            <select
              value={lang}
              onChange={(e) => changeLanguage(e.target.value)}
              className="shrink-0 rounded-md border bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 sm:px-3 sm:py-2 sm:text-sm"
            >
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>

            <SesionBilletera lang={lang} />
            <ConnectWalletButton />
          </div>
        </div>
      </div>
    </header>
  )
}
