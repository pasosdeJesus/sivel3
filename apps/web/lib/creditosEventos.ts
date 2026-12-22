// Aviso al encabezado de que el saldo de créditos pudo cambiar (VISION.md §5, R-#17).
//
// Un evento de ventana desacopla a quien cobra (detalle de caso, filtro, compra de una
// prealerta, exportación) de quien muestra el saldo (`useCreditos`): así el número del
// encabezado baja en cuanto la operación responde, sin recargar la página.
export const EVENTO_CREDITOS = 'sivel3:creditos'

export function avisarCreditos(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EVENTO_CREDITOS))
  }
}

export function alCambiarCreditos(escuchar: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(EVENTO_CREDITOS, escuchar)
  return () => window.removeEventListener(EVENTO_CREDITOS, escuchar)
}

/** Avisa que el saldo fue consultado y pudieron crearse notificaciones de créditos. */
export const EVENTO_NOTIFICACIONES = 'sivel3:notificaciones'

export function avisarNotificaciones(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EVENTO_NOTIFICACIONES))
  }
}

export function alCambiarNotificaciones(escuchar: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(EVENTO_NOTIFICACIONES, escuchar)
  return () => window.removeEventListener(EVENTO_NOTIFICACIONES, escuchar)
}
