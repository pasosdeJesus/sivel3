import dotenv from 'dotenv'
import { expect, it } from 'vitest'

dotenv.config({ path: '../.env', override: true })

it('iss actual de learn.tg:9001', async () => {
  const { decodeClaims } = await import('@pasosdejesus/m/auth')
  const { llaveDeSocio, mensajeDeVerificacion } = await import('@/lib/learnTgPartner')
  const wallet = (process.env.NEXT_PUBLIC_ADDRESS || '').toLowerCase()
  const ts = Math.floor(Date.now() / 1000)
  const firma = await llaveDeSocio()!.cuenta.signMessage({ message: mensajeDeVerificacion(wallet, ts) })
  const r = await fetch('https://learn.tg:9001/api/claims', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-partner-timestamp': String(ts), 'x-partner-signature': firma },
    body: JSON.stringify({ aud: 'sivel3', wallet }),
    signal: AbortSignal.timeout(20000),
  })
  const cuerpo = await r.json()
  const t = decodeClaims(cuerpo.token)
  console.log('ISS_RESULT', r.status, t?.iss, t?.aud, cuerpo.token ? 'token' : JSON.stringify(cuerpo).slice(0, 120))
  expect(t?.iss).toBeDefined()
}, 30_000)
