# SIVeL 3 - Project Architecture

## Overview

SIVeL 3 is a Web3 protocol for the ethical and sustainable documentation of socio-political violence, operating live at **https://sivel.xyz**. The platform integrates an existing information system (`sivel2`) with new blockchain technologies to create an immutable and transparent record of cases, funded through a donation-based model with SLEARN cashback rewards.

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
        AG -->|publishPreAlert| PM
    end

    subgraph "sivel.xyz Platform"
        NX[Next.js Frontend]
        API[Next.js API Routes]
        DB[(PostgreSQL)]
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
        LT[learn.tg<br/>KYC + Courses]
        SS[stable-sl.pdJ.app<br/>SLEARN redemption]
    end

    CZ -->|views map + pre-alerts| NX
    CZ -->|buys pre-alert (credits)| API
    CZ -->|converts to alert| API
    DC -->|scores alert (EIP-191)| API
    DN -->|donates USDT| NX
    API -->|90% assignDonation| RD
    API -->|10% mintAndReserve| SL
    API -->|withdraw + releasePayment| RE
    API -->|verify KYC| LT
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
  - Interactive map with case visualization (Leaflet)
  - Pre-alert marketplace (🔎 markers, mode toggle Casos/PreAlertas)
  - Donation flow (USDT via the in-app or an external wallet, 90/10 split)
  - SLEARN cashback (10% of donation)
  - Documenter panel (queue + EIP-191 scoring)
  - Citizen dashboard (purchased pre-alerts)
  - SBT minting (Connector, Explorer, Donor tiers)
- **Authentication:** Wallet connection (in-app wallet first, external EIP-6963 as an option) + learn.tg KYC for sensitive actions

### 3. **Smart Contracts: `m contract:*` (apps/contracts/)**
- **Language:** Solidity ^0.8.20 (OpenZeppelin 5.x)
- **Network:** Celo Mainnet (42220) + Sepolia testnet (11142220)

| Contract | Address (Mainnet) | Purpose |
|----------|-------------------|---------|
| `SIVeL3RegionalDonationV2` | `0x563AbB7492bb496B9DD74d54D6daDd41374924E5` | Regional donations, withdraw to RewardEscrow |
| `SIVeL3PreAlertMarket` | `0x9aefBD59455efE0F7732638eF791f35F110ddB0c` | Pre-alert publishing and conversion (the $1 USDT purchase is legacy; buying now charges credits) |
| `SIVeL3RewardEscrow` | `0xBFD94B391882612425455305dc0c9b1eC41E155A` | Citizen reward payments (intermediary) |
| `PasosDeJesusCredentials` | _(pending)_ | ERC-1155 SBTs (roles + achievements) |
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

## Pre-Alert State Machine (MVP)

```
┌──────────┐    buy (credits)  ┌──────────┐    convertToAlert    ┌───────────────┐
│  Pending  │ ───────────────→ │ Reserved │ ──────────────────→ │ ConvertedByCit │
│ (🔎 grey) │ 60 credits (20 autor) │ (🔎 green)│ 7-day deadline │ (queue)        │
└──────────┘                   └──────────┘                     └───────┬───────┘
                                                                        │
                                              ┌─────────────────────────┘
                                              ▼
                                    ┌──────────────────┐
                                    │  Documenter scores │
                                    │  EIP-191 signature │
                                    │  0=reject, 2-5=pay │
                                    └────────┬─────────┘
                                             │
                              ┌──────────────┴──────────────┐
                              ▼                              ▼
                      ┌────────────┐                ┌────────────┐
                      │  Rejected   │                │    Paid     │
                      │  score=0    │                │  score=2-5  │
                      └────────────┘                │  score×100  │
                                                    │  credits    │
                                                    └────────────┘
```

States: `pending` → `reserved` → `converted` → `paid` / `rejected` / `published`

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
  │    │  buyer-signed convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce}
  │    ▼
  │  converted  → documenter scores 2-5 (0 = rejected) → paid to buyer_wallet in credits
  │
  └─ no buyer after PREALERT_TAKE_AFTER_DAYS (30 days)
       POST /api/pre-alerts/:id/take → documenter-signed tomar:{id}:{ts}
       ▼
     converted  (origin='documenter', publisher = the documenter, no citizen reward)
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
  │  buyer-signed convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce}
  ▼
converted  → documenter scores 2-5 (0 = rejected) → paid to buyer_wallet in credits
```

The site-side path asks the agent for the text and the case over the service channel
(`/api/revision/ingesta` + `/api/revision/extraer`) and stores the draft itself with
`publisher_wallet` = the citizen; notes are sent with `origen: "notas"` and are not
persisted in the agent. `/[locale]/proponer` is the UI and the map links to it.

A documenter's own alert (`POST /api/pre-alerts`, documenter-signed) is different: it is
born `converted` with `origin='documenter'`, never enters the market and pays no citizen
reward (the documenters' support is the monthly stipend).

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

## Key Technologies

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Main Backend | Rails + PostgreSQL | Centralized case data management |
| Smart Contracts | Solidity + `m contract:*` (OZ 5.x) | Marketplace, donations, rewards, SBTs |
| Frontend & API | Next.js + React + TypeScript | UI, map, donations, pre-alert marketplace |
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
| [#51](https://gitlab.com/pasosdeJesus/sivel3/-/issues/51) | On-chain buy/convert | Open |
| [#52](https://gitlab.com/pasosdeJesus/sivel3/-/issues/52) | SBT Documenter | Open |
| [#53](https://gitlab.com/pasosdeJesus/sivel3/-/issues/53) | Agent Phase 2 | Open |

---

> *"For the Lord loves justice"* (Psalm 37:28)
