import { describe, it, expect, beforeEach, vi, beforeAll } from 'vitest'

// ============================================================
// Kysely chain mock
// ============================================================
const mockExecute = vi.fn()
const mockExecuteTakeFirst = vi.fn()

const mockSql = vi.fn(() => ({
  as: vi.fn().mockReturnValue({}),
  execute: vi.fn(),
  val: vi.fn((v: any) => v),
}))

function makeUpdateBuilder(): Record<string, any> {
  let conReturning = false
  const cadena: Record<string, any> = {
    set: () => cadena,
    where: () => cadena,
    returning: () => {
      conReturning = true
      return cadena
    },
    returningAll: () => {
      conReturning = true
      return cadena
    },
    execute: () => mockExecute(),
    // Sin `returning` es el UPDATE de la ventana de 24 h: responde cuántas filas cambió
    // y no consume la cola del mock compartido.
    executeTakeFirst: () =>
      conReturning ? mockExecuteTakeFirst() : Promise.resolve({ numUpdatedRows: 0n }),
  }
  return cadena
}

function makeBuilder(): Record<string, any> {
  return {
    selectFrom: () => makeBuilder(),
    select: () => makeBuilder(),
    selectAll: () => makeBuilder(),
    where: () => makeBuilder(),
    orderBy: () => makeBuilder(),
    limit: () => makeBuilder(),
    offset: () => makeBuilder(),
    insertInto: () => makeBuilder(),
    values: () => makeBuilder(),
    onConflict: (callback: any) => {
      if (typeof callback === 'function') {
        const oc: any = {
          column: () => oc,
          columns: () => oc,
          doNothing: () => oc,
          doUpdateSet: () => oc,
        }
        callback(oc)
      }
      return makeBuilder()
    },
    // `liberarBorradoresVencidos` (ventana de 24 h) usa un UPDATE con `executeTakeFirst`;
    // se responde sin tocar el mock compartido para no desordenar las colas de cada prueba.
    updateTable: () => makeUpdateBuilder(),
    deleteFrom: () => makeBuilder(),
    set: () => makeBuilder(),
    returning: () => makeBuilder(),
    returningAll: () => makeBuilder(),
    execute: () => mockExecute(),
    executeTakeFirst: () => mockExecuteTakeFirst(),
    executeTakeFirstOrThrow: () => mockExecuteTakeFirst(),
  }
}

vi.mock('@/.config/kysely.config', () => ({
  newKyselyPostgresql: vi.fn(() => makeBuilder()),
}))

vi.mock('kysely', () => ({
  Kysely: vi.fn(() => makeBuilder()),
  PostgresDialect: vi.fn(),
  sql: mockSql,
}))

// ============================================================
// viem mock
// ============================================================
const mockVerifyMessage = vi.fn().mockResolvedValue(true)
const mockGetTransaction = vi.fn()
const mockGetTransactionReceipt = vi.fn()

vi.mock('viem', async () => {
  const actual = await vi.importActual('viem')
  return {
    ...actual,
    verifyMessage: mockVerifyMessage,
    createPublicClient: vi.fn(() => ({
      getTransaction: mockGetTransaction,
      getTransactionReceipt: mockGetTransactionReceipt,
    })),
    createWalletClient: vi.fn(() => ({ writeContract: vi.fn() })),
    http: vi.fn(() => ({})),
    parseAbi: vi.fn((x: any) => x),
  }
})

vi.mock('viem/chains', () => ({
  celo: { id: 42220, name: 'Celo' },
  celoSepolia: { id: 11142220, name: 'Celo Sepolia' },
}))

// Single source of truth for the project's contract addresses (lib/contractAddresses.ts).
vi.mock('@/lib/contractAddresses', () => ({
  NETWORK: 'celoSepolia',
  USDT_ADDRESS: '0x4806b6ab179050326070ccbd3c1f5b0c7a1b5e6f',
  SLEARN_ADDRESS: '0x9fBa3A2Ca0275c4D7A3eA341923f8c531e913BFA',
  PREALERT_MARKET_ADDRESS: '0x892373D6930dd38Cb54A28Ea8573e6d838570426',
  REWARD_ESCROW_ADDRESS: '0x53aD49cBF4001aD0c8fe588dA330ED277bBD45f9',
  REGIONAL_DONATION_ADDRESS: '0xc50123fb87e4167fe9275cab90ae35551fe1248e',
}))

// ============================================================
// Constants
// ============================================================
const AGENT_WALLET = '0x8c88169977c180f6380c01daaa9c7f31894c20dc'
const BUYER_WALLET = '0x383b1cc3ddb5d02c8c3b0dc8ea7e5f3a2b1c0d9e'
const DOCUMENTER_WALLET = '0xabc0000000000000000000000000000000000001'
const EVENT_HASH = '0xabcd123400000000000000000000000000000000000000000000000000000000'

function nowISO() {
  return new Date().toISOString()
}

let syncPOST: (req: Request) => Promise<Response>
let alertsGET: (req: Request) => Promise<Response>
let alertGET: (req: Request, params: { params: { id: string } }) => Promise<Response>
let buyPOST: (req: Request, params: { params: { id: string } }) => Promise<Response>
let convertPOST: (req: Request) => Promise<Response>
let takePOST: (req: Request, params: { params: { id: string } }) => Promise<Response>
let queueGET: (req: Request) => Promise<Response>
let scorePOST: (req: Request, params: { params: { id: string } }) => Promise<Response>

describe('Pre-Alerts API', () => {
  beforeAll(async () => {
    process.env.AGENT_WALLET_ADDRESS = AGENT_WALLET
    process.env.DOCUMENTER_WALLETS = DOCUMENTER_WALLET

    const syncMod = await import('@/app/api/pre-alerts/sync/route')
    syncPOST = syncMod.POST as unknown as (req: Request) => Promise<Response>

    const alertsMod = await import('@/app/api/pre-alerts/route')
    alertsGET = alertsMod.GET as unknown as (req: Request) => Promise<Response>

    const alertMod = await import('@/app/api/pre-alerts/[id]/route')
    alertGET = alertMod.GET as unknown as (req: Request, params: { params: { id: string } }) => Promise<Response>

    const buyMod = await import('@/app/api/pre-alerts/[id]/buy/route')
    buyPOST = buyMod.POST as unknown as (req: Request, params: { params: { id: string } }) => Promise<Response>

    const convertMod = await import('@/app/api/pre-alerts/convert/route')
    convertPOST = convertMod.POST as unknown as (req: Request) => Promise<Response>

    const takeMod = await import('@/app/api/pre-alerts/[id]/take/route')
    takePOST = takeMod.POST as unknown as (req: Request, params: { params: { id: string } }) => Promise<Response>

    const queueMod = await import('@/app/api/pre-alerts/queue/route')
    queueGET = queueMod.GET as unknown as (req: Request) => Promise<Response>

    const scoreMod = await import('@/app/api/pre-alerts/[id]/score/route')
    scorePOST = scoreMod.POST as unknown as (req: Request, params: { params: { id: string } }) => Promise<Response>
  })

  beforeEach(() => {
    vi.restoreAllMocks()
    mockExecute.mockReset()
    mockExecuteTakeFirst.mockReset()
    mockVerifyMessage.mockReset()
    mockVerifyMessage.mockResolvedValue(true)
    mockGetTransaction.mockReset()
    mockGetTransactionReceipt.mockReset()
    delete process.env.SIVEL3_SESSION_SECRET
    delete process.env.SIVEL3_PASS_SECRET
  })

  // ==========================================================
  // POST /api/pre-alerts/sync
  // ==========================================================
  describe('POST /api/pre-alerts/sync', () => {
    function makeSyncReq(overrides: Record<string, any> = {}) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Agent-Signature': overrides.signature ?? '0xvalidsig',
        'X-Agent-Timestamp': overrides.timestamp ?? nowISO(),
      }
      if (overrides.skipHeaders) {
        delete headers['X-Agent-Signature']
        delete headers['X-Agent-Timestamp']
      }
      return new Request('http://localhost/api/pre-alerts/sync', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event_hash: overrides.event_hash ?? EVENT_HASH,
          json_data: overrides.json_data ?? { titulo: 'Test', hechos: 'Test event', fecha: '2026-01-01', departamento: 'Putumayo', municipio: 'Mocoa' },
          publisher_wallet: overrides.publisher_wallet ?? AGENT_WALLET,
          ...(overrides.citizen_wallet ? { citizen_wallet: overrides.citizen_wallet } : {}),
          source_urls: overrides.source_urls ?? ['https://example.com/news'],
          source_summary: overrides.source_summary ?? 'Example',
        }),
      })
    }

    it('returns 401 when X-Agent-Signature header is missing', async () => {
      const req = makeSyncReq({ skipHeaders: true })
      const res = await syncPOST(req)
      expect(res.status).toBe(401)
    })

    it('returns 401 when timestamp is outside window', async () => {
      const req = makeSyncReq({ timestamp: '2020-01-01T00:00:00Z' })
      const res = await syncPOST(req)
      expect(res.status).toBe(401)
    })

    it('returns 400 when required fields are missing', async () => {
      const req = makeSyncReq({ event_hash: '', json_data: null, publisher_wallet: '' })
      const res = await syncPOST(req)
      expect(res.status).toBe(400)
    })

    it('returns 400 when source_urls is empty', async () => {
      const req = makeSyncReq({ source_urls: [] })
      const res = await syncPOST(req)
      expect(res.status).toBe(400)
    })

    it('returns 400 when json_data lacks titulo or hechos', async () => {
      const req = makeSyncReq({ json_data: { fecha: '2026-01-01' } })
      const res = await syncPOST(req)
      expect(res.status).toBe(400)
    })

    it('returns 401 when signature is invalid', async () => {
      mockVerifyMessage.mockRejectedValue(new Error('Invalid signature'))
      const req = makeSyncReq()
      const res = await syncPOST(req)
      expect(res.status).toBe(401)
    })

    it('returns 409 on duplicate event_hash', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      mockExecuteTakeFirst.mockResolvedValue({ id: 5 })
      const req = makeSyncReq()
      const res = await syncPOST(req)
      expect(res.status).toBe(409)
      const body = await res.json()
      expect(body.pre_alert_id).toBe(5)
    })

    it('returns 201 with a pending market pre-alert when there is no citizen_wallet', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      // Sin propuesta de ciudadano es una prealerta automática del agente: entra al mercado.
      mockExecuteTakeFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 42 })
      const req = makeSyncReq()
      const res = await syncPOST(req)
      expect(res.status).toBe(201)
      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.pre_alert_id).toBe(42)
      expect(body.status).toBe('pending')
    })

    it('returns 201 with a private draft when a citizen proposes (citizen_wallet)', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      mockExecuteTakeFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ total: '0' })
        .mockResolvedValueOnce({ id: 43 })
      const req = makeSyncReq({ citizen_wallet: BUYER_WALLET })
      const res = await syncPOST(req)
      expect(res.status).toBe(201)
      const body = await res.json()
      expect(body.pre_alert_id).toBe(43)
      expect(body.status).toBe('draft')
    })

    it('returns 400 for an invalid citizen_wallet', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      const req = makeSyncReq({ citizen_wallet: 'no-es-direccion' })
      const res = await syncPOST(req)
      expect(res.status).toBe(400)
      expect((await res.json()).code).toBe('billetera_invalida')
    })

    it('returns 429 after 5 drafts in the same day for a citizen wallet', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      mockExecuteTakeFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ total: '5' })
      const req = makeSyncReq({ citizen_wallet: BUYER_WALLET })
      const res = await syncPOST(req)
      expect(res.status).toBe(429)
      expect((await res.json()).code).toBe('cuota_borradores')
    })
  })

  // ==========================================================
  // GET /api/pre-alerts
  // ==========================================================
  describe('GET /api/pre-alerts', () => {
    function makeListReq(search: string = '') {
      const req = new Request(`http://localhost/api/pre-alerts${search}`) as any
      req.nextUrl = new URL(`http://localhost/api/pre-alerts${search}`)
      return req
    }

    it('returns paginated list of pending pre-alerts', async () => {
      mockExecuteTakeFirst.mockResolvedValueOnce({ total: '2' })
      mockExecute.mockResolvedValue([
        {
          id: 1,
          status: 'pending',
          titulo: 'Evento A',
          fecha: '2026-01-01',
          departamento: 'Putumayo',
          municipio: 'Mocoa',
          source_urls: ['https://example.com/a'],
          source_summary: 'Example A',
        },
        {
          id: 2,
          status: 'pending',
          titulo: 'Evento B',
          fecha: '2026-01-02',
          departamento: 'Cauca',
          municipio: 'Popayán',
          source_urls: ['https://example.com/b'],
          source_summary: 'Example B',
        },
      ])

      const req = makeListReq('?page=1&limit=20')
      const res = await alertsGET(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.total).toBe(2)
      expect(body.pre_alerts).toHaveLength(2)
      // Antes de pagar sólo se ven fecha y ubicación (VISION.md §5, R-#72).
      expect(body.pre_alerts[0].titulo).toBeUndefined()
      expect(body.pre_alerts[0].source_urls).toBeUndefined()
      expect(body.pre_alerts[0].fecha).toBe('2026-01-01')
      expect(body.pre_alerts[0].departamento).toBe('Putumayo')
    })

    it('shows the case to the buyer of the pre-alert', async () => {
      mockExecuteTakeFirst.mockResolvedValueOnce({ total: '1' })
      mockExecute.mockResolvedValue([
        {
          id: 3,
          status: 'reserved',
          buyer_wallet: BUYER_WALLET,
          titulo: 'Evento A',
          fecha: '2026-01-01',
          departamento: 'Putumayo',
          municipio: 'Mocoa',
        },
      ])

      const res = await alertsGET(makeListReq(`?buyer=${BUYER_WALLET}`))
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.pre_alerts[0].titulo).toBe('Evento A')
    })

    it('returns 200 with empty list when no pending pre-alerts', async () => {
      mockExecuteTakeFirst.mockResolvedValueOnce({ total: '0' })
      mockExecute.mockResolvedValue([])

      const req = makeListReq()
      const res = await alertsGET(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.total).toBe(0)
      expect(body.pre_alerts).toHaveLength(0)
    })
  })

  // ==========================================================
  // GET /api/pre-alerts/[id]
  // ==========================================================
  describe('GET /api/pre-alerts/[id]', () => {
    it('returns 400 for invalid ID', async () => {
      const req = new Request('http://localhost/api/pre-alerts/abc?wallet=0x123') as any
      const res = await alertGET(req, { params: { id: 'abc' } })
      expect(res.status).toBe(400)
    })

    it('returns 404 when not found', async () => {
      mockExecuteTakeFirst.mockResolvedValue(undefined)
      const req = new Request('http://localhost/api/pre-alerts/999?wallet=0x123') as any
      const res = await alertGET(req, { params: { id: '999' } })
      expect(res.status).toBe(404)
    })

    it('returns pre-purchase view with only date and location', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1,
        status: 'pending',
        json_data: { titulo: 'Test', fecha: '2026-01-01', departamento: 'Putumayo', municipio: 'Mocoa', hechos: 'detail' },
        source_urls: ['https://example.com'],
        source_summary: 'Example',
        buyer_wallet: null,
        bought_at: null,
        conversion_deadline: null,
        price_credits: 100,
      })

      const req = new Request('http://localhost/api/pre-alerts/1') as any
      const res = await alertGET(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.titulo).toBeUndefined()
      expect(body.source_urls).toBeUndefined()
      expect(body.source_summary).toBeUndefined()
      expect(body.fecha).toBe('2026-01-01')
      expect(body.departamento).toBe('Putumayo')
      expect(body.can_purchase).toBe(true)
      expect(body.json_data).toBeUndefined()
    })

    it('hides a draft from everyone but its publisher', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 7,
        status: 'draft',
        publisher_wallet: BUYER_WALLET,
        buyer_wallet: null,
        json_data: { titulo: 'Borrador', hechos: 'x' },
      })
      const ajeno = new Request('http://localhost/api/pre-alerts/7') as any
      expect((await alertGET(ajeno, { params: { id: '7' } })).status).toBe(404)

      const dueño = new Request(`http://localhost/api/pre-alerts/7?wallet=${BUYER_WALLET}`) as any
      const res = await alertGET(dueño, { params: { id: '7' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.can_purchase).toBe(true)
      expect(body.json_data).toBeUndefined()
    })

    it('returns post-purchase view with json_data when wallet matches', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1,
        status: 'reserved',
        json_data: { titulo: 'Test', fecha: '2026-01-01', hechos: 'detail' },
        source_urls: ['https://example.com'],
        source_summary: 'Example',
        buyer_wallet: BUYER_WALLET,
        bought_at: '2026-06-17T00:00:00Z',
        conversion_deadline: '2026-06-24T00:00:00Z',
      })

      const req = new Request(`http://localhost/api/pre-alerts/1?wallet=${BUYER_WALLET}`) as any
      const res = await alertGET(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.json_data).toBeDefined()
      expect(body.json_data.titulo).toBe('Test')
      expect(body.status).toBe('reserved')
    })
  })

  // ==========================================================
  // POST /api/pre-alerts/[id]/buy
  // ==========================================================
  describe('POST /api/pre-alerts/[id]/buy', () => {
    function compraFirmada(cuerpo: Record<string, unknown>, wallet = BUYER_WALLET) {
      return new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-buyer-address': wallet,
          'x-buyer-signature': '0xfirma',
          'x-buyer-timestamp': String(Math.floor(Date.now() / 1000)),
          'x-buyer-nonce': `nonce-${Math.random().toString(16).slice(2)}00000000`,
        },
        body: JSON.stringify(cuerpo),
      })
    }

    it('returns 400 when buyer_wallet is missing', async () => {
      const req = new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(400)
    })

    // Matriz de requisitos: https://gitlab.com/pasosdeJesus/m/-/work_items/78 §2.5
    function conSesion(req: Request, valor: string): Request {
      ;(req as unknown as Record<string, unknown>).cookies = {
        get: (nombre: string) =>
          nombre === 'sivel3_sesion' && valor ? { value: valor } : undefined,
      }
      return req
    }

    it('rechaza la compra cuando la sesión es de otra billetera', async () => {
      process.env.SIVEL3_SESSION_SECRET = 'secreto-de-sesion-de-pruebas-32-caracteres'
      const { crearCookieSesion } = await import('@/lib/sesion')
      const cookie = crearCookieSesion({ wallet: DOCUMENTER_WALLET })!
      const req = conSesion(
        new Request('http://localhost/api/pre-alerts/1/buy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ buyer_wallet: BUYER_WALLET }),
        }),
        cookie.value,
      )
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(403)
      expect((await res.json()).code).toBe('wallet_ajena')
    })

    it('con sesión del comprador aplica el reclamo de pasaporte', async () => {
      process.env.SIVEL3_SESSION_SECRET = 'secreto-de-sesion-de-pruebas-32-caracteres'
      const { crearCookieSesion } = await import('@/lib/sesion')
      const cookie = crearCookieSesion({
        wallet: BUYER_WALLET,
        claims: { passport_consistent: false },
        claimsAt: Date.now(),
      })!
      const req = conSesion(
        new Request('http://localhost/api/pre-alerts/1/buy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ buyer_wallet: BUYER_WALLET }),
        }),
        cookie.value,
      )
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(403)
      expect((await res.json()).code).toBe('missing_claim:passport_consistent')
    })

    it('compra en mercado con créditos: cobra 60 y guarda la regla', async () => {
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'pending', publisher_wallet: AGENT_WALLET })
        // cuota mensual: asiento nuevo, saldo tras acreditarla
        .mockResolvedValueOnce({ id: 11 })
        .mockResolvedValueOnce({ credits: 100 })
        // gasto: sin asiento previo, débito con saldo suficiente
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ credits: 40 })
        // saldo final
        .mockResolvedValueOnce({ credits: 40 })
      mockExecute.mockResolvedValue(undefined)

      const req = compraFirmada({ buyer_wallet: BUYER_WALLET })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.status).toBe('reserved')
      expect(body.price_credits).toBe(60)
      expect(body.price_rule).toBe('prealerta:mercado:60')
      expect(body.tx_hash).toBeNull()
    })

    it('el autor adquiere su prealerta dentro de 24 h por 20 créditos', async () => {
      mockExecuteTakeFirst
        .mockResolvedValueOnce({
          id: 1,
          status: 'draft',
          publisher_wallet: BUYER_WALLET,
          created_at: new Date(),
          priority_until: new Date(Date.now() + 3600_000),
        })
        .mockResolvedValueOnce({ id: 11 })
        .mockResolvedValueOnce({ credits: 100 })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ credits: 80 })
        .mockResolvedValueOnce({ credits: 80 })
      mockExecute.mockResolvedValue(undefined)

      const req = compraFirmada({ buyer_wallet: BUYER_WALLET })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.price_credits).toBe(20)
      expect(body.price_rule).toBe('prealerta:autor:20')
    })

    it('rechaza la compra con créditos sin firma del comprador', async () => {
      const req = new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer_wallet: BUYER_WALLET }),
      })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(401)
      expect((await res.json()).code).toBe('sin_firma')
    })

    it('cobra 60 aunque el cliente se declare víctima', async () => {
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'pending', publisher_wallet: AGENT_WALLET })
        .mockResolvedValueOnce({ id: 11 })
        .mockResolvedValueOnce({ credits: 100 })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ credits: 40 })
        .mockResolvedValueOnce({ credits: 40 })
      mockExecute.mockResolvedValue(undefined)

      const req = compraFirmada({ buyer_wallet: BUYER_WALLET, rol: 'victima' })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.price_credits).toBe(60)
      expect(body.price_rule).toBe('prealerta:mercado:60')
    })

    it('responde 402 cuando no hay créditos', async () => {
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'pending', publisher_wallet: AGENT_WALLET })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ credits: 0 })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ credits: 0 })
      mockExecute.mockResolvedValue(undefined)

      const req = compraFirmada({ buyer_wallet: BUYER_WALLET })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(402)
      const body = await res.json()
      expect(body.code).toBe('creditos_insuficientes')
      expect(body.creditos).toBe(60)
    })

    it('returns 404 when pre-alert not found', async () => {
      mockExecuteTakeFirst.mockResolvedValue(undefined)
      const req = new Request('http://localhost/api/pre-alerts/999/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer_wallet: BUYER_WALLET, tx_hash: '0xabc' }),
      })
      const res = await buyPOST(req, { params: { id: '999' } })
      expect(res.status).toBe(404)
    })

    it('returns 409 when pre-alert is not pending', async () => {
      mockExecuteTakeFirst.mockResolvedValue({ id: 1, status: 'reserved' })
      const req = new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer_wallet: BUYER_WALLET, tx_hash: '0xabc' }),
      })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(409)
    })

    it('returns 200 on successful purchase', async () => {
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'pending' })
        .mockResolvedValueOnce(undefined)
      mockExecute.mockResolvedValue(undefined)
      // Mock on-chain verification: Transfer event from buyer to PreAlertMarket
      const preAlertIdHex = BigInt(1).toString(16).padStart(64, '0')
      mockGetTransaction.mockResolvedValue({
        input: '0xa9059cbb' + '00'.repeat(64) + '00'.repeat(64) + preAlertIdHex,
      })
      // The USDT address comes from the mocked @/lib/contractAddresses (top of file).
      mockGetTransactionReceipt.mockResolvedValue({
        logs: [{
          address: '0x4806b6ab179050326070ccbd3c1f5b0c7a1b5e6f',
          topics: [
            '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
            '0x000000000000000000000000' + BUYER_WALLET.slice(2).toLowerCase(),
            '0x000000000000000000000000' + '892373D6930dd38Cb54A28Ea8573e6d838570426'.toLowerCase(),
          ],
          data: '0x00000000000000000000000000000000000000000000000000000000000f4240', // 1 USDT
        }],
      })
      const req = new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer_wallet: BUYER_WALLET, tx_hash: '0xabc' }),
      })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.status).toBe('reserved')
      expect(body.expires_at).toBeDefined()
    })

    it('reserves a private draft once paid', async () => {
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'draft' })
        .mockResolvedValueOnce(undefined)
      mockExecute.mockResolvedValue(undefined)
      const preAlertIdHex = BigInt(1).toString(16).padStart(64, '0')
      mockGetTransaction.mockResolvedValue({
        input: '0xa9059cbb' + '00'.repeat(64) + '00'.repeat(64) + preAlertIdHex,
      })
      mockGetTransactionReceipt.mockResolvedValue({
        logs: [{
          address: '0x4806b6ab179050326070ccbd3c1f5b0c7a1b5e6f',
          topics: [
            '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
            '0x000000000000000000000000' + BUYER_WALLET.slice(2).toLowerCase(),
            '0x000000000000000000000000' + '892373D6930dd38Cb54A28Ea8573e6d838570426'.toLowerCase(),
          ],
          data: '0x00000000000000000000000000000000000000000000000000000000000f4240',
        }],
      })
      const req = new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer_wallet: BUYER_WALLET, tx_hash: '0xabc' }),
      })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      expect((await res.json()).status).toBe('reserved')
    })

    it('rechaza comprar el borrador de otra billetera (borrador_ajeno)', async () => {
      mockExecuteTakeFirst.mockResolvedValueOnce({
        id: 1,
        status: 'draft',
        publisher_wallet: '0x1111111111111111111111111111111111111111',
      })
      const req = new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer_wallet: BUYER_WALLET, tx_hash: '0xabc' }),
      })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(403)
      expect((await res.json()).code).toBe('borrador_ajeno')
    })

    it('returns 409 when the same payment was already used', async () => {
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'pending' })
        .mockResolvedValueOnce({ id: 7 })
      const preAlertIdHex = BigInt(1).toString(16).padStart(64, '0')
      mockGetTransaction.mockResolvedValue({
        input: '0xa9059cbb' + '00'.repeat(64) + '00'.repeat(64) + preAlertIdHex,
      })
      mockGetTransactionReceipt.mockResolvedValue({
        logs: [{
          address: '0x4806b6ab179050326070ccbd3c1f5b0c7a1b5e6f',
          topics: [
            '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
            '0x000000000000000000000000' + BUYER_WALLET.slice(2).toLowerCase(),
            '0x000000000000000000000000' + '892373D6930dd38Cb54A28Ea8573e6d838570426'.toLowerCase(),
          ],
          data: '0x00000000000000000000000000000000000000000000000000000000000f4240',
        }],
      })
      const req = new Request('http://localhost/api/pre-alerts/1/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer_wallet: BUYER_WALLET, tx_hash: '0xabc' }),
      })
      const res = await buyPOST(req, { params: { id: '1' } })
      expect(res.status).toBe(409)
      expect((await res.json()).code).toBe('tx_repetida')
    })
  })

  // ==========================================================
  // POST /api/pre-alerts/convert
  // ==========================================================
  describe('POST /api/pre-alerts/convert', () => {
    // El comprador firma `convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce}`; con
    // `verifyMessage` simulado, basta con enviar las cabeceras bien formadas.
    function convertirReq(
      cuerpo: Record<string, unknown>,
      opciones: { nonce?: string; firmar?: boolean } = {},
    ) {
      const texto = JSON.stringify(cuerpo)
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (opciones.firmar !== false) {
        headers['x-buyer-address'] = BUYER_WALLET
        headers['x-buyer-signature'] = '0xvalidsig'
        headers['x-buyer-timestamp'] = String(Math.floor(Date.now() / 1000))
        headers['x-buyer-nonce'] = opciones.nonce ?? `nonce-${Math.random().toString(16).slice(2)}`
      }
      return new Request('http://localhost/api/pre-alerts/convert', {
        method: 'POST',
        headers,
        body: texto,
      })
    }

    it('returns 400 when pre_alert_id or buyer_wallet missing', async () => {
      const req = new Request('http://localhost/api/pre-alerts/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const res = await convertPOST(req)
      expect(res.status).toBe(400)
    })

    it('returns 404 when not found', async () => {
      mockExecuteTakeFirst.mockResolvedValue(undefined)
      const req = convertirReq({ pre_alert_id: 999, buyer_wallet: BUYER_WALLET })
      const res = await convertPOST(req)
      expect(res.status).toBe(404)
    })

    it('returns 409 when not reserved', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1, status: 'pending', buyer_wallet: BUYER_WALLET,
        conversion_deadline: '2026-12-31T00:00:00Z',
      })
      const req = convertirReq({ pre_alert_id: 1, buyer_wallet: BUYER_WALLET })
      const res = await convertPOST(req)
      expect(res.status).toBe(409)
    })

    it('returns 403 when buyer_wallet does not match', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1, status: 'reserved', buyer_wallet: '0xOTHER',
        conversion_deadline: '2026-12-31T00:00:00Z',
      })
      const req = convertirReq({ pre_alert_id: 1, buyer_wallet: BUYER_WALLET })
      const res = await convertPOST(req)
      expect(res.status).toBe(403)
    })

    it('returns 410 when deadline expired', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1, status: 'reserved', buyer_wallet: BUYER_WALLET,
        conversion_deadline: '2020-01-01T00:00:00Z',
      })
      const req = convertirReq({ pre_alert_id: 1, buyer_wallet: BUYER_WALLET })
      const res = await convertPOST(req)
      expect(res.status).toBe(410)
    })

    it('returns 200 on successful conversion', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1, status: 'reserved', buyer_wallet: BUYER_WALLET,
        conversion_deadline: '2026-12-31T00:00:00Z',
      })
      mockExecute.mockResolvedValue(undefined)
      const req = convertirReq({ pre_alert_id: 1, buyer_wallet: BUYER_WALLET })
      const res = await convertPOST(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.success).toBe(true)
      expect(body.status).toBe('converted')
    })

    it('returns 401 without the buyer signature', async () => {
      const req = convertirReq({ pre_alert_id: 1, buyer_wallet: BUYER_WALLET }, { firmar: false })
      const res = await convertPOST(req)
      expect(res.status).toBe(401)
      expect((await res.json()).code).toBe('sin_firma')
    })

    it('returns 401 with an invalid signature', async () => {
      mockVerifyMessage.mockResolvedValueOnce(false)
      const req = convertirReq({ pre_alert_id: 1, buyer_wallet: BUYER_WALLET })
      const res = await convertPOST(req)
      expect(res.status).toBe(401)
      expect((await res.json()).code).toBe('firma_invalida')
    })

    it('rechaza el reenvío de la misma firma (nonce repetido)', async () => {
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1, status: 'reserved', buyer_wallet: BUYER_WALLET,
        conversion_deadline: '2026-12-31T00:00:00Z',
      })
      mockExecute.mockResolvedValue(undefined)
      const nonce = 'nonce-repetido-1'
      const req = () => convertirReq({ pre_alert_id: 1, buyer_wallet: BUYER_WALLET }, { nonce })
      expect((await convertPOST(req())).status).toBe(200)
      expect((await convertPOST(req())).status).toBe(401)
    })
  })

  // ==========================================================
  // GET /api/pre-alerts/queue
  // ==========================================================
  describe('GET /api/pre-alerts/queue', () => {
    it('returns 400 when wallet param is missing', async () => {
      const req = new Request('http://localhost/api/pre-alerts/queue') as any
      req.nextUrl = new URL('http://localhost/api/pre-alerts/queue')
      const res = await queueGET(req)
      expect(res.status).toBe(400)
    })

    it('returns 403 when wallet is not a documenter', async () => {
      process.env.DOCUMENTER_WALLETS = DOCUMENTER_WALLET
      const req = new Request(`http://localhost/api/pre-alerts/queue?wallet=0xunknown`) as any
      req.nextUrl = new URL(`http://localhost/api/pre-alerts/queue?wallet=0xunknown`)
      const res = await queueGET(req)
      expect(res.status).toBe(403)
    })

    it('returns 200 with converted pre-alerts for documenter', async () => {
      mockExecute.mockResolvedValue([
        {
          id: 1, json_data: { titulo: 'Test' }, source_urls: ['https://x.com'],
          source_summary: 'X', buyer_wallet: BUYER_WALLET,
          bought_at: '2026-06-17T00:00:00Z', converted_at: '2026-06-17T12:00:00Z', status: 'converted',
        },
      ])

      const req = new Request(`http://localhost/api/pre-alerts/queue?wallet=${DOCUMENTER_WALLET}`) as any
      req.nextUrl = new URL(`http://localhost/api/pre-alerts/queue?wallet=${DOCUMENTER_WALLET}`)
      const res = await queueGET(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.pending).toHaveLength(1)
      expect(body.total).toBe(1)
    })
  })

  // ==========================================================
  // POST /api/pre-alerts/[id]/score
  // ==========================================================
  describe('POST /api/pre-alerts/[id]/score', () => {
    const sig = '0xabc123'

    it('returns 400 when score or documenter_wallet missing', async () => {
      const req = new Request('http://localhost/api/pre-alerts/1/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const res = await scorePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(400)
    })

    it('returns 400 for invalid score (1)', async () => {
      const ts = Math.floor(Date.now() / 1000)
      const req = new Request('http://localhost/api/pre-alerts/1/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score: 1, documenter_wallet: DOCUMENTER_WALLET, timestamp: ts, signature: sig, feedback: 'test' }),
      })
      const res = await scorePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(400)
    })

    it('returns 403 when not a documenter', async () => {
      const ts = Math.floor(Date.now() / 1000)
      const req = new Request('http://localhost/api/pre-alerts/1/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score: 3, documenter_wallet: '0xunknown', timestamp: ts, signature: sig, feedback: 'test' }),
      })
      const res = await scorePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(403)
    })

    it('returns 404 when pre-alert not found', async () => {
      const ts = Math.floor(Date.now() / 1000)
      mockExecuteTakeFirst.mockResolvedValue(undefined)
      const req = new Request('http://localhost/api/pre-alerts/999/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score: 3, documenter_wallet: DOCUMENTER_WALLET, timestamp: ts, signature: sig, feedback: 'test' }),
      })
      const res = await scorePOST(req, { params: { id: '999' } })
      expect(res.status).toBe(404)
    })

    it('returns 409 when pre-alert is not converted', async () => {
      const ts = Math.floor(Date.now() / 1000)
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1, status: 'pending', buyer_wallet: BUYER_WALLET,
      })
      const req = new Request('http://localhost/api/pre-alerts/1/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score: 3, documenter_wallet: DOCUMENTER_WALLET, timestamp: ts, signature: sig, feedback: 'test' }),
      })
      const res = await scorePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(409)
    })

    it('returns 200 on rejection (score 0)', async () => {
      const ts = Math.floor(Date.now() / 1000)
      mockExecuteTakeFirst.mockResolvedValue({
        id: 1, status: 'converted', buyer_wallet: BUYER_WALLET,
      })
      mockExecute.mockResolvedValue(undefined)
      const req = new Request('http://localhost/api/pre-alerts/1/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: 0, documenter_wallet: DOCUMENTER_WALLET,
          feedback: 'Unreliable sources',
          timestamp: ts, signature: sig,
        }),
      })
      const res = await scorePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.status).toBe('rejected')
      expect(body.score).toBe(0)
      expect(body.citizen_reward).toBe('0 créditos')
    })

    it('acredita score × 100 créditos al comprador y no toca la cadena', async () => {
      const ts = Math.floor(Date.now() / 1000)
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'converted', buyer_wallet: BUYER_WALLET, origin: 'agent' })
        .mockResolvedValueOnce({ id: 21 })
        .mockResolvedValueOnce({ credits: 400 })
      mockExecute.mockResolvedValue(undefined)
      const req = new Request('http://localhost/api/pre-alerts/1/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: 4, documenter_wallet: DOCUMENTER_WALLET,
          feedback: 'Good documentation',
          timestamp: ts, signature: sig,
        }),
      })
      const res = await scorePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.status).toBe('paid')
      expect(body.score).toBe(4)
      expect(body.citizen_reward_credits).toBe(400)
      expect(body.citizen_reward).toBe('400 créditos')
    })
  })

  // ==========================================================
  // POST /api/pre-alerts/[id]/take
  // ==========================================================
  describe('POST /api/pre-alerts/[id]/take', () => {
    const older = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString()

    function makeTakeReq(overrides: Record<string, any> = {}) {
      const ts = overrides.timestamp ?? Math.floor(Date.now() / 1000)
      return new Request('http://localhost/api/pre-alerts/1/take', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documenter_wallet: overrides.documenter_wallet ?? DOCUMENTER_WALLET,
          timestamp: ts,
          signature: overrides.signature ?? '0xsig',
        }),
      })
    }

    it('returns 401 without signature fields', async () => {
      const req = new Request('http://localhost/api/pre-alerts/1/take', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const res = await takePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(401)
      expect((await res.json()).code).toBe('sin_firma')
    })

    it('returns 403 when the wallet is not a documenter', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      const req = makeTakeReq({ documenter_wallet: BUYER_WALLET })
      const res = await takePOST(req, { params: { id: '1' } })
      expect(res.status).toBe(403)
      expect((await res.json()).code).toBe('no_documenter')
    })

    it('returns 409 while the pre-alert is still in the market', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      mockExecuteTakeFirst.mockResolvedValueOnce({
        id: 1,
        status: 'pending',
        created_at: new Date().toISOString(),
      })
      const res = await takePOST(makeTakeReq(), { params: { id: '1' } })
      expect(res.status).toBe(409)
      const body = await res.json()
      expect(body.code).toBe('aun_en_mercado')
      expect(body.available_at).toBeTruthy()
    })

    it('takes a pending pre-alert after 30 days as a documenter alert', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      mockExecuteTakeFirst
        .mockResolvedValueOnce({ id: 1, status: 'pending', created_at: older })
        .mockResolvedValueOnce({ id: 1, status: 'converted' })
      const res = await takePOST(makeTakeReq(), { params: { id: '1' } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.status).toBe('converted')
      expect(body.origin).toBe('documenter')
      expect(body.taken_by).toBe(DOCUMENTER_WALLET.toLowerCase())
    })

    it('returns 409 when the pre-alert is no longer pending', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      mockExecuteTakeFirst.mockResolvedValueOnce({
        id: 1,
        status: 'reserved',
        created_at: older,
      })
      const res = await takePOST(makeTakeReq(), { params: { id: '1' } })
      expect(res.status).toBe(409)
      expect((await res.json()).code).toBe('no_disponible')
    })

    it('returns 404 when the pre-alert does not exist', async () => {
      mockVerifyMessage.mockResolvedValue(true)
      mockExecuteTakeFirst.mockResolvedValueOnce(null)
      const res = await takePOST(makeTakeReq(), { params: { id: '1' } })
      expect(res.status).toBe(404)
    })
  })

  // ==========================================================
  // GET /api/pre-alerts?takeable=1
  // ==========================================================
  describe('GET /api/pre-alerts?takeable=1', () => {
    it('returns 403 for a non-documenter wallet', async () => {
      const req = new Request(`http://localhost/api/pre-alerts?takeable=1&wallet=${BUYER_WALLET}`)
      const res = await alertsGET(req)
      expect(res.status).toBe(403)
      expect((await res.json()).code).toBe('no_documenter')
    })

    it('lists pending pre-alerts whose market period expired', async () => {
      mockExecuteTakeFirst.mockResolvedValueOnce({ total: '1' })
      mockExecute.mockResolvedValue([
        { id: 7, status: 'pending', titulo: 'Vieja', created_at: '2025-01-01T00:00:00Z' },
      ])
      const req = new Request(`http://localhost/api/pre-alerts?takeable=1&wallet=${DOCUMENTER_WALLET}`)
      const res = await alertsGET(req)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.total).toBe(1)
      expect(body.pre_alerts[0].id).toBe(7)
    })
  })
})
