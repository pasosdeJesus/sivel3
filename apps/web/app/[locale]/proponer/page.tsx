'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@pasosdejesus/m/shadcn-components/ui/card'
import { Button } from '@pasosdejesus/m/shadcn-components/ui/button'
import { useWallet } from '@/contexts/WalletContext'

const tS = {
  en: {
    title: 'Propose a pre-alert',
    intro:
      'Paste the URL of a news story or your own notes describing an event of political violence. The documentation assistant reads it and creates a private pre-alert: only you see it until you pay 1 USDT on the map.',
    modeUrl: 'News URL',
    modeNotas: 'My notes',
    urlLabel: 'URL of the news story',
    notasLabel: 'Your notes',
    notasPlaceholder:
      'Describe what happened: who, what, against whom, how, when and where. Do not include names, documents or addresses of victims if they are not necessary.',
    needWallet: 'Connect your wallet to propose a pre-alert.',
    submit: 'Propose',
    submitting: 'Analyzing… (this can take up to a minute)',
    success: 'Pre-alert created',
    payHint:
      'It is private until you pay 1 USDT on the map. Open the map, select your pre-alert and pay; then you can complete it.',
    openMap: 'Open the map to pay',
    openDashboard: 'See my pre-alerts',
    another: 'Propose another',
    error: 'Could not create the pre-alert',
    tooShort: 'The notes need at least 150 characters.',
    privacy:
      'The text is processed by the local model of the assistant. Notes are not stored for training from this form.',
  },
  es: {
    title: 'Propón una prealerta',
    intro:
      'Pega el URL de una noticia o tus propios apuntes sobre un hecho de violencia política. El asistente de documentación lo lee y crea una prealerta privada: sólo tú la ves hasta que pagues 1 USDT en el mapa.',
    modeUrl: 'URL de noticia',
    modeNotas: 'Mis notas',
    urlLabel: 'URL de la noticia',
    notasLabel: 'Tus notas',
    notasPlaceholder:
      'Describe qué pasó: quién, qué, contra quién, cómo, cuándo y dónde. No incluyas nombres, documentos ni direcciones de víctimas si no es necesario.',
    needWallet: 'Conecta tu billetera para proponer una prealerta.',
    submit: 'Proponer',
    submitting: 'Analizando… (puede tardar hasta un minuto)',
    success: 'Prealerta creada',
    payHint:
      'Queda privada hasta que pagues 1 USDT en el mapa. Abre el mapa, selecciona tu prealerta y paga; después podrás completarla.',
    openMap: 'Abrir el mapa para pagar',
    openDashboard: 'Ver mis prealertas',
    another: 'Proponer otra',
    error: 'No se pudo crear la prealerta',
    tooShort: 'Las notas necesitan al menos 150 caracteres.',
    privacy:
      'El texto lo procesa el modelo local del asistente. Las notas de este formulario no se guardan para entrenamiento.',
  },
}

async function sha256Hex(texto: string): Promise<string> {
  const datos = new TextEncoder().encode(texto)
  const hash = await crypto.subtle.digest('SHA-256', datos)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export default function ProponerPage() {
  const params = useParams()
  const locale = Array.isArray(params.locale) ? params.locale[0] : params.locale || 'en'
  const t = (k: keyof typeof tS.en) => (tS[locale as keyof typeof tS]?.[k] || tS.en[k]) as string
  const { isConnected, effectiveAddress, provider } = useWallet()

  const [modo, setModo] = useState<'url' | 'notas'>('url')
  const [url, setUrl] = useState('')
  const [notas, setNotas] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creada, setCreada] = useState<number | null>(null)

  const puedeEnviar =
    modo === 'url' ? /^https?:\/\/\S+$/i.test(url.trim()) : notas.trim().length >= 150

  const proponer = async () => {
    setError(null)
    if (!provider || !effectiveAddress) {
      setError(t('needWallet'))
      return
    }
    if (modo === 'notas' && notas.trim().length < 150) {
      setError(t('tooShort'))
      return
    }
    setEnviando(true)
    try {
      const cuerpo = JSON.stringify(
        modo === 'url' ? { url: url.trim() } : { texto: notas.trim() },
      )
      const timestamp = Math.floor(Date.now() / 1000)
      const nonce = crypto.randomUUID()
      const mensaje = `propuesta:${await sha256Hex(cuerpo)}:${timestamp}:${nonce}`
      const signature = (await provider.request({
        method: 'personal_sign',
        params: [mensaje, effectiveAddress],
      })) as string

      const res = await fetch('/api/propuestas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Citizen-Address': effectiveAddress,
          'X-Citizen-Signature': signature,
          'X-Citizen-Timestamp': String(timestamp),
          'X-Citizen-Nonce': nonce,
        },
        body: cuerpo,
      })
      const datos = await res.json().catch(() => null)
      if (!res.ok || !datos?.pre_alert_id) {
        throw new Error(datos?.error || datos?.code || `HTTP ${res.status}`)
      }
      setCreada(Number(datos.pre_alert_id))
    } catch (e: any) {
      setError(e?.message || t('error'))
    } finally {
      setEnviando(false)
    }
  }

  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="w-96">
          <CardContent className="pt-6 text-center text-gray-500">{t('needWallet')}</CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-gray-600 mt-2">{t('intro')}</p>
        </div>

        {creada ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t('success')} #{creada}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-gray-700">{t('payHint')}</p>
              <div className="flex flex-wrap gap-3">
                <a
                  className="inline-block bg-blue-600 text-white px-4 py-2 rounded font-medium hover:bg-blue-700 transition-colors"
                  href={`/${locale}/cases/osmmap`}
                  data-testid="propuesta-pagar"
                >
                  {t('openMap')}
                </a>
                <a
                  className="inline-block border border-blue-600 text-blue-700 px-4 py-2 rounded font-medium hover:bg-blue-50 transition-colors"
                  href={`/${locale}/dashboard`}
                >
                  {t('openDashboard')}
                </a>
                <Button
                  variant="outline"
                  onClick={() => {
                    setCreada(null)
                    setUrl('')
                    setNotas('')
                  }}
                >
                  {t('another')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="flex gap-2">
                <Button
                  variant={modo === 'url' ? 'default' : 'outline'}
                  onClick={() => setModo('url')}
                  data-testid="propuesta-modo-url"
                >
                  {t('modeUrl')}
                </Button>
                <Button
                  variant={modo === 'notas' ? 'default' : 'outline'}
                  onClick={() => setModo('notas')}
                  data-testid="propuesta-modo-notas"
                >
                  {t('modeNotas')}
                </Button>
              </div>

              {modo === 'url' ? (
                <label className="block text-sm">
                  <span className="font-medium">{t('urlLabel')}</span>
                  <input
                    type="url"
                    className="mt-1 w-full border rounded px-3 py-2 text-sm"
                    placeholder="https://…"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    data-testid="propuesta-url"
                  />
                </label>
              ) : (
                <label className="block text-sm">
                  <span className="font-medium">{t('notasLabel')}</span>
                  <textarea
                    className="mt-1 w-full border rounded px-3 py-2 text-sm min-h-40"
                    placeholder={t('notasPlaceholder')}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    data-testid="propuesta-notas"
                  />
                  <span className="text-xs text-gray-500">{notas.trim().length} / 150</span>
                </label>
              )}

              <p className="text-xs text-gray-500">{t('privacy')}</p>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <Button
                className="w-full"
                disabled={!puedeEnviar || enviando}
                onClick={proponer}
                data-testid="propuesta-enviar"
              >
                {enviando ? t('submitting') : t('submit')}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
