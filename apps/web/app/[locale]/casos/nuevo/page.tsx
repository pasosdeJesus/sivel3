import { cookies } from 'next/headers'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import {
  cargarCatalogosCaso,
  comoPrealertaEditor,
  evaluarAccesoPrealerta,
  prefillDesdePrealerta,
} from '@/lib/casosEditor'
import { leerSesion } from '@/lib/sesion'

import EditorCaso from '../EditorCaso'

export const dynamic = 'force-dynamic'

function mensaje(idioma: string, clave: 'noSession' | 'noAccess' | 'notFound') {
  const textos = {
    es: {
      noSession: 'Conecta tu billetera e inicia sesión para editar casos.',
      noAccess: 'Esta billetera no puede editar esta prealerta.',
      notFound: 'La prealerta no existe o ya no está disponible.',
    },
    en: {
      noSession: 'Connect your wallet and sign in to edit cases.',
      noAccess: 'This wallet cannot edit this pre-alert.',
      notFound: 'The pre-alert does not exist or is no longer available.',
    },
  }
  return textos[idioma === 'en' ? 'en' : 'es'][clave]
}

export default async function NuevoCasoPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ prealerta?: string | string[] }>
}) {
  const { locale } = await params
  const sp = await searchParams
  const crudo = Array.isArray(sp.prealerta) ? sp.prealerta[0] : sp.prealerta
  const prealertaId = crudo ? Number(crudo) : NaN

  const store = await cookies()
  const sesion = leerSesion({ cookies: store as any })

  const aviso = (clave: 'noSession' | 'noAccess' | 'notFound', status = 403) => (
    <main className="mx-auto max-w-xl px-4 py-12">
      <div className="space-y-4 rounded border p-6" role="alert" data-testid="caso-aviso">
        <p className="text-sm text-red-700">{mensaje(locale, clave)}</p>
        <Link href={`/${locale}/dashboard`} className="text-sm text-blue-600 underline">
          {locale === 'en' ? 'Back to dashboard' : 'Volver al tablero'}
        </Link>
      </div>
    </main>
  )

  if (!sesion) return aviso('noSession', 401)
  if (!Number.isInteger(prealertaId) || prealertaId <= 0) {
    return aviso('notFound', 404)
  }

  const db = newKyselyPostgresql()
  const fila = await db
    .selectFrom('pre_alert')
    .selectAll()
    .where('id', '=', prealertaId)
    .executeTakeFirst()
  if (!fila) {
    notFound()
  }
  const prealerta = comoPrealertaEditor(fila)
  const acceso = evaluarAccesoPrealerta(prealerta, sesion.wallet)
  if (!acceso.ok) {
    if (acceso.status === 404) notFound()
    return aviso('noAccess', acceso.status)
  }
  if (acceso.yaCreado && prealerta.caso_id) {
    redirect(`/${locale}/casos/${prealerta.caso_id}/editar`)
  }

  const catalogos = await cargarCatalogosCaso(db)
  const prefill = prefillDesdePrealerta(prealerta, catalogos)
  const destino = acceso.modo === 'documenter'
    ? `/${locale}/documenter/alerts`
    : `/${locale}/dashboard`

  return (
    <main className="px-2 py-6">
      <EditorCaso
        locale={locale}
        prealertaId={prealertaId}
        casoInicial={prefill.caso}
        actosIniciales={prefill.actos}
        catalogos={catalogos}
        ubicacionSugerida={prefill.ubicacionSugerida}
        destinoExito={destino}
      />
    </main>
  )
}
