import { describe, expect, it, vi } from 'vitest'

import {
  anonimizacionVigente,
  personasAnonimizadas,
  revocarAnonimizacionVictima,
  solicitarAnonimizacionVictima,
} from '@/lib/victimas'

const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'

function dbAnonimizacion() {
  const filas = new Map<number, any>()
  const db: any = {
    insertInto: () => {
      let valores: any
      const b: any = {
        values: (v: any) => {
          valores = v
          return b
        },
        onConflict: (cb: any) => {
          const oc: any = {
            column: () => oc,
            doUpdateSet: (v: any) => {
              valores = { ...valores, ...v }
              return oc
            },
          }
          cb(oc)
          return b
        },
        execute: async () => {
          filas.set(valores.person_id, { ...(filas.get(valores.person_id) ?? {}), ...valores })
        },
      }
      return b
    },
    selectFrom: () => {
      let filtro: number | number[] | null = null
      const b: any = {
        select: () => b,
        selectAll: () => b,
        where: (_col: string, _op: string, valor: any) => {
          filtro = valor
          return b
        },
        executeTakeFirst: async () => {
          const fila = typeof filtro === 'number' ? filas.get(filtro) : undefined
          return fila ? { ...fila } : undefined
        },
        execute: async () => {
          if (Array.isArray(filtro)) {
            return filtro.map((id) => filas.get(id)).filter(Boolean).map((f) => ({ ...f }))
          }
          return [...filas.values()].map((f) => ({ ...f }))
        },
      }
      return b
    },
    updateTable: () => {
      let cambios: any
      let filtro: number | null = null
      let activa = false
      const b: any = {
        set: (v: any) => {
          cambios = v
          return b
        },
        where: (col: string, op: string, valor: any) => {
          if (col === 'person_id') filtro = valor
          if (col === 'revoked_at' && op === 'is' && valor === null) activa = true
          return b
        },
        returning: () => b,
        executeTakeFirst: async () => {
          const fila = filtro ? filas.get(filtro) : undefined
          if (!fila || (activa && fila.revoked_at)) return undefined
          filas.set(filtro as number, { ...fila, ...cambios })
          return { person_id: filtro }
        },
      }
      return b
    },
  }
  return { db, filas }
}

describe('anonimización de nombres de víctimas (R-#74)', () => {
  it('evalúa vigencia permanente, temporal y revocada', () => {
    const ahora = new Date('2026-12-16T12:00:00Z')
    expect(anonimizacionVigente({ permanente: true }, ahora)).toBe(true)
    expect(anonimizacionVigente({ permanente: false, hasta: '2026-12-17T00:00:00Z' }, ahora)).toBe(true)
    expect(anonimizacionVigente({ permanente: false, hasta: '2026-12-15T00:00:00Z' }, ahora)).toBe(false)
    expect(anonimizacionVigente({ permanente: true, revoked_at: '2026-12-01T00:00:00Z' }, ahora)).toBe(false)
  })

  it('guarda la preferencia sin datos personales y la expone por person_id', async () => {
    const { db } = dbAnonimizacion()
    const estado = await solicitarAnonimizacionVictima(db, {
      person_id: 7,
      permanente: false,
      hasta: '2027-01-01T00:00:00Z',
      requested_by_wallet: WALLET,
      requested_by_role: 'victim',
    })
    expect(estado).toMatchObject({ person_id: 7, permanente: false, activa: true })

    const activas = await personasAnonimizadas(db, [7, 8], new Date('2026-12-16T00:00:00Z'))
    expect([...activas]).toEqual([7])

    const vencidas = await personasAnonimizadas(db, [7], new Date('2027-01-02T00:00:00Z'))
    expect(vencidas.size).toBe(0)

    expect(await revocarAnonimizacionVictima(db, 7, WALLET)).toBe(true)
    expect((await personasAnonimizadas(db, [7])).size).toBe(0)
  })

  it('rechaza temporal sin fecha y exige fecha válida', async () => {
    const { db } = dbAnonimizacion()
    await expect(
      solicitarAnonimizacionVictima(db, {
        person_id: 7,
        permanente: false,
        hasta: null,
        requested_by_wallet: WALLET,
        requested_by_role: 'victim',
      }),
    ).rejects.toThrow('hasta')
    await expect(
      solicitarAnonimizacionVictima(db, {
        person_id: 0,
        permanente: true,
        requested_by_wallet: WALLET,
        requested_by_role: 'operator',
      }),
    ).rejects.toThrow('person_id')
  })
})
