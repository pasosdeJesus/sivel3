// Registro de nonces de SIWE ya consumidos (https://gitlab.com/pasosdeJesus/m/-/work_items/82).
//
// Vive fuera de la ruta porque un `route.ts` de Next sólo puede exportar manejadores HTTP y
// constantes de ruta: cualquier otro export rompe el chequeo de tipos generado en `.next`.
// El nonce en sí viaja **firmado** (`auth/cookie`), así que se verifica en cualquier instancia;
// este registro es el que impide reutilizar el mismo dentro de la misma.
import { MemoryNonceStore } from '@pasosdejesus/m/auth/action'

/** Vida del nonce firmado que se entrega al navegador. */
export const VENTANA_NONCE_S = 5 * 60

export const noncesUsados = new MemoryNonceStore()

/** Sólo para pruebas: olvida los nonces ya usados. */
export function olvidarNoncesDeSesion(): void {
  noncesUsados.clear()
}
