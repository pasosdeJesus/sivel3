// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const DOC = '0x1111111111111111111111111111111111111111'
const WALLET = '0x84272a6dd0d5fe9ea2ab28cf96e72f4f7da00c5c'
const OTRA = '0x9f636e5653b649b44c9375e6e103600ae55af979'

const mocks = vi.hoisted(() => ({
  verificarEnLearnTg: vi.fn(),
  isDocumenterWallet: vi.fn(),
}))

vi.mock('@/lib/learnTgPartner', () => ({
  verificarEnLearnTg: mocks.verificarEnLearnTg,
}))

vi.mock('@/lib/documenter', () => ({
  isDocumenterWallet: mocks.isDocumenterWallet,
}))

// El refresco de reclamos no debe salir a la red en pruebas: se queda con lo guardado.
vi.mock('@/lib/claims', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/claims')>()
  return {
    ...real,
    reclamosDeWallet: vi.fn(async () => ({ ok: false, motivo: 'error_emisor' })),
  }
})

const peticion = { cookies: { get: () => undefined } } as unknown as NextRequest

async function guardia(accion: Parameters<typeof import('@/lib/requisitos').exigirRequisito>[1], opciones: Parameters<typeof import('@/lib/requisitos').exigirRequisito>[2] = {}) {
  const { exigirRequisito } = await import('@/lib/requisitos')
  return exigirRequisito(peticion, accion, opciones)
}

function sesionVigente(claims: Record<string, boolean>, wallet = WALLET) {
  return { wallet, claims, claimsAt: Date.now() }
}

describe('lib/requisitos (matriz §2.5)', () => {
  beforeEach(() => {
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.SIVEL3_PASS_SECRET
    mocks.verificarEnLearnTg.mockReset()
    mocks.isDocumenterWallet.mockReset().mockImplementation((w) => w === DOC)
  })

  it('declara los seis requisitos del contrato y una entrada por acción', async () => {
    const { MATRIZ, requisitosDe, codigoDeFalta } = await import('@/lib/requisitos')
    const todos = Object.values(MATRIZ).flatMap((e) => e.requisitos)
    expect(todos).toContain('none')
    expect(todos).toContain('wallet')
    expect(todos).toContain('documenter')
    expect(todos).toContain('claim:passport_consistent')
    expect(requisitosDe('prealerta:listar')).toEqual(['none'])
    expect(codigoDeFalta('wallet')).toBe('missing_wallet')
    expect(codigoDeFalta('documenter')).toBe('no_documenter')
    expect(codigoDeFalta('claim:passport_consistent')).toBe(
      'missing_claim:passport_consistent',
    )
  })

  it('lo público no pide nada y el detalle pide billetera', async () => {
    expect(await guardia('casos:mapa')).toMatchObject({ ok: true, degradados: [] })

    const sinWallet = await guardia('casos:detalle')
    expect(sinWallet).toMatchObject({ ok: false, status: 401, code: 'missing_wallet' })

    expect(await guardia('casos:detalle', { wallet: WALLET })).toMatchObject({ ok: true, wallet: WALLET })
  })

  it('las acciones de documentador exigen el rol', async () => {
    const ajena = await guardia('prealerta:calificar', { wallet: WALLET })
    expect(ajena).toMatchObject({ ok: false, status: 403, code: 'no_documenter' })

    expect(await guardia('prealerta:calificar', { wallet: DOC })).toMatchObject({ ok: true })
  })

  it('con sesión aplica el token: sí pasa, no bloquea (también con el alias)', async () => {
    const si = await guardia('prealerta:comprar', {
      wallet: WALLET,
      sesion: sesionVigente({ passport_consistent: true }),
    })
    expect(si).toMatchObject({ ok: true, degradados: [] })

    const alias = await guardia('prealerta:comprar', {
      wallet: WALLET,
      sesion: sesionVigente({ id_verified: true }),
    })
    expect(alias).toMatchObject({ ok: true, degradados: [] })

    const no = await guardia('prealerta:comprar', {
      wallet: WALLET,
      sesion: sesionVigente({ passport_consistent: false }),
    })
    expect(no).toMatchObject({
      ok: false,
      status: 403,
      code: 'missing_claim:passport_consistent',
    })
    expect(mocks.verificarEnLearnTg).not.toHaveBeenCalled()
  })

  it('sin sesión usa el canal viejo y, si no confirma, degrada sin cambiar quién compra', async () => {
    mocks.verificarEnLearnTg.mockResolvedValueOnce(true)
    const confirmada = await guardia('prealerta:comprar', { wallet: WALLET })
    expect(confirmada).toMatchObject({ ok: true, degradados: [] })
    expect(mocks.verificarEnLearnTg).toHaveBeenCalledWith(WALLET)

    mocks.verificarEnLearnTg.mockResolvedValueOnce(false)
    const degradada = await guardia('prealerta:comprar', { wallet: WALLET })
    expect(degradada).toMatchObject({ ok: true, degradados: ['claim:passport_consistent'] })
  })

  it('con política de cerrar, un reclamo sin resolver responde claims_stale', async () => {
    mocks.verificarEnLearnTg.mockResolvedValue(false)
    const cerrada = await guardia('documenter:acreditar', { wallet: WALLET })
    expect(cerrada).toMatchObject({ ok: false, status: 403, code: 'claims_stale' })
  })

  it('no usa los reclamos de una sesión de otra billetera', async () => {
    mocks.verificarEnLearnTg.mockResolvedValueOnce(false)
    const resultado = await guardia('prealerta:comprar', {
      wallet: WALLET,
      sesion: sesionVigente({ passport_consistent: true }, OTRA),
    })
    expect(resultado).toMatchObject({ ok: true, degradados: ['claim:passport_consistent'] })
  })

  it('reclamos vencidos sin emisor no cuentan como sí', async () => {
    mocks.verificarEnLearnTg.mockResolvedValueOnce(false)
    const vieja = {
      wallet: WALLET,
      claims: { passport_consistent: true },
      claimsAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
    }
    const resultado = await guardia('prealerta:comprar', { wallet: WALLET, sesion: vieja })
    expect(resultado).toMatchObject({ ok: true, degradados: ['claim:passport_consistent'] })
  })
})
