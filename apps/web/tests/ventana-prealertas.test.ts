import { describe, expect, it } from 'vitest'

import { liberarBorradoresVencidos } from '@/lib/ventanaPrealerta'

function dbFalso(filas: bigint) {
  const capturado: { set?: any; condiciones: string[] } = { condiciones: [] }
  const db: any = {
    updateTable: (tabla: string) => {
      capturado.condiciones.push(`tabla:${tabla}`)
      return {
        set: (valores: any) => {
          capturado.set = valores
          return {
            where: () => ({
              where: (condicion: any) => ({
                executeTakeFirst: async () => ({ numUpdatedRows: filas }),
              }),
            }),
          }
        },
      }
    },
  }
  return { db, capturado }
}

describe('ventana exclusiva de la propuesta de ciudadano (R-#72)', () => {
  it('pasa a pending los borradores vencidos y cuenta cuántos cambió', async () => {
    const { db, capturado } = dbFalso(2n)
    expect(await liberarBorradoresVencidos(db)).toBe(2)
    expect(capturado.set).toMatchObject({ status: 'pending' })
    expect(capturado.condiciones[0]).toBe('tabla:pre_alert')
  })

  it('sin borradores vencidos devuelve 0', async () => {
    const { db } = dbFalso(0n)
    expect(await liberarBorradoresVencidos(db)).toBe(0)
  })
})
