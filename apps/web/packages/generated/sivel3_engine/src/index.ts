/**
 * API pública del motor `sivel3_engine` (casos de violencia, traducción de
 * `sivel2_gen`).
 *
 * Bloque A: esquema y tipos Kysely de las 61 tablas `sivel2_gen_*`. Las
 * consultas y la API de casos llegan en el bloque B de
 * https://gitlab.com/pasosdeJesus/si-jrscol2/-/work_items/5
 */
export * from './model.js'
export {
  actualizarCaso,
  casoPorId,
  crearCaso,
  contarCasos,
  eliminarCaso,
  listarCasos,
  listarCasos1612,
  normalizarFiltrosCasos,
  validarCaso,
  type Caso,
  type CasoEtiqueta,
  type DatosPersonaCaso,
  type GuardarPersonasCaso,
  type OpcionesGuardarCaso,
  type CasoPresponsable,
  type EntradaCaso,
  type EntradaCasoEtiqueta,
  type EntradaCasoPresponsable,
  type EntradaVictima,
  type EntradaVictimaColectiva,
  type ErroresCaso,
  type FiltrosCasos,
  type OrdenCasos,
  type PresentacionCasos,
  type ResultadoCaso,
  type ResumenCaso,
  type ResumenCaso1612,
  type Victima,
  type VictimaColectiva,
} from './casos.js'
