'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TEXTOS = {
  en: {
    button: 'Operator',
    menu: 'Operator menu',
    funnel: 'Pre-alert funnel',
    credits: 'Grant credits',
    tier: 'Professional tier',
    accreditation: 'Victim accreditation',
    anonymization: 'Victim anonymization',
    notes: 'Citizen notes',
  },
  es: {
    button: 'Operador',
    menu: 'Menú del operador',
    funnel: 'Embudo de prealertas',
    credits: 'Otorgar créditos',
    tier: 'Nivel profesional',
    accreditation: 'Acreditación de víctima',
    anonymization: 'Anonimización de víctima',
    notes: 'Notas ciudadanas',
  },
} as const

export default function MenuOperador({
  lang = 'es',
  esOperador = false,
}: {
  lang?: string
  esOperador?: boolean
}) {
  const textos = lang === 'en' ? TEXTOS.en : TEXTOS.es
  const pathname = usePathname()
  const [abierto, setAbierto] = useState(false)
  const contenedorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setAbierto(false)
  }, [pathname])

  useEffect(() => {
    if (!abierto) return
    const cerrar = (evento: MouseEvent) => {
      if (!contenedorRef.current?.contains(evento.target as Node)) setAbierto(false)
    }
    const escapar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setAbierto(false)
    }
    document.addEventListener('mousedown', cerrar)
    document.addEventListener('keydown', escapar)
    return () => {
      document.removeEventListener('mousedown', cerrar)
      document.removeEventListener('keydown', escapar)
    }
  }, [abierto])

  if (!esOperador) return null

  const opciones = [
    { key: 'funnel', label: textos.funnel, href: `/${lang}/operador/prealertas` },
    { key: 'creditos', label: textos.credits, href: `/${lang}/operador/administracion#creditos` },
    { key: 'tier', label: textos.tier, href: `/${lang}/operador/administracion#tier` },
    {
      key: 'acreditacion',
      label: textos.accreditation,
      href: `/${lang}/operador/administracion#acreditacion`,
    },
    {
      key: 'anonimizacion',
      label: textos.anonymization,
      href: `/${lang}/operador/administracion#anonimizacion`,
    },
    { key: 'notas', label: textos.notes, href: `/${lang}/operador/administracion#notas` },
  ]

  return (
    <div className="relative" ref={contenedorRef} data-testid="operator-menu">
      <button
        type="button"
        className="rounded-md border bg-white px-3 py-2 text-sm hover:bg-gray-50"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={textos.menu}
        onClick={() => setAbierto((valor) => !valor)}
        data-testid="operator-menu-button"
      >
        {textos.button} ▾
      </button>
      {abierto && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1 min-w-56 rounded-md border bg-white p-1 shadow-lg"
          data-testid="operator-menu-items"
        >
          {opciones.map((opcion) => (
            <Link
              key={opcion.key}
              href={opcion.href}
              role="menuitem"
              className="block rounded px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
              onClick={() => setAbierto(false)}
              data-testid={`operator-menu-${opcion.key}`}
            >
              {opcion.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
