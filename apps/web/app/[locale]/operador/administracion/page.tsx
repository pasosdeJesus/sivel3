'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@pasosdejesus/m/shadcn-components/ui/card'

const TEXTOS = {
  en: {
    title: 'Operator administration',
    description: 'Administrative operations available to wallets in OPERATOR_WALLETS.',
    creditsTitle: 'Grant credits',
    wallet: 'Wallet',
    credits: 'Credits',
    reason: 'Reason',
    adjustment: 'Adjustment',
    stipend: 'Stipend',
    reference: 'Reference (optional)',
    submit: 'Grant',
    tierTitle: 'Professional tier',
    query: 'Query',
    assign: 'Assign',
    revoke: 'Revoke',
    accreditationTitle: 'Victim accreditation',
    personId: 'Person ID',
    accredit: 'Accredit',
    revokeAccreditation: 'Revoke accreditation',
    accreditationQuery: 'Query status',
    anonymizationTitle: 'Victim anonymization',
    permanent: 'Permanent',
    until: 'Until',
    requestAnonymization: 'Request anonymization',
    revokeAnonymization: 'Revoke anonymization',
    notesTitle: 'Citizen notes',
    preAlertId: 'Pre-alert ID',
    readNotes: 'Read notes',
  },
  es: {
    title: 'Administración del operador',
    description: 'Operaciones administrativas disponibles para billeteras en OPERATOR_WALLETS.',
    creditsTitle: 'Otorgar créditos',
    wallet: 'Billetera',
    credits: 'Créditos',
    reason: 'Motivo',
    adjustment: 'Ajuste',
    stipend: 'Estipendio',
    reference: 'Referencia (opcional)',
    submit: 'Otorgar',
    tierTitle: 'Nivel profesional',
    query: 'Consultar',
    assign: 'Asignar',
    revoke: 'Revocar',
    accreditationTitle: 'Acreditación de víctima',
    personId: 'ID de persona',
    accredit: 'Acreditar',
    revokeAccreditation: 'Revocar acreditación',
    accreditationQuery: 'Consultar estado',
    anonymizationTitle: 'Anonimización de víctima',
    permanent: 'Permanente',
    until: 'Hasta',
    requestAnonymization: 'Solicitar anonimización',
    revokeAnonymization: 'Revocar anonimización',
    notesTitle: 'Notas ciudadanas',
    preAlertId: 'ID de prealerta',
    readNotes: 'Leer notas',
  },
} as const

interface RespuestaApi {
  ok: boolean
  status: number
  data: any
}

async function pedir(url: string, init?: RequestInit): Promise<RespuestaApi> {
  try {
    const res = await fetch(url, { cache: 'no-store', ...init })
    let data: any = null
    try {
      data = await res.json()
    } catch {
      data = null
    }
    return { ok: res.ok, status: res.status, data }
  } catch (error) {
    return { ok: false, status: 0, data: { error: String(error) } }
  }
}

function formatearRespuesta(res: RespuestaApi): string {
  if (res.ok) return JSON.stringify(res.data, null, 2)
  const data = res.data || {}
  const code = data.code ? ` [${data.code}]` : ''
  const status = res.status || 'red'
  return `${status}: ${data.error || 'Error'}${code}`
}

const inputClass =
  'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none'

export default function OperadorAdministracionPage() {
  const params = useParams()
  const locale = Array.isArray(params.locale) ? params.locale[0] : params.locale || 'es'
  const t = locale === 'en' ? TEXTOS.en : TEXTOS.es

  const [credito, setCredito] = useState({
    wallet: '',
    credits: '',
    reason: 'ajuste',
    reference: '',
  })
  const [resultadoCredito, setResultadoCredito] = useState('')

  const [tierWallet, setTierWallet] = useState('')
  const [tier, setTier] = useState('basic_researcher')
  const [resultadoTier, setResultadoTier] = useState('')

  const [acreditacion, setAcreditacion] = useState({ wallet: '', personId: '' })
  const [resultadoAcreditacion, setResultadoAcreditacion] = useState('')

  const [anonimizacion, setAnonimizacion] = useState({
    personId: '',
    permanente: true,
    hasta: '',
  })
  const [resultadoAnonimizacion, setResultadoAnonimizacion] = useState('')

  const [notasId, setNotasId] = useState('')
  const [resultadoNotas, setResultadoNotas] = useState('')

  async function otorgarCreditos() {
    const body: Record<string, unknown> = {
      wallet: credito.wallet.trim(),
      credits: Number(credito.credits),
      reason: credito.reason,
    }
    if (credito.reference.trim()) body.reference = credito.reference.trim()
    const res = await pedir('/api/credits/grant', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    setResultadoCredito(formatearRespuesta(res))
  }

  async function consultarTier() {
    const res = await pedir(`/api/credits/tier?wallet=${encodeURIComponent(tierWallet.trim())}`)
    setResultadoTier(formatearRespuesta(res))
  }

  async function cambiarTier(revocar: boolean) {
    const body = revocar
      ? { wallet: tierWallet.trim(), revoke: true }
      : { wallet: tierWallet.trim(), tier }
    const res = await pedir('/api/credits/tier', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    setResultadoTier(formatearRespuesta(res))
  }

  async function consultarAcreditacion() {
    const res = await pedir(
      `/api/victims/accreditation?wallet=${encodeURIComponent(acreditacion.wallet.trim())}`,
    )
    setResultadoAcreditacion(formatearRespuesta(res))
  }

  async function cambiarAcreditacion(revocar: boolean) {
    const body = revocar
      ? { wallet: acreditacion.wallet.trim() }
      : { wallet: acreditacion.wallet.trim(), person_id: Number(acreditacion.personId) }
    const res = await pedir('/api/victims/accreditation', {
      method: revocar ? 'DELETE' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    setResultadoAcreditacion(formatearRespuesta(res))
  }

  async function consultarAnonimizacion() {
    const res = await pedir(
      `/api/victims/anonymization?person_id=${encodeURIComponent(anonimizacion.personId.trim())}`,
    )
    setResultadoAnonimizacion(formatearRespuesta(res))
  }

  async function cambiarAnonimizacion(revocar: boolean) {
    const body = revocar
      ? { person_id: Number(anonimizacion.personId) }
      : {
          person_id: Number(anonimizacion.personId),
          permanente: anonimizacion.permanente,
          ...(anonimizacion.permanente ? {} : { hasta: anonimizacion.hasta }),
        }
    const res = await pedir('/api/victims/anonymization', {
      method: revocar ? 'DELETE' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    setResultadoAnonimizacion(formatearRespuesta(res))
  }

  async function leerNotas() {
    const id = Number(notasId)
    if (!Number.isInteger(id) || id <= 0) {
      setResultadoNotas('400: ID de prealerta inválido')
      return
    }
    const res = await pedir(`/api/operator/citizen-notes/${id}`)
    if (res.ok && res.data?.notes) {
      setResultadoNotas(
        JSON.stringify(
          {
            pre_alert_id: res.data.pre_alert_id,
            kind: res.data.kind,
            notes: res.data.notes,
            created_at: res.data.created_at,
            updated_at: res.data.updated_at,
          },
          null,
          2,
        ),
      )
    } else {
      setResultadoNotas(formatearRespuesta(res))
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-gray-600">{t.description}</p>
        </div>

        <section id="creditos">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t.creditsTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                className={inputClass}
                placeholder={t.wallet}
                value={credito.wallet}
                onChange={(e) => setCredito({ ...credito, wallet: e.target.value })}
                data-testid="admin-creditos-wallet"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  className={inputClass}
                  type="number"
                  min="1"
                  placeholder={t.credits}
                  value={credito.credits}
                  onChange={(e) => setCredito({ ...credito, credits: e.target.value })}
                  data-testid="admin-creditos-amount"
                />
                <select
                  className={inputClass}
                  value={credito.reason}
                  onChange={(e) => setCredito({ ...credito, reason: e.target.value })}
                  data-testid="admin-creditos-reason"
                >
                  <option value="ajuste">{t.adjustment}</option>
                  <option value="estipendio">{t.stipend}</option>
                </select>
              </div>
              <input
                className={inputClass}
                placeholder={t.reference}
                value={credito.reference}
                onChange={(e) => setCredito({ ...credito, reference: e.target.value })}
                data-testid="admin-creditos-reference"
              />
              <button
                type="button"
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                onClick={() => void otorgarCreditos()}
                data-testid="admin-creditos-submit"
              >
                {t.submit}
              </button>
              {resultadoCredito && (
                <pre
                  className="overflow-auto rounded bg-gray-50 p-3 text-xs text-gray-800"
                  data-testid="admin-creditos-result"
                >
                  {resultadoCredito}
                </pre>
              )}
            </CardContent>
          </Card>
        </section>

        <section id="tier">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t.tierTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                className={inputClass}
                placeholder={t.wallet}
                value={tierWallet}
                onChange={(e) => setTierWallet(e.target.value)}
                data-testid="admin-tier-wallet"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="rounded-md border border-gray-300 px-3 py-2 text-sm"
                  value={tier}
                  onChange={(e) => setTier(e.target.value)}
                  data-testid="admin-tier-select"
                >
                  <option value="basic_researcher">basic_researcher</option>
                  <option value="professional">professional</option>
                  <option value="institutional">institutional</option>
                </select>
                <button
                  type="button"
                  className="rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                  onClick={() => void consultarTier()}
                  data-testid="admin-tier-query"
                >
                  {t.query}
                </button>
                <button
                  type="button"
                  className="rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  onClick={() => void cambiarTier(false)}
                  data-testid="admin-tier-assign"
                >
                  {t.assign}
                </button>
                <button
                  type="button"
                  className="rounded-md border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50"
                  onClick={() => void cambiarTier(true)}
                  data-testid="admin-tier-revoke"
                >
                  {t.revoke}
                </button>
              </div>
              {resultadoTier && (
                <pre
                  className="overflow-auto rounded bg-gray-50 p-3 text-xs text-gray-800"
                  data-testid="admin-tier-result"
                >
                  {resultadoTier}
                </pre>
              )}
            </CardContent>
          </Card>
        </section>

        <section id="acreditacion">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t.accreditationTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                className={inputClass}
                placeholder={t.wallet}
                value={acreditacion.wallet}
                onChange={(e) => setAcreditacion({ ...acreditacion, wallet: e.target.value })}
                data-testid="admin-acreditacion-wallet"
              />
              <input
                className={inputClass}
                type="number"
                min="1"
                placeholder={t.personId}
                value={acreditacion.personId}
                onChange={(e) => setAcreditacion({ ...acreditacion, personId: e.target.value })}
                data-testid="admin-acreditacion-person"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                  onClick={() => void consultarAcreditacion()}
                  data-testid="admin-acreditacion-query"
                >
                  {t.accreditationQuery}
                </button>
                <button
                  type="button"
                  className="rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  onClick={() => void cambiarAcreditacion(false)}
                  data-testid="admin-acreditacion-submit"
                >
                  {t.accredit}
                </button>
                <button
                  type="button"
                  className="rounded-md border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50"
                  onClick={() => void cambiarAcreditacion(true)}
                  data-testid="admin-acreditacion-revoke"
                >
                  {t.revokeAccreditation}
                </button>
              </div>
              {resultadoAcreditacion && (
                <pre
                  className="overflow-auto rounded bg-gray-50 p-3 text-xs text-gray-800"
                  data-testid="admin-acreditacion-result"
                >
                  {resultadoAcreditacion}
                </pre>
              )}
            </CardContent>
          </Card>
        </section>

        <section id="anonimizacion">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t.anonymizationTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                className={inputClass}
                type="number"
                min="1"
                placeholder={t.personId}
                value={anonimizacion.personId}
                onChange={(e) => setAnonimizacion({ ...anonimizacion, personId: e.target.value })}
                data-testid="admin-anonimizacion-person"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={anonimizacion.permanente}
                  onChange={(e) =>
                    setAnonimizacion({ ...anonimizacion, permanente: e.target.checked })
                  }
                  data-testid="admin-anonimizacion-permanente"
                />
                {t.permanent}
              </label>
              {!anonimizacion.permanente && (
                <label className="block text-sm">
                  {t.until}
                  <input
                    className={inputClass}
                    type="datetime-local"
                    value={anonimizacion.hasta}
                    onChange={(e) => setAnonimizacion({ ...anonimizacion, hasta: e.target.value })}
                    data-testid="admin-anonimizacion-hasta"
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                  onClick={() => void consultarAnonimizacion()}
                  data-testid="admin-anonimizacion-query"
                >
                  {t.query}
                </button>
                <button
                  type="button"
                  className="rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  onClick={() => void cambiarAnonimizacion(false)}
                  data-testid="admin-anonimizacion-submit"
                >
                  {t.requestAnonymization}
                </button>
                <button
                  type="button"
                  className="rounded-md border border-red-300 px-3 py-2 text-sm text-red-700 hover:bg-red-50"
                  onClick={() => void cambiarAnonimizacion(true)}
                  data-testid="admin-anonimizacion-revoke"
                >
                  {t.revokeAnonymization}
                </button>
              </div>
              {resultadoAnonimizacion && (
                <pre
                  className="overflow-auto rounded bg-gray-50 p-3 text-xs text-gray-800"
                  data-testid="admin-anonimizacion-result"
                >
                  {resultadoAnonimizacion}
                </pre>
              )}
            </CardContent>
          </Card>
        </section>

        <section id="notas">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t.notesTitle}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                className={inputClass}
                type="number"
                min="1"
                placeholder={t.preAlertId}
                value={notasId}
                onChange={(e) => setNotasId(e.target.value)}
                data-testid="admin-notas-id"
              />
              <button
                type="button"
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                onClick={() => void leerNotas()}
                data-testid="admin-notas-submit"
              >
                {t.readNotes}
              </button>
              {resultadoNotas && (
                <pre
                  className="overflow-auto whitespace-pre-wrap rounded bg-gray-50 p-3 text-xs text-gray-800"
                  data-testid="admin-notas-result"
                >
                  {resultadoNotas}
                </pre>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  )
}
