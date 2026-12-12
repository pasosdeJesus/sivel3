#!/usr/bin/env node
// set-agent-wallet.mjs — R-#41: apunta AGENT_ROLE de SIVeL3PreAlertMarket a la billetera
// del agente vigente (apps/.env AGENT_WALLET_ADDRESS).
//
// `SIVeL3PreAlertMarket.setAgentWallet(address)` es `onlyRole(DEFAULT_ADMIN_ROLE)`:
// revoca AGENT_ROLE del titular actual (getRoleMember(AGENT_ROLE, 0)) y la concede a la
// billetera nueva. **Sólo el administrador puede ejecutarlo**: la llave del despliegue del
// contrato, no la del agente ni la del backend del sitio.
//
//   cd apps/contracts
//   NEXT_PUBLIC_NETWORK=celoSepolia AGENT_ADMIN_PRIVATE_KEY=0x… \
//     node scripts/set-agent-wallet.mjs 0x8C88…20dc            # muestra el plan
//   NEXT_PUBLIC_NETWORK=celoSepolia AGENT_ADMIN_PRIVATE_KEY=0x… \
//     node scripts/set-agent-wallet.mjs 0x8C88…20dc --ejecutar # envía la transacción
//
// Sin `--ejecutar` no se envía nada: se lee el titular actual y se imprime qué haría.
// La llave se toma de AGENT_ADMIN_PRIVATE_KEY y, si no está, de CREDENTIALS_PRIVATE_KEY
// (la del despliegue de credenciales suele ser la misma billetera administradora); nunca
// la `PRIVATE_KEY` del backend, que no es administradora en producción.
import fs from 'node:fs'
import path from 'node:path'
import { createPublicClient, createWalletClient, http, isAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { chainFor, networkName, rpcFor } from './lib/chain.mjs'

const network = networkName()
const args = process.argv.slice(2)
const ejecutar = args.includes('--ejecutar')
const nuevoAgente = args.find((a) => !a.startsWith('--'))

if (!nuevoAgente || !isAddress(nuevoAgente)) {
  console.error('Uso: node scripts/set-agent-wallet.mjs <0xNuevaBilletera> [--ejecutar]')
  process.exit(1)
}

const candidatos = [
  path.join('deployments', 'SIVeL3PreAlertMarket', `${network}.json`),
  path.join('deployments', 'SIVeL3PreAlertMarket', 'V1', `${network}.json`),
]
const archivo = candidatos.find((c) => fs.existsSync(c))
const direccion = archivo
  ? JSON.parse(fs.readFileSync(archivo, 'utf8')).address
  : process.env.PREALERT_MARKET_ADDRESS
if (!direccion) {
  console.error(
    `Sin dirección del mercado en ${network}: falta deployments/SIVeL3PreAlertMarket/… o PREALERT_MARKET_ADDRESS`,
  )
  process.exit(1)
}

const privateKey = process.env.AGENT_ADMIN_PRIVATE_KEY || process.env.CREDENTIALS_PRIVATE_KEY
if (!privateKey || !/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
  console.error('Falta AGENT_ADMIN_PRIVATE_KEY (o CREDENTIALS_PRIVATE_KEY) con 32 bytes')
  process.exit(1)
}

const abi = [
  {
    name: 'getRoleMember',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'role', type: 'bytes32' },
      { name: 'index', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'address' }],
  },
  { name: 'AGENT_ROLE', type: 'function', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  { name: 'hasRole', type: 'function', stateMutability: 'view', inputs: [{ type: 'bytes32' }, { type: 'address' }], outputs: [{ type: 'bool' }] },
  { name: 'setAgentWallet', type: 'function', stateMutability: 'nonpayable', inputs: [{ name: 'newAgent', type: 'address' }], outputs: [] },
]

const chain = chainFor(network)
const rpc = rpcFor(network)
const cliente = createPublicClient({ chain, transport: http(rpc) })
const agenteRol = await cliente.readContract({ address: direccion, abi, functionName: 'AGENT_ROLE' })

let actual
try {
  actual = await cliente.readContract({
    address: direccion,
    abi,
    functionName: 'getRoleMember',
    args: [agenteRol, 0n],
  })
} catch {
  actual = null
}

console.log(`Red:            ${network} (${rpc})`)
console.log(`Mercado:        ${direccion}`)
console.log(`AGENT_ROLE:     ${agenteRol}`)
console.log(`Titular actual: ${actual ?? '(ninguno)'}`)
console.log(`Titular nuevo:  ${nuevoAgente}`)

if (actual && actual.toLowerCase() === nuevoAgente.toLowerCase()) {
  console.log('Nada que hacer: la billetera ya tiene AGENT_ROLE.')
  process.exit(0)
}

if (!ejecutar) {
  console.log('Simulación: ejecuta con --ejecutar para enviar setAgentWallet(newAgent).')
  process.exit(0)
}

const cuenta = privateKeyToAccount(privateKey)
const esAdmin = await cliente.readContract({
  address: direccion,
  abi,
  functionName: 'hasRole',
  args: [agenteRol, cuenta.address],
})
const adminRol = '0x' + '0'.repeat(64) // DEFAULT_ADMIN_ROLE
const esAdminDefault = await cliente.readContract({
  address: direccion,
  abi,
  functionName: 'hasRole',
  args: [adminRol, cuenta.address],
})
console.log(`Firmante:       ${cuenta.address} (AGENT_ROLE: ${esAdmin}, DEFAULT_ADMIN_ROLE: ${esAdminDefault})`)
if (!esAdminDefault) {
  console.error('Esa llave no es administradora del mercado: setAgentWallet fallaría.')
  process.exit(1)
}

const cartera = createWalletClient({ account: cuenta, chain, transport: http(rpc) })
const hash = await cartera.writeContract({
  address: direccion,
  abi,
  functionName: 'setAgentWallet',
  args: [nuevoAgente],
})
console.log(`Enviada: ${hash}`)
await cliente.waitForTransactionReceipt({ hash })
console.log('Confirmada. AGENT_ROLE apunta ahora a la billetera nueva.')
