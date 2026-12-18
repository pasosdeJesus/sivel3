import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  cifrarNota,
  descifrarNota,
  notasCifradasConfiguradas,
} from '@/lib/notasCiudadanas'

const LLAVE = Buffer.alloc(32, 11).toString('base64')

describe('cifrado de notas ciudadanas', () => {
  beforeEach(() => {
    process.env.SIVEL3_NOTES_KEY = LLAVE
  })

  afterEach(() => {
    delete process.env.SIVEL3_NOTES_KEY
  })

  it('cifra y descifra una nota con XChaCha20-Poly1305 (nonce de 24 bytes)', () => {
    const texto = 'Testimonio reservado de un ciudadano\ncon dos líneas.'
    const cifrada = cifrarNota(texto)
    expect(cifrada.key_version).toBe(1)
    expect(Buffer.from(cifrada.iv, 'base64')).toHaveLength(24)
    expect(cifrada.ciphertext).not.toContain('Testimonio')
    expect(descifrarNota(cifrada)).toBe(texto)
  })

  it('usa un IV distinto en cada cifrado', () => {
    const a = cifrarNota('mismo texto')
    const b = cifrarNota('mismo texto')
    expect(a.iv).not.toBe(b.iv)
    expect(a.ciphertext).not.toBe(b.ciphertext)
  })

  it('falla cerrado sin llave o con longitud inválida', () => {
    delete process.env.SIVEL3_NOTES_KEY
    expect(notasCifradasConfiguradas()).toBe(false)
    expect(() => cifrarNota('x')).toThrow(/SIVEL3_NOTES_KEY/)

    process.env.SIVEL3_NOTES_KEY = 'corta'
    expect(notasCifradasConfiguradas()).toBe(false)
    expect(() => cifrarNota('x')).toThrow(/32 bytes/)
  })

  it('rechaza una llave distinta o una nota alterada', () => {
    const cifrada = cifrarNota('secreto')
    process.env.SIVEL3_NOTES_KEY = Buffer.alloc(32, 22).toString('base64')
    expect(() => descifrarNota(cifrada)).toThrow()

    process.env.SIVEL3_NOTES_KEY = LLAVE
    const alterada = { ...cifrada, ciphertext: Buffer.from('otra cosa').toString('base64') }
    expect(() => descifrarNota(alterada)).toThrow()
  })
})
