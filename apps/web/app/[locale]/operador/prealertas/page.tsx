'use client'

import { useParams } from 'next/navigation'

import EmbudoPrealertas from '@/components/EmbudoPrealertas'

const TEXTOS = {
  en: {
    title: 'Operator panel',
    description: 'Pre-alert funnel and operator tools.',
  },
  es: {
    title: 'Panel del operador',
    description: 'Embudo de prealertas y herramientas del operador.',
  },
} as const

export default function OperadorPrealertasPage() {
  const params = useParams()
  const locale = Array.isArray(params.locale) ? params.locale[0] : params.locale || 'es'
  const textos = locale === 'en' ? TEXTOS.en : TEXTOS.es

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{textos.title}</h1>
          <p className="text-sm text-gray-600">{textos.description}</p>
        </div>
        <EmbudoPrealertas locale={locale} />
      </div>
    </div>
  )
}
