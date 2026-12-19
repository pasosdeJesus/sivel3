import { describe, expect, it, vi } from 'vitest'

import { resetRateLimits } from '@/lib/rateLimit'

const filas = [
  {
    id: 2,
    kind: 'restoration',
    source_tx_hash: '0x' + 'a'.repeat(64),
    amount_micro: '500000',
    destination: '0x2222222222222222222222222222222222222222',
    status: 'enviada',
    tx_hash: '0x' + 'b'.repeat(64),
    created_at: new Date('2026-12-16T10:00:00Z'),
    updated_at: new Date('2026-12-16T10:00:01Z'),
  },
  {
    id: 1,
    kind: 'church',
    source_tx_hash: '0x' + 'a'.repeat(64),
    amount_micro: '500000',
    destination: '0x1111111111111111111111111111111111111111',
    status: 'pendiente',
    tx_hash: null,
    created_at: new Date('2026-12-16T10:00:00Z'),
    updated_at: new Date('2026-12-16T10:00:00Z'),
  },
]

const dbFalso = {
  selectFrom: () => {
    const cadena: any = {
      select: () => cadena,
      orderBy: () => cadena,
      limit: () => cadena,
      execute: async () => filas,
    }
    return cadena
  },
}

vi.mock('@/.config/kysely.config', () => ({ newKyselyPostgresql: () => dbFalso }))

describe('GET /api/transparency/tithe', () => {
  it('expone las obligaciones del diezmo con monto, destino, estado y hashes', async () => {
    resetRateLimits()
    const { GET } = await import('@/app/api/transparency/tithe/route')
    const res = await (GET as any)(new Request('http://localhost/api/transparency/tithe?limit=50'))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('public')
    const body = await res.json()
    expect(body.porcentajes).toEqual({ church: 10, restoration: 10 })
    expect(body.transferencias).toHaveLength(2)
    expect(body.transferencias[0]).toMatchObject({
      kind: 'restoration',
      amount_usdt: 0.5,
      status: 'enviada',
      tx_hash: '0x' + 'b'.repeat(64),
    })
    expect(body.transferencias[1]).toMatchObject({
      kind: 'church',
      amount_usdt: 0.5,
      status: 'pendiente',
      destination: '0x1111111111111111111111111111111111111111',
    })
    expect(body.transferencias[0]).not.toHaveProperty('source_tx_hash')
    expect(JSON.stringify(body)).not.toMatch(/private|secret|error|source_tx_hash/i)
  })
})
