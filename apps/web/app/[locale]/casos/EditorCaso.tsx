'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import type { EntradaCaso } from 'generated-sivel3_engine'
import type { ActoEntrada, CatalogosCaso } from '@/lib/casosEditor'

const tS = {
  en: {
    titleNew: 'New case from pre-alert',
    titleEdit: 'Edit case',
    basics: 'Basic facts',
    date: 'Date',
    time: 'Time',
    caseTitle: 'Title',
    memo: 'Description / facts',
    memoRequired: 'Describe the facts',
    location: 'Location',
    department: 'Department',
    municipality: 'Municipality',
    place: 'Place',
    principal: 'Main location',
    addLocation: 'Add location',
    victims: 'Victims',
    victimPerson: 'Person',
    victimNotes: 'Notes',
    addVictim: 'Add victim',
    collectiveVictims: 'Collective victims',
    collectiveName: 'Group name',
    approximatePeople: 'Approximate people',
    addCollective: 'Add collective victim',
    alleged: 'Alleged perpetrators',
    contexts: 'Contexts',
    tags: 'Tags',
    otherSources: 'Other sources',
    sourceName: 'Name / URL',
    sourceDate: 'Date',
    sourceAnnotation: 'Note',
    addSource: 'Add source',
    acts: 'Acts',
    category: 'Category',
    actPerson: 'Person',
    addAct: 'Add act',
    remove: 'Remove',
    save: 'Save case',
    saving: 'Saving…',
    cancel: 'Cancel',
    required: 'Required',
    invalid: 'Check the highlighted data',
    select: 'Select…',
    prefillLocation: 'Location suggested by the pre-alert',
    noLocation: 'No location selected',
    formError: 'Could not save the case',
    validationError: 'The case has validation errors',
  },
  es: {
    titleNew: 'Nuevo caso desde prealerta',
    titleEdit: 'Editar caso',
    basics: 'Datos básicos',
    date: 'Fecha',
    time: 'Hora',
    caseTitle: 'Título',
    memo: 'Descripción / hechos',
    memoRequired: 'Describe los hechos',
    location: 'Ubicación',
    department: 'Departamento',
    municipality: 'Municipio',
    place: 'Lugar',
    principal: 'Ubicación principal',
    addLocation: 'Agregar ubicación',
    victims: 'Víctimas',
    victimPerson: 'Persona',
    victimNotes: 'Anotaciones',
    addVictim: 'Agregar víctima',
    collectiveVictims: 'Víctimas colectivas',
    collectiveName: 'Nombre del grupo',
    approximatePeople: 'Personas aproximadas',
    addCollective: 'Agregar víctima colectiva',
    alleged: 'Presuntos responsables',
    contexts: 'Contextos',
    tags: 'Etiquetas',
    otherSources: 'Otras fuentes',
    sourceName: 'Nombre / URL',
    sourceDate: 'Fecha',
    sourceAnnotation: 'Anotación',
    addSource: 'Agregar fuente',
    acts: 'Actos',
    category: 'Categoría',
    actPerson: 'Persona',
    addAct: 'Agregar acto',
    remove: 'Quitar',
    save: 'Guardar caso',
    saving: 'Guardando…',
    cancel: 'Cancelar',
    required: 'Requerido',
    invalid: 'Revisa los datos marcados',
    select: 'Seleccione…',
    prefillLocation: 'Ubicación sugerida por la prealerta',
    noLocation: 'Sin ubicación seleccionada',
    formError: 'No se pudo guardar el caso',
    validationError: 'El caso tiene errores de validación',
  },
} as const

interface FilaUbicacion {
  id?: number
  paisId?: number
  departamentoId?: number | ''
  municipioId?: number | ''
  lugar?: string
  sitio?: string
  principal?: boolean
}

interface FilaVictima {
  id?: number
  personaId: number | ''
  anotaciones?: string
}

interface FilaColectiva {
  id?: number
  grupoperId?: number
  grupoNombre?: string
  personasaprox?: number | ''
}

interface FilaPresunto {
  id?: number
  presponsableId: number
}

interface FilaFuente {
  id?: number
  fecha?: string
  nombre?: string
  anotacion?: string
  tfuente?: string
}

interface FilaActo {
  id?: number
  categoriaId: number | ''
  presponsableId: number | ''
  personaId: number | ''
}

interface FilaEtiqueta {
  id?: number
  etiquetaId: number
  usuarioId?: number
  fecha?: string
  observaciones?: string | null
}

export interface EditorCasoProps {
  locale: string
  casoId?: number | null
  prealertaId?: number | null
  casoInicial: EntradaCaso
  actosIniciales: ActoEntrada[]
  catalogos: CatalogosCaso
  ubicacionSugerida?: { departamento: string; municipio: string }
  destinoExito: string
}

const etiquetasError = {
  es: {
    caso: 'Caso',
    fecha: 'Fecha',
    memo: 'Descripción',
    titulo: 'Título',
    hora: 'Hora',
    ubicaciones: 'Ubicaciones',
    victimas: 'Víctimas',
    victimasColectivas: 'Víctimas colectivas',
    presuntosResponsables: 'Presuntos responsables',
    fuentesFrecuentes: 'Fuentes frecuentes',
    otrasFuentes: 'Otras fuentes',
    combatientes: 'Combatientes',
    etiquetas: 'Etiquetas',
    actos: 'Actos',
    personaId: 'Persona',
    presponsableId: 'Presunto responsable',
    categoriaId: 'Categoría',
    departamentoId: 'Departamento',
    municipioId: 'Municipio',
    grupoperId: 'Nombre del grupo',
    etiquetaId: 'Etiqueta',
  },
  en: {
    caso: 'Case',
    fecha: 'Date',
    memo: 'Description',
    titulo: 'Title',
    hora: 'Time',
    ubicaciones: 'Locations',
    victimas: 'Victims',
    victimasColectivas: 'Collective victims',
    presuntosResponsables: 'Alleged perpetrators',
    fuentesFrecuentes: 'Frequent sources',
    otrasFuentes: 'Other sources',
    combatientes: 'Combatants',
    etiquetas: 'Tags',
    actos: 'Acts',
    personaId: 'Person',
    presponsableId: 'Alleged perpetrator',
    categoriaId: 'Category',
    departamentoId: 'Department',
    municipioId: 'Municipality',
    grupoperId: 'Group name',
    etiquetaId: 'Tag',
  },
} as const

const codigosError = {
  es: {
    requerido: 'es obligatorio',
    invalida: 'no tiene un formato válido',
    invalido: 'no es válido',
    futuro: 'no puede ser una fecha futura',
    largo: 'es demasiado largo',
    duplicado: 'está duplicado',
    no_encontrado: 'no existe',
  },
  en: {
    requerido: 'is required',
    invalida: 'is invalid',
    invalido: 'is invalid',
    futuro: 'cannot be in the future',
    largo: 'is too long',
    duplicado: 'is duplicated',
    no_encontrado: 'not found',
  },
} as const

function normalizarErrores(errores: any, locale: string): string[] {
  if (!errores || typeof errores !== 'object') return []
  const idioma = locale === 'en' ? 'en' : 'es'
  const campo = (nombre: string) =>
    (etiquetasError[idioma] as Record<string, string>)[nombre] ?? nombre
  const codigo = (valor: unknown) => {
    const clave = String(valor)
    return (codigosError[idioma] as Record<string, string>)[clave] ?? clave
  }
  const mensajeCampo = (nombre: string, valor: unknown) =>
    `${campo(nombre)}: ${codigo(valor)}`
  const mensajes: string[] = []
  if (errores.caso && typeof errores.caso === 'object') {
    for (const [nombre, valor] of Object.entries(errores.caso)) {
      mensajes.push(mensajeCampo(nombre, valor))
    }
  }
  for (const grupo of [
    'victimas',
    'victimasColectivas',
    'presuntosResponsables',
    'fuentesFrecuentes',
    'otrasFuentes',
    'combatientes',
    'ubicaciones',
    'etiquetas',
    'actos',
  ]) {
    const lista = errores[grupo]
    if (!Array.isArray(lista)) continue
    for (const item of lista) {
      const indice = item?.indice
      const detalles = item?.errores ?? {}
      const prefijo =
        typeof indice === 'number' && indice >= 0
          ? `${campo(grupo)} #${indice + 1}`
          : campo(grupo)
      for (const [nombre, valor] of Object.entries(detalles)) {
        mensajes.push(`${prefijo} — ${mensajeCampo(nombre, valor)}`)
      }
    }
  }
  return mensajes
}

export default function EditorCaso({
  locale,
  casoId,
  prealertaId,
  casoInicial,
  actosIniciales,
  catalogos,
  ubicacionSugerida,
  destinoExito,
}: EditorCasoProps) {
  const router = useRouter()
  const t = (k: keyof typeof tS.en) =>
    (tS[(locale as keyof typeof tS) || 'es']?.[k] ?? tS.es[k]) as string

  const [fecha, setFecha] = useState(casoInicial.fecha || new Date().toISOString().slice(0, 10))
  const [hora, setHora] = useState(casoInicial.hora ?? '')
  const [titulo, setTitulo] = useState(casoInicial.titulo ?? '')
  const [memo, setMemo] = useState(casoInicial.memo ?? '')

  const [ubicaciones, setUbicaciones] = useState<FilaUbicacion[]>(() =>
    (casoInicial.ubicaciones ?? []).map((u: any) => ({
      id: u.id,
      paisId: u.paisId ?? undefined,
      departamentoId: u.departamentoId ?? '',
      municipioId: u.municipioId ?? '',
      lugar: u.lugar ?? '',
      sitio: u.sitio ?? '',
      principal: Boolean(u.principal),
    })),
  )
  const [victimas, setVictimas] = useState<FilaVictima[]>(() =>
    (casoInicial.victimas ?? []).map((v: any) => ({
      id: v.id,
      personaId: v.personaId ?? '',
      anotaciones: v.anotaciones ?? '',
    })),
  )
  const [colectivas, setColectivas] = useState<FilaColectiva[]>(() =>
    (casoInicial.victimasColectivas ?? []).map((v: any) => ({
      id: v.id,
      grupoperId: v.grupoperId,
      grupoNombre: v.grupoNombre ?? '',
      personasaprox: v.personasaprox ?? '',
    })),
  )
  const [presuntos, setPresuntos] = useState<FilaPresunto[]>(() =>
    (casoInicial.presuntosResponsables ?? []).map((p: any) => ({
      id: p.id,
      presponsableId: Number(p.presponsableId),
    })),
  )
  const [contextos, setContextos] = useState<number[]>(() =>
    (casoInicial.contextos ?? []).map(Number),
  )
  const [etiquetas, setEtiquetas] = useState<FilaEtiqueta[]>(() =>
    (casoInicial.etiquetas ?? []).map((e: any) => ({
      id: e.id,
      etiquetaId: Number(e.etiquetaId),
      usuarioId: e.usuarioId,
      fecha: e.fecha,
      observaciones: e.observaciones,
    })),
  )
  const [otrasFuentes, setOtrasFuentes] = useState<FilaFuente[]>(() =>
    (casoInicial.otrasFuentes ?? []).map((f: any) => ({
      id: f.id,
      fecha: f.fecha ?? fecha,
      nombre: f.nombre ?? '',
      anotacion: f.anotacion ?? '',
      tfuente: f.tfuente ?? 'Indirecta',
    })),
  )
  const [actos, setActos] = useState<FilaActo[]>(() =>
    (actosIniciales ?? []).map((a) => ({
      id: a.id,
      categoriaId: a.categoriaId,
      presponsableId: a.presponsableId,
      personaId: a.personaId,
    })),
  )
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [errores, setErrores] = useState<string[]>([])

  const municipiosDe = useMemo(() => {
    const porDepto = new Map<number, Array<{ id: number; nombre: string }>>()
    for (const m of catalogos.municipios) {
      if (!m.departamentoId) continue
      const lista = porDepto.get(m.departamentoId) ?? []
      lista.push({ id: m.id, nombre: m.nombre })
      porDepto.set(m.departamentoId, lista)
    }
    return porDepto
  }, [catalogos.municipios])

  const cambiarUbicacion = (indice: number, cambios: Partial<FilaUbicacion>) => {
    setUbicaciones((lista) =>
      lista.map((fila, i) => {
        if (i !== indice) return fila
        const nueva = { ...fila, ...cambios }
        if (cambios.departamentoId !== undefined) {
          const depto = catalogos.departamentos.find(
            (d) => d.id === Number(cambios.departamentoId),
          )
          nueva.paisId = depto?.paisId ?? fila.paisId
          nueva.municipioId = ''
        }
        return nueva
      }),
    )
  }

  const agregarUbicacion = () => {
    const sugerida =
      ubicaciones.length === 0 && ubicacionSugerida
        ? catalogos.departamentos.find(
            (d) =>
              d.nombre.toUpperCase() ===
              (ubicacionSugerida.departamento || '').toUpperCase(),
          )
        : undefined
    setUbicaciones((lista) => [
      ...lista,
      {
        paisId: sugerida?.paisId,
        departamentoId: sugerida?.id ?? '',
        municipioId: '',
        lugar: '',
        sitio: '',
        principal: lista.length === 0,
      },
    ])
  }

  const seleccionarPresunto = (id: number, activo: boolean) => {
    setPresuntos((lista) => {
      if (activo) {
        if (lista.some((p) => p.presponsableId === id)) return lista
        return [...lista, { presponsableId: id }]
      }
      return lista.filter((p) => p.presponsableId !== id)
    })
  }

  const seleccionarEtiqueta = (id: number, activo: boolean) => {
    setEtiquetas((lista) => {
      if (activo) {
        if (lista.some((e) => e.etiquetaId === id)) return lista
        return [...lista, { etiquetaId: id }]
      }
      return lista.filter((e) => e.etiquetaId !== id)
    })
  }

  const construirCaso = (): EntradaCaso => {
    const ubicacionesLimpia = ubicaciones
      .filter((u) => u.departamentoId || u.municipioId || u.lugar)
      .map((u) => {
        const depto = catalogos.departamentos.find(
          (d) => d.id === Number(u.departamentoId),
        )
        return {
          ...(u.id ? { id: u.id } : {}),
          paisId: u.paisId ?? depto?.paisId ?? 170,
          departamentoId: u.departamentoId ? Number(u.departamentoId) : null,
          municipioId: u.municipioId ? Number(u.municipioId) : null,
          lugar: (u.lugar ?? '').trim() || null,
          sitio: (u.sitio ?? '').trim() || null,
          tsitioId: 1,
          principal: Boolean(u.principal),
        }
      })
    const victimasLimpia = victimas
      .filter((v) => v.personaId)
      .map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        personaId: Number(v.personaId),
        ...(v.anotaciones ? { anotaciones: v.anotaciones } : {}),
      }))
    const colectivasLimpia = colectivas
      .filter((v) => (v.grupoNombre ?? '').trim() !== '' || v.grupoperId)
      .map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        ...(v.grupoperId ? { grupoperId: v.grupoperId } : {}),
        grupoNombre: (v.grupoNombre ?? '').trim() || null,
        personasaprox:
          v.personasaprox === '' || v.personasaprox === undefined
            ? null
            : Number(v.personasaprox),
      }))
    const fuentesLimpia = otrasFuentes
      .filter((f) => (f.nombre ?? '').trim() !== '')
      .map((f) => ({
        ...(f.id ? { id: f.id } : {}),
        fecha: f.fecha || fecha,
        nombre: (f.nombre ?? '').trim(),
        anotacion: (f.anotacion ?? '').trim() || null,
        tfuente: f.tfuente ?? 'Indirecta',
      }))
    const etiquetasLimpia = etiquetas.map((e) =>
      e.id
        ? {
            id: e.id,
            etiquetaId: e.etiquetaId,
            ...(e.usuarioId ? { usuarioId: e.usuarioId } : {}),
            ...(e.fecha ? { fecha: e.fecha } : {}),
            ...(e.observaciones !== undefined ? { observaciones: e.observaciones } : {}),
          }
        : { etiquetaId: e.etiquetaId },
    )
    return {
      ...casoInicial,
      fecha,
      hora: hora.trim() || null,
      titulo: titulo.trim() || null,
      memo,
      ubicaciones: ubicacionesLimpia,
      victimas: victimasLimpia,
      victimasColectivas: colectivasLimpia,
      presuntosResponsables: presuntos.map((p) => ({
        ...(p.id ? { id: p.id } : {}),
        presponsableId: p.presponsableId,
        tipo: 0,
      })),
      contextos,
      etiquetas: etiquetasLimpia,
      otrasFuentes: fuentesLimpia,
    }
  }

  const guardar = async (event: React.FormEvent) => {
    event.preventDefault()
    setGuardando(true)
    setError('')
    setErrores([])
    try {
      const caso = construirCaso()
      const actosLimpios = actos
        .filter((a) => a.categoriaId && a.presponsableId && a.personaId)
        .map((a) => ({
          ...(a.id ? { id: a.id } : {}),
          categoriaId: Number(a.categoriaId),
          presponsableId: Number(a.presponsableId),
          personaId: Number(a.personaId),
        }))
      const respuesta = await fetch(casoId ? `/api/casos/${casoId}` : '/api/casos', {
        method: casoId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          prealertaId,
          caso,
          actos: actosLimpios,
        }),
      })
      const datos = await respuesta.json().catch(() => ({}))
      if (!respuesta.ok) {
        if (respuesta.status === 422) {
          setError(t('validationError'))
          setErrores(normalizarErrores(datos.errores, locale))
        } else {
          setError(datos.error || t('formError'))
        }
        return
      }
      router.push(destinoExito)
      router.refresh()
    } catch {
      setError(t('formError'))
    } finally {
      setGuardando(false)
    }
  }

  const seleccionadosPresuntos = new Set(presuntos.map((p) => p.presponsableId))
  const seleccionadosEtiquetas = new Set(etiquetas.map((e) => e.etiquetaId))

  return (
    <form onSubmit={guardar} className="mx-auto max-w-4xl space-y-6 p-4 pb-16" data-testid="editor-caso">
      <h1 className="text-2xl font-semibold">
        {casoId ? t('titleEdit') : t('titleNew')}
      </h1>
      {error && (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          <p>{error}</p>
          {errores.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs">
              {errores.map((mensaje, i) => (
                <li key={i}>{mensaje}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <section className="space-y-3 rounded border p-4">
        <h2 className="text-lg font-medium">{t('basics')}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-medium">
            {t('date')} *
            <input
              type="date"
              required
              max={new Date().toISOString().slice(0, 10)}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="mt-1 w-full rounded border px-2 py-1"
              data-testid="caso-fecha"
            />
          </label>
          <label className="text-sm font-medium">
            {t('time')}
            <input
              type="text"
              maxLength={10}
              value={hora}
              onChange={(e) => setHora(e.target.value)}
              className="mt-1 w-full rounded border px-2 py-1"
              data-testid="caso-hora"
            />
          </label>
          <label className="text-sm font-medium">
            {t('caseTitle')}
            <input
              type="text"
              maxLength={50}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className="mt-1 w-full rounded border px-2 py-1"
              data-testid="caso-titulo"
            />
          </label>
        </div>
        <label className="block text-sm font-medium">
          {t('memo')} *
          <textarea
            required
            rows={8}
            value={memo}
            placeholder={t('memoRequired')}
            onChange={(e) => setMemo(e.target.value)}
            className="mt-1 w-full rounded border px-2 py-1"
            data-testid="caso-memo"
          />
        </label>
      </section>

      <section className="space-y-3 rounded border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">{t('location')}</h2>
          <button type="button" onClick={agregarUbicacion} className="rounded border px-3 py-1 text-sm" data-testid="caso-ubicacion-agregar">
            {t('addLocation')}
          </button>
        </div>
        {ubicacionSugerida?.departamento && (
          <p className="text-xs text-gray-600">
            {t('prefillLocation')}: {ubicacionSugerida.departamento}
            {ubicacionSugerida.municipio ? ` / ${ubicacionSugerida.municipio}` : ''}
          </p>
        )}
        {ubicaciones.length === 0 && <p className="text-sm text-gray-500">{t('noLocation')}</p>}
        {ubicaciones.map((fila, i) => (
          <div key={i} className="grid gap-2 rounded border p-3 sm:grid-cols-4" data-testid={`caso-ubicacion-${i}`}>
            <label className="text-xs font-medium">
              {t('department')}
              <select
                value={fila.departamentoId ?? ''}
                onChange={(e) => cambiarUbicacion(i, { departamentoId: e.target.value ? Number(e.target.value) : '' })}
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                data-testid={`caso-ubicacion-departamento-${i}`}
              >
                <option value="">{t('select')}</option>
                {catalogos.departamentos.map((d) => (
                  <option key={d.id} value={d.id}>{d.nombre}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              {t('municipality')}
              <select
                value={fila.municipioId ?? ''}
                onChange={(e) => cambiarUbicacion(i, { municipioId: e.target.value ? Number(e.target.value) : '' })}
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                data-testid={`caso-ubicacion-municipio-${i}`}
              >
                <option value="">{t('select')}</option>
                {(municipiosDe.get(Number(fila.departamentoId)) ?? []).map((m) => (
                  <option key={m.id} value={m.id}>{m.nombre}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              {t('place')}
              <input
                type="text"
                value={fila.lugar ?? ''}
                onChange={(e) => cambiarUbicacion(i, { lugar: e.target.value })}
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                data-testid={`caso-ubicacion-lugar-${i}`}
              />
            </label>
            <div className="flex items-end gap-2">
              <label className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(fila.principal)}
                  onChange={(e) => cambiarUbicacion(i, { principal: e.target.checked })}
                />
                {t('principal')}
              </label>
              <button type="button" onClick={() => setUbicaciones((l) => l.filter((_, j) => j !== i))} className="text-xs text-red-600">
                {t('remove')}
              </button>
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">{t('victims')}</h2>
          <button type="button" onClick={() => setVictimas((l) => [...l, { personaId: '' }])} className="rounded border px-3 py-1 text-sm" data-testid="caso-victima-agregar">
            {t('addVictim')}
          </button>
        </div>
        {victimas.map((fila, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-3" data-testid={`caso-victima-${i}`}>
            <label className="text-xs font-medium sm:col-span-2">
              {t('victimPerson')}
              <select
                value={fila.personaId}
                onChange={(e) =>
                  setVictimas((l) =>
                    l.map((row, j) => (j === i ? { ...row, personaId: e.target.value ? Number(e.target.value) : '' } : row)),
                  )
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                data-testid={`caso-victima-persona-${i}`}
              >
                <option value="">{t('select')}</option>
                {catalogos.personas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}{p.documento ? ` — ${p.documento}` : ''}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              {t('victimNotes')}
              <input
                type="text"
                value={fila.anotaciones ?? ''}
                onChange={(e) =>
                  setVictimas((l) => l.map((row, j) => (j === i ? { ...row, anotaciones: e.target.value } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
              />
            </label>
            <button type="button" onClick={() => setVictimas((l) => l.filter((_, j) => j !== i))} className="justify-self-start text-xs text-red-600">
              {t('remove')}
            </button>
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">{t('collectiveVictims')}</h2>
          <button type="button" onClick={() => setColectivas((l) => [...l, { grupoNombre: '', personasaprox: '' }])} className="rounded border px-3 py-1 text-sm">
            {t('addCollective')}
          </button>
        </div>
        {colectivas.map((fila, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs font-medium">
              {t('collectiveName')}
              <input
                type="text"
                value={fila.grupoNombre ?? ''}
                onChange={(e) =>
                  setColectivas((l) => l.map((row, j) => (j === i ? { ...row, grupoNombre: e.target.value } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
              />
            </label>
            <label className="text-xs font-medium">
              {t('approximatePeople')}
              <input
                type="number"
                min={0}
                value={fila.personasaprox ?? ''}
                onChange={(e) =>
                  setColectivas((l) =>
                    l.map((row, j) =>
                      j === i
                        ? { ...row, personasaprox: e.target.value === '' ? '' : Number(e.target.value) }
                        : row,
                    ),
                  )
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
              />
            </label>
            <button type="button" onClick={() => setColectivas((l) => l.filter((_, j) => j !== i))} className="justify-self-start text-xs text-red-600">
              {t('remove')}
            </button>
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded border p-4">
        <h2 className="text-lg font-medium">{t('alleged')}</h2>
        <div className="max-h-48 space-y-1 overflow-y-auto rounded border p-2 text-sm" data-testid="caso-presuntos">
          {catalogos.presponsables.map((p) => (
            <label key={p.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={seleccionadosPresuntos.has(p.id)}
                onChange={(e) => seleccionarPresunto(p.id, e.target.checked)}
              />
              {p.nombre}
            </label>
          ))}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded border p-4">
          <h2 className="text-lg font-medium">{t('contexts')}</h2>
          <select
            multiple
            value={contextos.map(String)}
            onChange={(e) =>
              setContextos(Array.from(e.target.selectedOptions).map((o) => Number(o.value)))
            }
            className="h-32 w-full rounded border px-2 py-1 text-sm"
            data-testid="caso-contextos"
          >
            {catalogos.contextos.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2 rounded border p-4">
          <h2 className="text-lg font-medium">{t('tags')}</h2>
          <div className="max-h-32 space-y-1 overflow-y-auto rounded border p-2 text-sm">
            {catalogos.etiquetas.map((et) => (
              <label key={et.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={seleccionadosEtiquetas.has(et.id)}
                  onChange={(e) => seleccionarEtiqueta(et.id, e.target.checked)}
                />
                {et.nombre}
              </label>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">{t('otherSources')}</h2>
          <button type="button" onClick={() => setOtrasFuentes((l) => [...l, { fecha, nombre: '', anotacion: '' }])} className="rounded border px-3 py-1 text-sm">
            {t('addSource')}
          </button>
        </div>
        {otrasFuentes.map((fila, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-4" data-testid={`caso-fuente-${i}`}>
            <label className="text-xs font-medium sm:col-span-2">
              {t('sourceName')}
              <input
                type="text"
                maxLength={500}
                value={fila.nombre ?? ''}
                onChange={(e) =>
                  setOtrasFuentes((l) => l.map((row, j) => (j === i ? { ...row, nombre: e.target.value } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
              />
            </label>
            <label className="text-xs font-medium">
              {t('sourceDate')}
              <input
                type="date"
                value={fila.fecha ?? fecha}
                onChange={(e) =>
                  setOtrasFuentes((l) => l.map((row, j) => (j === i ? { ...row, fecha: e.target.value } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
              />
            </label>
            <label className="text-xs font-medium">
              {t('sourceAnnotation')}
              <input
                type="text"
                maxLength={1024}
                value={fila.anotacion ?? ''}
                onChange={(e) =>
                  setOtrasFuentes((l) => l.map((row, j) => (j === i ? { ...row, anotacion: e.target.value } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
              />
            </label>
            <button type="button" onClick={() => setOtrasFuentes((l) => l.filter((_, j) => j !== i))} className="justify-self-start text-xs text-red-600">
              {t('remove')}
            </button>
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">{t('acts')}</h2>
          <button type="button" onClick={() => setActos((l) => [...l, { categoriaId: '', presponsableId: '', personaId: '' }])} className="rounded border px-3 py-1 text-sm" data-testid="caso-acto-agregar">
            {t('addAct')}
          </button>
        </div>
        {actos.map((fila, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-4" data-testid={`caso-acto-${i}`}>
            <label className="text-xs font-medium">
              {t('category')}
              <select
                value={fila.categoriaId}
                onChange={(e) =>
                  setActos((l) => l.map((row, j) => (j === i ? { ...row, categoriaId: e.target.value ? Number(e.target.value) : '' } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                data-testid={`caso-acto-categoria-${i}`}
              >
                <option value="">{t('select')}</option>
                {catalogos.categorias.map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              {t('alleged')}
              <select
                value={fila.presponsableId}
                onChange={(e) =>
                  setActos((l) => l.map((row, j) => (j === i ? { ...row, presponsableId: e.target.value ? Number(e.target.value) : '' } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                data-testid={`caso-acto-presponsable-${i}`}
              >
                <option value="">{t('select')}</option>
                {catalogos.presponsables.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              {t('actPerson')}
              <select
                value={fila.personaId}
                onChange={(e) =>
                  setActos((l) => l.map((row, j) => (j === i ? { ...row, personaId: e.target.value ? Number(e.target.value) : '' } : row)))
                }
                className="mt-1 w-full rounded border px-2 py-1 text-sm"
                data-testid={`caso-acto-persona-${i}`}
              >
                <option value="">{t('select')}</option>
                {catalogos.personas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => setActos((l) => l.filter((_, j) => j !== i))} className="justify-self-start text-xs text-red-600">
              {t('remove')}
            </button>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={guardando}
          className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          data-testid="caso-guardar"
        >
          {guardando ? t('saving') : t('save')}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded border px-4 py-2 text-sm"
        >
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
