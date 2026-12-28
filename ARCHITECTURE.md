# SIVeL 3 - Project Architecture

## Overview

SIVeL 3 is a Web3 protocol for the ethical and sustainable documentation of socio-political violence, operating live at **https://sivel.xyz**. The platform integrates an existing information system (`sivel2`) with new blockchain technologies to create an immutable and transparent record of cases. Its hybrid funding model combines regional USDT donations (with SLEARN cashback), a credit ledger charged per operation, a pre-alert market and institutional API access.

---

## System Architecture Diagram

```mermaid
graph TD
    subgraph Users
        CZ[Citizen]
        DC[Documenter]
        DN[Donor]
    end

    subgraph "sivel3agent (AI)"
        AG[AI Agent]
    end

    subgraph "sivel.xyz Platform"
        NX[Next.js Frontend]
        API[Next.js API Routes]
        DB[(PostgreSQL<br/>cases, pre_alert, credits, tithe)]
        S2[Sivel 2 Rails]
    end

    subgraph "Celo Blockchain"
        RD[SIVeL3RegionalDonationV2]
        PM[SIVeL3PreAlertMarket]
        RE[SIVeL3RewardEscrow]
        CR[PasosDeJesusCredentials]
        SL[SLEARN Token]
    end

    subgraph "Ecosystem"
        LT[learn.tg<br/>KYC, claims + courses]
        SS[stable-sl.pdJ.app<br/>SLEARN redemption]
    end

    CZ -->|views map, pays credits| NX
    CZ -->|proposes URL/notes or buys pre-alert| API
    DC -->|signs scores, publishes alerts| API
    DN -->|donates USDT| NX
    AG -->|signed pre-alert sync| API
    API -->|90% assignDonation| RD
    API -->|10% mintAndReserve| SL
    API -->|legacy USDT rewards| RE
    API -->|verify KYC / claims| LT
    NX -->|SBT minting| CR
    SS -->|redeem SLEARN| SL

    style PM fill:#f9f,stroke:#333
    style RE fill:#f9f,stroke:#333
    style SL fill:#fca,stroke:#333
    style LT fill:#bbf,stroke:#333
```

## Architecture Stack

### 1. **Main Backend: Sivel 2 (Legacy)**
- **Framework:** Ruby on Rails
- **Database:** PostgreSQL (shared with Next.js)
- **Purpose:** Centralized case data management. Persists violence cases, regions, and reference data.
- **Based on:** MSIP and cor1440_gen frameworks.
- **Status:** Read-only from Next.js perspective. Gradual migration to `@pasosdejesus/m`.

### 2. **Frontend & API: Next.js (apps/web/)**
- **Framework:** Next.js App Router + React + TypeScript
- **Database:** PostgreSQL via Kysely (shared with sivel2)
- **Key features:**
  - Interactive map with case visualization (Leaflet), public corpus window, server-side cells/markers and anonymous/wallet quotas
  - Pre-alert marketplace (🔎 markers, mode toggle Casos/PreAlertas), citizen proposals, priority window, documenter queue and signed scoring
  - Credits ledger with gas schedule, 100-credit monthly allowance, API pack, structured case and JSON/XRLAT export
  - Donation flow (USDT via the in-app or an external wallet, 90/10 split) and SLEARN cashback (10% of donation)
  - Victim accreditation and Restoration Fund payout queue
  - Public tithe transparency (`/api/transparency/tithe`)
  - Documenter panel, citizen dashboard, public alerts (`/api/alerts`) and proposal UI (`/[locale]/proponer`)
  - SBT minting (Connector, Explorer, Donor tiers)
- **Authentication:** Wallet connection (in-app wallet first, external EIP-6963 as an option), site session (SIWE cookie), EIP-191 citizen/documenter signatures and learn.tg KYC/claims

### 3. **Smart Contracts: `m contract:*` (apps/contracts/)**
- **Language:** Solidity ^0.8.20 (OpenZeppelin 5.x)
- **Network:** Celo Mainnet (42220) + Sepolia testnet (11142220)

| Contract | Address (Mainnet) | Purpose |
|----------|-------------------|---------|
| `SIVeL3RegionalDonationV2` | `0x563AbB7492bb496B9DD74d54D6daDd41374924E5` | Regional donation balances (90% of each donation), public per region and reserved for regional documenter stipends |
| `SIVeL3PreAlertMarket` | `0x9aefBD59455efE0F7732638eF791f35F110ddB0c` | Legacy on-chain pre-alert publishing/conversion and 1 USDT purchase; current purchases are charged in credits off-chain |
| `SIVeL3RewardEscrow` | `0xBFD94B391882612425455305dc0c9b1eC41E155A` | Legacy USDT reward path; citizen rewards are now credited in the off-chain credit ledger |
| `PasosDeJesusCredentials` | resolved from `apps/contracts/deployments/PasosDeJesusCredentials/<network>.json` | ERC-1155 SBTs (roles + achievements) |
| `SLEARN` | `0x27fd41Bea85C39254f2B12789eB37a1543152CC1` | Cashback token (22 SLEARN = 1 USDT) |

### 4. **AI Agent: sivel3agent**
- **Framework:** Node.js + LLM (internal, see sivel3agent)
- **Registration:** ERC-8004 (token ID 9330)
- **Purpose:** Autonomous monitoring of news sources → pre-alert generation → on-chain publishing
- **Status:** Base pipeline operational (scraper, LLM extraction, cron). Remaining: deduplication, classification, GPU infra (see https://gitlab.com/pasosdeJesus/sivel3/-/issues/53)

### 5. **Ecosystem Integration**
- **learn.tg:** KYC verification (EIP-191), premium SBTs, SLEARN course payments
- **stable-sl.pdJ.app:** SLEARN → Leones/USDT redemption (post premium course SBT)

---

## Pre-Alert State Machine

```
draft ──author buys 20 credits──→ reserved ──convert request + case editor save──→ converted ──score 0──→ rejected
  │                                                              ├──score 2–5──→ paid (score × 100 credits)
  │                                                              └──documenter publishes──→ published
  └──24 h or author releases──→ pending ──anyone buys 60──→ reserved
                                  └──documenter takes after 30 days──→ converted (origin='documenter', no reward)
                                                     │  editor pre-case (POST /api/casos) ──→ paid (pre-case, no auto-publish)
```

States: `draft` → `pending`/`reserved` → `converted` → `paid` / `rejected` / `published`.
The case editor (`/[locale]/casos/nuevo?prealerta=<id>` and `/[locale]/casos/[id]/editar`,
with `POST /api/casos`, `GET`/`PUT /api/casos/[id]` and `GET /api/casos/catalogos`) creates
the `sivel2_gen_caso`, links `pre_alert.caso_id` and validates/persists with
`generated-sivel3_engine` inside one transaction.

---

## Credits, Quotas and Tithe

- **Ledger:** `credit_ledger` is the source of truth; debits and credits are idempotent by
  `(wallet, reference)`, never go negative, and store `gas_version` and `rule` (plus
  `usdt_micro` on credit purchases). All charges go through `lib/cobros.ts`.
- **Allowance:** each wallet receives 100 free credits, reloaded up to 100 on reconnection
  after a month since the last reload (not accumulable).
- **Quotas:** anonymous visitors get 3 case details/day and 5 applied filter changes/day;
  wallets with a session pay 10 credits per case detail and 2 credits per applied filter
  change. The map, counts, zoom and pan are never limited.
- **Operations:** case sheet 10 credits with wallet (anonymous 3/day free), structured case 10, export 50, day
  pass 300 (24 h), API pack 500 (1,000 calls), proposal analysis 20, author pre-alert 20,
  market pre-alert 60, verified-alert reward `score × 100` (200–500).
- **Unified tithe:** each verified credit purchase records two idempotent obligations in
  `tithe_transfer` (5% to learn.tg's church fund wallet and 5% to the Restoration Fund
  wallet); pending rows are retried on purchase and via `POST /api/credits/tithe/process`.
  `GET /api/transparency/tithe` publishes the ledger without `source_tx_hash`.
- **Victims:** `victim_accreditation` is keyed by `person_id`; accredited victims read the
  detail of cases where they appear as victims for free. The Restoration Fund pays a
  welcome USDT payout (up to 5 USDT) or queues it in `victim_fund_payout`, retried via
  `POST /api/victims/fund/process`.
- **Full parameters:** see `doc/design.md`.

---

## Donation Flow

```
User sends USDT → sivel.xyz wallet (NEXT_PUBLIC_ADDRESS)
  │
  ▼
POST /api/donations/assign
  ├── Verify on-chain transfer (Viem)
  ├── 10% → SLEARN contract → mintAndReserve(donor, reserve amount)
  │     → SLEARN minted at 22:1 (1 USDT of reserve = 22 SLEARN)
  ├── 90% → RegionalDonationV2 → assignDonation()
  ├── Mint donor SBTs (Connector, Donor tiers)
  └── Toast: SLEARN cashback + link to learn.tg
```

---

## Pre-alert Lifecycle

An automatic pre-alert (agent-signed `POST /api/pre-alerts/sync` **without** `citizen_wallet`)
is born `pending` and enters the market until a citizen buys it or a documenter takes it:

```
pending  (visible to any connected wallet, R-#46)
  ├─ citizen pays 60 credits in the market (20 for the author during the 24 h priority window)
  │    POST /api/pre-alerts/:id/buy → buyer-signed purchase, debits credits (no tx_hash needed)
  │    ▼
  │  reserved  (buyer_wallet = payer, 7-day conversion deadline)
  │    │  buyer-signed convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce} → keeps reserved, returns editor_url
  │    │  POST /api/casos (SIWE session + case editor): creates the linked case, charges conversion once
  │    ▼
  │  converted  → documenter scores 2-5 (0 = rejected) → paid to buyer_wallet in credits
  │
  └─ no buyer after PREALERT_TAKE_AFTER_DAYS (30 days)
       POST /api/pre-alerts/:id/take → documenter-signed tomar:{id}:{ts}
       ▼
     converted  (origin='documenter', publisher = the documenter, no citizen reward)
       │  editor pre-case: POST /api/casos (SIWE session of the documenter)
       ▼
     paid  (pre-case linked, not auto-published; review publishes it)
```

Citizen proposal (`POST /api/propuestas`, citizen-signed; also agent-signed
`POST /api/pre-alerts/sync` with `citizen_wallet`):

```
draft  (private to the publisher, max 5 per wallet/day, expires in 24 h)
  │  POST /api/propuestas: 20 credits for the agent analysis
  ▼
author has 24 h to acquire the found pre-alert for 20 more credits
  │  POST /api/pre-alerts/:id/buy (buyer-signed, ledger reference prealerta:<id>)
  ▼
reserved  (buyer_wallet = payer, 7-day conversion deadline)
  │  buyer-signed convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce} → editor_url
  │  POST /api/casos (SIWE session + case editor): linked case, conversion charged once
  ▼
converted  → documenter scores 2-5 (0 = rejected) → paid to buyer_wallet in credits
```

The site-side path asks the agent for the text and the case over the service channel
(`/api/revision/ingesta` + `/api/revision/extraer`) and stores the draft itself with
`publisher_wallet` = the citizen; notes are sent with `origen: "notas"` and are not
persisted in the agent. `/[locale]/proponer` is the UI and the map links to it.

A documenter's own alert (`POST /api/pre-alerts`, documenter-signed) is different: it is
born `converted` with `origin='documenter'`, never enters the market and pays no citizen
reward (the documenters' support is the monthly stipend); the documenter opens the same
case editor to build and link the pre-case, which then moves the alert to `paid`.

---

## Reward Payment Flow (Documenter Scoring)

```
Documenter submits score (EIP-191 signed)
  │
  ▼
POST /api/pre-alerts/:id/score
  ├── Verify EIP-191 signature (verifyMessage)
  ├── Check the documenter role (DOCUMENTER_WALLETS today; R-#52 database role)
  ├── If score=0: reject (no reward)
  └── If score=2-5:
        ├── acreditar(buyer_wallet, score × 100, 'recompensa:prealerta:<id>')
        ├── Ledger row stores gas_version and rule; no on-chain transaction
        └── Status → paid
```

The reward no longer touches `RegionalDonationV2` or `RewardEscrow`: those stay for
donations and for the legacy USDT flow. Regional donations are reserved for the
documenters' stipends of that region, and the 20/30/30/5/5/10 split applies to
credit and subscription income (`VISION.md` §6).

---

## Security Practices

- **Open Source for Public Auditing:** The source code of SIVeL is open and auditable by the community.
- **Continuous Security Audits:** Especially for smart contracts and backend services.
- **Recommended Secure Platform:** We contribute to the development of **`Aprendiendo de Jesús` (adJ)**, based on OpenBSD. In its default configuration, all databases and backups are encrypted.
- **Client-Side Security:** We strongly recommend users connect through secure operating systems (e.g., Ubuntu or other Linux distributions).
- **Confidentiality of citizen notes:** notes provided by citizens are direct sources; they are stored encrypted at rest in `pre_alert_note` with XChaCha20-Poly1305 (libsodium of adJ, `SIVEL3_NOTES_KEY`), never written to logs or public APIs, and only readable by the operator and the documenter reviewing/scoring the alert. Implementation details are in `doc/design.md`.

A critical security failure is one that can be exploited on the stable version of our software when operating on the recommended platform (default configuration of `adJ`, available at http://aprendiendo.pasosDeJesus.org).

---

## Key Technologies

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Main Backend | Rails + PostgreSQL | Centralized case data management |
| Smart Contracts | Solidity + `m contract:*` (OZ 5.x) | Marketplace, donations, rewards, SBTs |
| Frontend & API | Next.js + React + TypeScript | UI, map, donations, pre-alert marketplace, credits, quotas, transparency |
| Credits & quotas | PostgreSQL (`credit_ledger`, `quota_uso`, `tithe_transfer`, victim fund tables) | Per-operation gas, monthly allowance, anonymous limits, unified tithe |
| Blockchain | Celo | Immutable record + payments |
| Map | Leaflet + markerCluster | Geo-referenced visualization |
| AI Agent | Node.js + LLM (internal) | Pre-alert generation from news |
| KYC | learn.tg (Self protocol) | Citizen verification |
| Wallet | In-app (`@pasosdejesus/m/wallet`) + external EIP-6963 | Self-custodied in-app first; external wallet optional (no vendor kit) |
| Signatures & session primitives | `@pasosdejesus/m/auth/*` | EIP-191 action signatures (window + single-use nonce), the service-channel message and the HMAC signed cookie are shared with learn.tg and sivel3agent ([R-#82](https://gitlab.com/pasosDeJesus/m/-/work_items/82)); each app keeps its database, allowlists and roles |

---

## Architecture Decisions

| Decision | Rationale |
|----------|-----------|
| Donation 90/10 split | 10% SLEARN cashback incentivizes donors; 90% funds regional documentation |
| Pre-alert price in credits | Anti-spam, accessible, and the price can vary per country and role; the $1 USDT transfer stays as a legacy path |
| Off-chain credits and quotas | Variable prices and per-operation gas fit a PostgreSQL ledger, not fixed on-chain transfers; the chain keeps donations and SBTs |
| Unified tithe in `tithe_transfer` | 5% church + 5% Restoration Fund are auditable and retryable without blocking a credit purchase |
| EIP-191 documenter signatures | Prevents reward fraud without sessions. Compatible with MetaMask/OneKey |
| Off-chain state machine | Cheaper (no gas), flexible. Blockchain certifies only purchase + payment |
| Separate RewardEscrow contract | Clean separation: RegionalDonation = incoming, RewardEscrow = outgoing |
| SLEARN from contractAddresses.ts | Single source of truth, no env var dependency |
| On-chain purchase of pre-alerts | Retired in favour of the credit ledger: a variable price does not fit a fixed 1 USDT transfer, and the contract cannot see bands or roles. See https://gitlab.com/pasosdeJesus/sivel3/-/issues/72 |

---

## Key Issue References

| Issue | Title | Status |
|-------|-------|--------|
| [#36](https://gitlab.com/pasosdeJesus/sivel3/-/issues/36) | AI Agent Epic (MVP) | Closed (MVP) |
| [#39](https://gitlab.com/pasosdeJesus/sivel3/-/issues/39) | SLEARN Cashback | Closed |
| [#43](https://gitlab.com/pasosdeJesus/sivel3/-/issues/43) | PreAlertMarket.sol | Closed |
| [#44](https://gitlab.com/pasosdeJesus/sivel3/-/issues/44) | API Endpoints | Closed |
| [#47](https://gitlab.com/pasosdeJesus/sivel3/-/issues/47) | RewardEscrow | Closed |
| [#48](https://gitlab.com/pasosdeJesus/sivel3/-/issues/48) | Frontend MVP | Closed |
| [#49](https://gitlab.com/pasosdeJesus/sivel3/-/issues/49) | Citizen Auth | Closed (risk accepted) |
| [#51](https://gitlab.com/pasosdeJesus/sivel3/-/issues/51) | On-chain buy/convert | Open (legacy USDT path; current purchases use credits) |
| [#52](https://gitlab.com/pasosdeJesus/sivel3/-/issues/52) | SBT Documenter | Open |
| [#53](https://gitlab.com/pasosdeJesus/sivel3/-/issues/53) | Agent Phase 2 | Open |

---

> *"For the Lord loves justice"* (Psalm 37:28)
