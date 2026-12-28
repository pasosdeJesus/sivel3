/**
 * Catálogos de `sivel2` en el registro de tablas básicas de `msip` (R-#80).
 *
 * Traducción de `Sivel2Gen::Ability::BASICAS_PROPIAS`
 * (`sivel2_gen-2.2/app/models/sivel2_gen/ability.rb:33`) menos los que el legado
 * excluye de administración: `filiacion`, `frontera`, `iglesia`, `intervalo`,
 * `organizacion`, `pconsolidado`, `region`, `sectorsocial` y `vinculoestado`
 * quedan como datos de seed (`db/seed.sql`), no como catálogos editables.
 *
 * Los nombres son los plurales del legado (`app/controllers/sivel2_gen/admin/*`),
 * porque `mr519_gen_campo.tablabasica` los guarda tal cual. Las etiquetas salen
 * de `sivel2_gen-2.2/config/locales/es.yml`.
 *
 * El tipo es estructural y local a propósito: el motor describe sus tablas sin
 * importar `msip`, y el host hace `registrarTablasBasicas(BASICAS_SIVEL2)`.
 *
 * https://gitlab.com/pasosdeJesus/si-jrscol2/-/work_items/16
 */

export type TipoCampoCatalogo =
  | 'texto'
  | 'texto-largo'
  | 'fecha'
  | 'entero'
  | 'decimal'
  | 'booleano'
  | 'opciones'
  | 'basica'

export interface CampoCatalogo {
  nombre: string
  etiqueta: string
  tipo: TipoCampoCatalogo
  requerido?: boolean
  max?: number
  /** Para `tipo: 'basica'`: `nombre` del catálogo relacionado. */
  tabla?: string
  /** Para `tipo: 'opciones'`: los valores admitidos (p. ej. `I`, `C`, `O`). */
  opciones?: ReadonlyArray<{ valor: string; etiqueta: string }>
}

export interface TablaBasicaCatalogo {
  /** Nombre legado en plural (URL del admin y `tablabasica`). */
  nombre: string
  /** Tabla física. */
  tabla: string
  etiqueta: string
  etiquetaPlural: string
  columnas: string[]
  campos: CampoCatalogo[]
  orden?: string
  idNoAuto?: boolean
  /** Tipo del id cuando no es de secuencia (`texto` para `tviolencia`). */
  idTipo?: 'entero' | 'texto'
  eliminable?: boolean
  filtros?: string[]
}

const FECHAS: CampoCatalogo[] = [
  { nombre: 'fechacreacion', etiqueta: 'Fecha de creación', tipo: 'fecha', requerido: true },
  { nombre: 'fechadeshabilitacion', etiqueta: 'Fecha de deshabilitación', tipo: 'fecha' },
]

function catalogo(
  tabla: string,
  nombre: string,
  etiqueta: string,
  etiquetaPlural: string,
  extras: CampoCatalogo[] = [],
  opciones: Partial<TablaBasicaCatalogo> = {},
): TablaBasicaCatalogo {
  const campos: CampoCatalogo[] = [
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true, max: 500 },
    ...extras,
    { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'texto-largo', max: 5000 },
    ...FECHAS,
  ]
  return {
    nombre,
    tabla,
    etiqueta,
    etiquetaPlural,
    columnas: ['id', ...campos.map((campo) => campo.nombre)],
    campos,
    ...opciones,
  }
}

/**
 * Los 14 catálogos que el legado administra (13 de `BASICAS_PROPIAS` y
 * `tviolencias`, que el registro puede listar y crear aunque su id sea
 * `character(1)`; editarlo espera la ampliación del registro en `m`, REQ/16 C0).
 */
export const BASICAS_SIVEL2: readonly TablaBasicaCatalogo[] = [
  catalogo('sivel2_gen_actividadoficio', 'actividadoficios', 'Actividad u oficio', 'Actividades y oficios'),
  catalogo('sivel2_gen_antecedente', 'antecedentes', 'Antecedente', 'Antecedentes'),
  catalogo(
    'sivel2_gen_categoria',
    'categorias',
    'Categoría',
    'Categorías',
    [
      { nombre: 'supracategoria_id', etiqueta: 'Supracategoría', tipo: 'basica', tabla: 'supracategorias' },
      {
        nombre: 'tipocat',
        etiqueta: 'Tipo',
        tipo: 'opciones',
        opciones: [
          { valor: 'I', etiqueta: 'Individual' },
          { valor: 'C', etiqueta: 'Colectiva' },
          { valor: 'O', etiqueta: 'Otra' },
        ],
      },
    ],
    { filtros: ['supracategoria_id'] },
  ),
  catalogo('sivel2_gen_contexto', 'contextos', 'Contexto', 'Contextos'),
  catalogo('sivel2_gen_contextovictima', 'contextosvictima', 'Contexto de la víctima', 'Contextos de las víctimas', [], {
    orden: 'nombre',
  }),
  catalogo('sivel2_gen_escolaridad', 'escolaridades', 'Nivel de escolaridad', 'Niveles de escolaridad'),
  catalogo('sivel2_gen_estadocivil', 'estadosciviles', 'Estado civil', 'Estados civiles'),
  catalogo('sivel2_gen_maternidad', 'maternidades', 'Maternidad', 'Maternidades'),
  catalogo('sivel2_gen_presponsable', 'presponsables', 'Presunto responsable', 'Presuntos responsables', [
    { nombre: 'papa_id', etiqueta: 'Depende de', tipo: 'basica', tabla: 'presponsables' },
  ]),
  catalogo('sivel2_gen_profesion', 'profesiones', 'Profesión', 'Profesiones'),
  catalogo('sivel2_gen_rangoedad', 'rangosedad', 'Rango de edad', 'Rangos de edad', [
    { nombre: 'limiteinferior', etiqueta: 'Límite inferior', tipo: 'entero', requerido: true },
    { nombre: 'limitesuperior', etiqueta: 'Límite superior', tipo: 'entero', requerido: true },
  ]),
  catalogo('sivel2_gen_resagresion', 'resagresiones', 'Resultado de acción bélica', 'Resultados de acciones bélicas'),
  catalogo('sivel2_gen_supracategoria', 'supracategorias', 'Supracategoría', 'Supracategorías', [
    { nombre: 'codigo', etiqueta: 'Código', tipo: 'entero' },
    { nombre: 'tviolencia_id', etiqueta: 'Tipo de violencia', tipo: 'basica', tabla: 'tviolencias', requerido: true },
  ]),
  catalogo(
    'sivel2_gen_tviolencia',
    'tviolencias',
    'Tipo de violencia',
    'Tipos de violencia',
    [{ nombre: 'nomcorto', etiqueta: 'Nombre corto', tipo: 'texto', requerido: true, max: 10 }],
    { orden: 'id', idNoAuto: true, idTipo: 'texto' },
  ),
]
