'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@pasosdejesus/m/shadcn-components/ui/card'
import { Button } from '@pasosdejesus/m/shadcn-components/ui/button'
import { useWallet } from '@/contexts/WalletContext'
import { buyPreAlert } from '@/lib/buyPreAlert'

const tS = {
  en: {
    title: 'Propose a pre-alert',
    intro:
      'Paste the URL of a news story or your own notes describing an event of political violence. The documentation assistant reads it and creates a private pre-alert: only you see it until you decide to acquire it.',
    costNote:
      'Sending costs 50 credits for the automatic analysis. If the agent fails or the case is duplicated, they are returned; if the result is “no case”, the 50 credits are non-refundable. If the model finds a case, you can acquire the pre-alert for 0 credits and convert it for 10 during 24 hours; after that it goes to the market for 50 credits.',
    modeUrl: 'News URL',
    modeNotas: 'My notes',
    urlLabel: 'URL of the news story',
    notasLabel: 'Your notes',
    notasPlaceholder:
      'Describe what happened: who, what, against whom, how, when and where.',
    needWallet: 'Connect your wallet to propose a pre-alert.',
    submit: 'Propose',
    submitting: 'Analyzing… (this can take up to a minute)',
    success: 'Pre-alert ready',
    priorityHint:
      'You have 24 h of priority to acquire it for 0 credits and convert it for 10 (only you see the case until then). If you do not acquire it, it moves to the market for 50 credits.',
    acquire: 'Acquire pre-alert (0 credits)',
    acquiring: 'Charging credits…',
    acquired: 'Pre-alert acquired. You can see and complete it in your dashboard.',
    release: 'No, move it to the market',
    releasing: 'Releasing…',
    released: 'Pre-alert moved to the market (50 credits).',
    noCaseTitle: 'No case was identified',
    noCase:
      'The analysis used your 50 credits and is non-refundable. If you believe it is a case, send an appeal to the operator.',
    appeal: 'Appeal to the operator',
    appealing: 'Sending appeal…',
    appealed: 'Appeal sent to the operator.',
    openMap: 'Open the map',
    openDashboard: 'See my pre-alerts',
    another: 'Propose another',
    error: 'Could not create the pre-alert',
    tooShort: 'The notes need at least 150 characters.',
    privacy:
      'The information you provide is assumed to be in the public domain and of anonymous authorship.',
  },
  es: {
    title: 'Propón una prealerta',
    intro:
      'Pega el URL de una noticia o tus propios apuntes sobre un hecho de violencia política. El asistente de documentación lo lee y crea una prealerta privada: sólo tú la ves hasta que decidas adquirirla.',
    costNote:
      'El envío cuesta 50 créditos por el análisis automático. Si el agente falla o el caso ya está duplicado, se devuelven; si el resultado es «sin caso», los 50 créditos no son reembolsables. Si el modelo encuentra un caso, puedes adquirir la prealerta por 0 créditos y convertirla por 10 durante 24 horas; después pasa al mercado por 50 créditos.',
    modeUrl: 'URL de noticia',
    modeNotas: 'Mis notas',
    urlLabel: 'URL de la noticia',
    notasLabel: 'Tus notas',
    notasPlaceholder:
      'Describe qué pasó: quién, qué, contra quién, cómo, cuándo y dónde.',
    needWallet: 'Conecta tu billetera para proponer una prealerta.',
    submit: 'Proponer',
    submitting: 'Analizando… (puede tardar hasta un minuto)',
    success: 'Prealerta lista',
    priorityHint:
      'Tienes 24 h de prioridad para adquirirla por 0 créditos y convertirla por 10 (sólo tú ves el caso hasta entonces). Si no la adquieres, pasa al mercado por 50 créditos.',
    acquire: 'Adquirir prealerta (0 créditos)',
    acquiring: 'Cobrando créditos…',
    acquired: 'Prealerta adquirida. Puedes verla y completarla en tu tablero.',
    release: 'No, pasarla al mercado',
    releasing: 'Liberando…',
    released: 'Prealerta pasada al mercado (50 créditos).',
    noCaseTitle: 'No se identificó un caso',
    noCase:
      'El análisis consumió tus 50 créditos y no es reembolsable. Si crees que sí es un caso, envía una apelación al operador.',
    appeal: 'Enviar apelación al operador',
    appealing: 'Enviando apelación…',
    appealed: 'Apelación enviada al operador.',
    openMap: 'Abrir el mapa',
    openDashboard: 'Ver mis prealertas',
    another: 'Proponer otra',
    error: 'No se pudo crear la prealerta',
    tooShort: 'Las notas necesitan al menos 150 caracteres.',
    privacy:
      'La información que suministres se supondrá de dominio público y de autoría anónima.',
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
  const [prioridadHasta, setPrioridadHasta] = useState<string | null>(null)
  const [saldo, setSaldo] = useState<number | null>(null)
  const [sinCaso, setSinCaso] = useState(false)
  const [apelada, setApelada] = useState(false)
  const [apelando, setApelando] = useState(false)
  const [adquiriendo, setAdquiriendo] = useState(false)
  const [adquirida, setAdquirida] = useState(false)
  const [liberando, setLiberando] = useState(false)
  const [liberada, setLiberada] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const puedeEnviar =
    modo === 'url' ? /^https?:\/\/\S+$/i.test(url.trim()) : notas.trim().length >= 150

  const cuerpoPropuesta = () =>
    JSON.stringify(modo === 'url' ? { url: url.trim() } : { texto: notas.trim() })

  const proponer = async () => {
    setError(null)
    setAviso(null)
    setSinCaso(false)
    setApelada(false)
    setAdquirida(false)
    setLiberada(false)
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
      const cuerpo = cuerpoPropuesta()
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
      if (res.status === 422 && datos?.code === 'sin_caso') {
        setSinCaso(true)
        setError(datos.error || t('noCase'))
        return
      }
      if (!res.ok || !datos?.pre_alert_id) {
        const sufijo = res.status >= 500 ? ' (créditos devueltos)' : ''
        throw new Error(`${datos?.error || datos?.code || `HTTP ${res.status}`}${sufijo}`)
      }
      setCreada(Number(datos.pre_alert_id))
      setPrioridadHasta(datos.priority_until || null)
      setSaldo(datos.saldo ?? null)
    } catch (e: any) {
      setError(e?.message || t('error'))
    } finally {
      setEnviando(false)
    }
  }

  const adquirir = async () => {
    if (!creada || !effectiveAddress || !provider) return
    setError(null)
    setAviso(null)
    setAdquiriendo(true)
    try {
      const r = await buyPreAlert(creada, effectiveAddress, locale, provider)
      setAdquirida(true)
      setAviso(`${t('acquired')} (${r.priceCredits} créditos, saldo ${r.saldo})`)
    } catch (e: any) {
      setError(e?.message || t('error'))
    } finally {
      setAdquiriendo(false)
    }
  }

  const liberar = async () => {
    if (!creada || !effectiveAddress || !provider) return
    setError(null)
    setAviso(null)
    setLiberando(true)
    try {
      const timestamp = Math.floor(Date.now() / 1000)
      const nonce = crypto.randomUUID().replace(/-/g, '')
      const mensaje = `liberar:${creada}:${timestamp}:${nonce}`
      const signature = (await provider.request({
        method: 'personal_sign',
        params: [mensaje, effectiveAddress],
      })) as string
      const res = await fetch(`/api/pre-alerts/${creada}/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-buyer-address': effectiveAddress,
          'x-buyer-signature': signature,
          'x-buyer-timestamp': String(timestamp),
          'x-buyer-nonce': nonce,
        },
        body: JSON.stringify({}),
      })
      const datos = await res.json().catch(() => null)
      if (!res.ok) throw new Error(datos?.error || `HTTP ${res.status}`)
      setLiberada(true)
      setAviso(t('released'))
    } catch (e: any) {
      setError(e?.message || t('error'))
    } finally {
      setLiberando(false)
    }
  }

  const apelar = async () => {
    if (!effectiveAddress || !provider) return
    setError(null)
    setApelando(true)
    try {
      const cuerpo = cuerpoPropuesta()
      const timestamp = Math.floor(Date.now() / 1000)
      const nonce = crypto.randomUUID()
      const mensaje = `apelacion:${await sha256Hex(cuerpo)}:${timestamp}:${nonce}`
      const signature = (await provider.request({
        method: 'personal_sign',
        params: [mensaje, effectiveAddress],
      })) as string
      const res = await fetch('/api/propuestas/apelacion', {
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
      if (!res.ok) throw new Error(datos?.error || `HTTP ${res.status}`)
      setApelada(true)
      setAviso(t('appealed'))
    } catch (e: any) {
      setError(e?.message || t('error'))
    } finally {
      setApelando(false)
    }
  }

  const reiniciar = () => {
    setCreada(null)
    setPrioridadHasta(null)
    setSaldo(null)
    setSinCaso(false)
    setApelada(false)
    setAdquirida(false)
    setLiberada(false)
    setAviso(null)
    setError(null)
    setUrl('')
    setNotas('')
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
          <p className="text-xs text-amber-700 mt-2">{t('costNote')}</p>
        </div>

        {sinCaso ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('noCaseTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-gray-700">{t('noCase')}</p>
              {error && <p className="text-sm text-red-600">{error}</p>}
              {aviso && <p className="text-sm text-green-700">{aviso}</p>}
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={apelar}
                  disabled={apelando || apelada}
                  data-testid="propuesta-apelar"
                >
                  {apelando ? t('appealing') : apelada ? t('appealed') : t('appeal')}
                </Button>
                <Button variant="outline" onClick={reiniciar}>
                  {t('another')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : creada ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t('success')} #{creada}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!adquirida && !liberada && (
                <p className="text-sm text-gray-700">{t('priorityHint')}</p>
              )}
              {prioridadHasta && !adquirida && !liberada && (
                <p className="text-xs text-gray-500">
                  {new Date(prioridadHasta).toLocaleString()}
                  {saldo !== null ? ` · ${saldo}` : ''}
                </p>
              )}
              {error && <p className="text-sm text-red-600">{error}</p>}
              {aviso && <p className="text-sm text-green-700">{aviso}</p>}
              {!adquirida && !liberada && (
                <div className="flex flex-wrap gap-3">
                  <Button
                    onClick={adquirir}
                    disabled={adquiriendo}
                    data-testid="propuesta-adquirir"
                  >
                    {adquiriendo ? t('acquiring') : t('acquire')}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={liberar}
                    disabled={liberando}
                    data-testid="propuesta-liberar"
                  >
                    {liberando ? t('releasing') : t('release')}
                  </Button>
                </div>
              )}
              {(adquirida || liberada) && (
                <div className="flex flex-wrap gap-3">
                  <a
                    className="inline-block border border-blue-600 text-blue-700 px-4 py-2 rounded font-medium hover:bg-blue-50 transition-colors"
                    href={`/${locale}/dashboard`}
                  >
                    {t('openDashboard')}
                  </a>
                  <a
                    className="inline-block border border-blue-600 text-blue-700 px-4 py-2 rounded font-medium hover:bg-blue-50 transition-colors"
                    href={`/${locale}/cases/osmmap`}
                  >
                    {t('openMap')}
                  </a>
                  <Button variant="outline" onClick={reiniciar}>
                    {t('another')}
                  </Button>
                </div>
              )}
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
              {aviso && <p className="text-sm text-green-700">{aviso}</p>}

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
