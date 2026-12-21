// scripts/probar-agente.mjs
// Prueba firmada del canal servidor-a-servidor sivel3 → sivel3agent.
//
// Lee SIVEL3AGENT_API_URL y SIVEL3_MESSAGES_PRIVATE_KEY de apps/.env (o del
// entorno) y firma el mensaje canónico `sivel3agent:1` igual que
// `lib/sivel3agent.ts`. Sirve para comprobar /api/revision/health a través del
// proxy o directamente contra el agente.
//
// Uso (desde apps/web):
//   node scripts/probar-agente.mjs
//   node scripts/probar-agente.mjs --url https://rbd.nocheyniebla.org:8443 --usuario smoke
//   node scripts/probar-agente.mjs --inseguro   # certificado TLS interno/no confiable

import path from 'path'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'
import { privateKeyToAccount } from 'viem/accounts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') })

const arg = (nombre, porOmision) => {
  const i = process.argv.indexOf(nombre)
  return i >= 0 ? process.argv[i + 1] ?? porOmision : porOmision
}

const urlBase = (arg('--url', process.env.SIVEL3AGENT_API_URL) || '').replace(/\/$/, '')
const ruta = arg('--ruta', '/api/revision/health')
const metodo = arg('--metodo', 'GET').toUpperCase()
const cuerpo = arg('--cuerpo', '')
const usuario = arg('--usuario', 'sivel3-smoke')
const inseguro = process.argv.includes('--inseguro')
const llave = process.env.SIVEL3_MESSAGES_PRIVATE_KEY

if (inseguro) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

if (!urlBase) {
  console.error('Falta SIVEL3AGENT_API_URL (o --url); revisa apps/.env')
  process.exit(1)
}
if (!llave) {
  console.error('Falta SIVEL3_MESSAGES_PRIVATE_KEY en apps/.env o en el entorno')
  process.exit(1)
}

const sha256 = (texto) => createHash('sha256').update(texto).digest('hex')
const cuenta = privateKeyToAccount(llave)
const timestamp = new Date().toISOString()
const nonce = randomUUID()
const mensaje = [
  'sivel3agent:1',
  metodo,
  ruta,
  sha256(cuerpo),
  timestamp,
  nonce,
  usuario,
].join('\n')
const firma = await cuenta.signMessage({ message: mensaje })

console.log(`Cuenta: ${cuenta.address}`)
console.log(`Destino: ${urlBase}${ruta}`)

try {
  const respuesta = await fetch(`${urlBase}${ruta}`, {
    method: metodo,
    headers: {
      Accept: 'application/json, application/xml;q=0.9, */*;q=0.1',
      ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
      'x-sivel3-address': cuenta.address,
      'x-sivel3-signature': firma,
      'x-sivel3-timestamp': timestamp,
      'x-sivel3-nonce': nonce,
      'x-sivel3-user': usuario,
    },
    ...(metodo === 'GET' || metodo === 'HEAD' ? {} : { body: cuerpo }),
    signal: AbortSignal.timeout(Number(process.env.SIVEL3AGENT_TIMEOUT_MS || 120000)),
  })
  const texto = await respuesta.text()
  console.log(`HTTP ${respuesta.status}`)
  console.log(texto)
  if (!respuesta.ok) process.exitCode = 1
  else {
    try {
      const json = JSON.parse(texto)
      if (json && json.ok === false) process.exitCode = 1
    } catch {
      process.exitCode = 1
    }
  }
} catch (e) {
  console.error(`Error de conexión: ${e?.message || e}`)
  if (e?.cause?.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || e?.code === 'SELF_SIGNED_CERT_IN_CHAIN') {
    console.error('Si es un certificado interno, repite con --inseguro')
  }
  process.exitCode = 1
}
