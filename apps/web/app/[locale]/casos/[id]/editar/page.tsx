import { cookies } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import type { EntradaCaso } from 'generated-sivel3_engine'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import {
  cargarCasoEditor,
  cargarCatalogosCaso,
  prealertaDeCaso,
  puedeEditarCaso,
} from '@/lib/casosEditor'
import { leerSesion } from '@/lib/sesion'

import EditorCaso from '../../EditorCaso'

export const dynamic = 'force-dynamic'

export default async function EditarCasoPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>
}) {
  const { locale, id: crudo } = await params
  const casoId = Number(crudo)
  if (!Number.isInteger(casoId) || casoId <= 0) notFound()

  const store = await cookies()
  const sesion = leerSesion({ cookies: store as any })

  if (!sesion) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="space-y-4 rounded border p-6" role="alert" data-testid="caso-aviso">
          <p className="text-sm text-red-700">
            {locale === 'en'
              ? 'Connect your wallet and sign in to edit cases.'
              : 'Conecta tu billetera e inicia sesión para editar casos.'}
          </p>
          <Link href={`/${locale}/dashboard`} className="text-sm text-blue-600 underline">
            {locale === 'en' ? 'Back to dashboard' : 'Volver al tablero'}
          </Link>
        </div>
      </main>
    )
  }

  const db = newKyselyPostgresql()
  const cargado = await cargarCasoEditor(db, casoId)
  if (!cargado) notFound()
  const prealerta = await prealertaDeCaso(db, casoId)
  if (!puedeEditarCaso(prealerta, sesion.wallet)) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="space-y-4 rounded border p-6" role="alert" data-testid="caso-aviso">
          <p className="text-sm text-red-700">
            {locale === 'en'
              ? 'This wallet cannot edit this case.'
              : 'Esta billetera no puede editar este caso.'}
          </p>
          <Link href={`/${locale}/dashboard`} className="text-sm text-blue-600 underline">
            {locale === 'en' ? 'Back to dashboard' : 'Volver al tablero'}
          </Link>
        </div>
      </main>
    )
  }

  const catalogos = await cargarCatalogosCaso(db)
  const destino = prealerta?.origin === 'documenter'
    ? `/${locale}/documenter/alerts`
    : `/${locale}/dashboard`
  const casoInicial = cargado.caso as unknown as EntradaCaso

  return (
    <main className="px-2 py-6">
      <EditorCaso
        locale={locale}
        casoId={casoId}
        prealertaId={prealerta?.id ?? null}
        casoInicial={casoInicial}
        actosIniciales={cargado.actos}
        catalogos={catalogos}
        destinoExito={destino}
      />
    </main>
  )
}
