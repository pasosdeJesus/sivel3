# SIVeL 3 Design Details

Operational and implementation decisions that put `VISION.md` into practice. The vision
document states principles, roles and the financial model; this document holds the
concrete parameters, rules and technical references. When this document and the code
differ, the open issues and the source code are authoritative.

Related documents:

- `VISION.md` / `VISION-es.md`: principles, roles and strategic vision.
- `apps/web/doc/API.md`: HTTP endpoints.
- `doc/environments.md`: environments, chains, wallets and `.env` variables.
- GitLab issues (https://gitlab.com/pasosdeJesus/sivel3/-/issues): requirement-by-requirement implementation notes.

## 1. Access tiers and limits

| Tier | Access | Current parameters | Audience |
| :---- | :---- | :---- | :---- |
| **Accredited victim** | Detail of every case where their person record is a victim, no quota, no credits; other operations charged normally | Keyed by the victim's `person_id` (`msip_persona.id`) in `sivel2_gen_victima` | Victims and verified relatives |
| **General public (no wallet)** | Free map (zoom and pan never limited) | Up to 5 filter changes/day and 3 case details/day while anonymous; then asks for a wallet; no credits | Occasional visitors |
| **General public (with wallet)** | Whole map, case details and free monthly allowance | Filter changes 2 credits each; case sheets after the monthly quota; 100 free credits reloaded to 100 on reconnection after a month since the last reload (not accumulable, balance never above 100 without purchases) | Users registered with a wallet |
| **Basic researcher** (verified wallet) | Professional fee + API | Purchased credits | Academics, journalists |
| **Professional** (verified wallet) | Expanded professional fee + full API | Purchased credits | NGOs, security companies |
| **Institutional** (verified wallet of the representative) | Custom (bulk export, priority support) | Purchased credits | Governments, universities |

Victim accreditation is performed by a documenter or by the operator, never self-declared
by the wallet. It is keyed by the `msip_persona.id` (`person_id`) the victim appears with
in `sivel2_gen_victima`; the accredited wallet can read `GET /api/cases/:id` for free for
every case where that `person_id` appears as a victim, and pays normally for other cases,
purchases and credit operations. The full API and authentication rules are in
`apps/web/doc/API.md` and the victim accreditation requirement.

Access rules:

- **The original news item is free at its source** (for now, the CINEP Data Bank with URLs
  such as `https://base.nocheyniebla.org/casos/<id>`). What spends credits is **structured
  access**: the case with metadata, filters, aggregates and export.
- **The confidential source** (citizens' notes, documenters, direct testimonies) is never
  revealed, not even to whoever buys credits or exports.
- **The free monthly allowance** is 100 credits per wallet, not accumulable: when the wallet
  reconnects (balance query, or lazily before a charged operation) and at least one month
  has passed since the last reload, the balance is topped up to 100 (leftover free credits
  do not accumulate; purchased credits keep their value). There is no calendar-month cron.
- **Accredited victims are exempt** from the allowance and from credits only for the detail
  of every case where their `person_id` is a victim.
- **The map is never limited**: zoom, pan, counts and aggregates are free and only
  rate-capped. Anonymous daily limits count filter changes and case details once each,
  not per tile or per request.
- **When the anonymous limits are spent** the site asks for a wallet; from there operations
  spend the 100 free monthly credits or purchased credits.

### Implementation status

Status snapshot as of 2026-12-16. When a row differs from the source code or open issues,
those are authoritative.

| Area | Status | Notes |
| :---- | :---- | :---- |
| Public map and case detail | Implemented | `/api/cases/datos-osm`, `/api/cases/counts`, `/api/cases/:id`, `/api/cases/ventana`; public window, 3 details/day anonymous, 16/24 per month with session, row caps and access notice |
| Pre-alert market and citizen proposals | Implemented | Off-chain states (`draft`/`pending`/`reserved`/`converted`/`paid`/`rejected`/`published`); signed proposals, buys, conversions and scores; 24 h author priority; documenter take after 30 days; public `/api/alerts` |
| Credits, quotas and paid operations | Implemented | `credit_ledger` via `lib/cobros.ts`; gas schedule; 100-credit monthly allowance; day pass, API pack, `/api/v1/cases`, structured case, JSON/XRLAT export, filter changes |
| SBT credentials | Implemented | `PasosDeJesusCredentials` ERC-1155; metadata, breakdown, leaderboard and wallet profile (`apps/web/doc/sbts.md`) |
| Regional donations and SLEARN cashback | Implemented | `POST /api/donations/assign`: 90% to `SIVeL3RegionalDonationV2`, 10% to SLEARN (22:1); regional balances reserved for documenter stipends |
| Unified tithe and transparency | Implemented | 5% church + 5% Restoration Fund obligations in `tithe_transfer`, pending retries, `GET /api/transparency/tithe` without `source_tx_hash` |
| Victim accreditation and fund | Implemented | Keyed by `person_id`, free detail of cases where the person is a victim, USDT welcome payout/queue in `victim_fund_payout` |
| Victim welcome bonus in credits | Pending definition | Only the USDT payout/queue is implemented (see §5) |
| Site session and requirement matrix | Implemented | SIWE `sivel3_sesion`, learn.tg claims, signed purchases and documenter signatures; credit purchases require the buyer EIP-191 signature |
| USDT credit purchase | Implemented, hidden | `POST /api/credits/purchase`; operator-gated via `TEST_BUY_CREDITS` / `SIVEL3_PURCHASE_WALLETS` until enabled; income-band prices |
| On-chain pre-alert purchase (1 USDT) | Legacy | Retired in favour of the credit ledger; `tx_hash` is still accepted as `prealerta:legacy_usdt` |
| Old paid human review + pre-alert | Superseded | Replaced by the `sin_caso` operator appeal (`POST /api/propuestas/apelacion`); no purchasable human review flow |
| Direct citizen alerts (without a pre-alert) | Planned | No endpoint or flow yet; https://gitlab.com/pasosdeJesus/sivel3/-/issues/50 |
| Country/role multipliers | Planned | No multiplier is applied yet (see §3) |
| Monthly income cap and surplus redistribution | Planned | $1,500/month cap and redistribution policy target, not implemented; https://gitlab.com/pasosdeJesus/sivel3/-/issues/75 |

## 2. Pre-alert market and proposals

A pre-alert moves from proposal to published case in these stages. The credit reward is paid **once**, when a documenter scores the alert 2–5. There are no additional rewards for pre-case or published case.

### 2.1 Stages

| Stage | State | Who sees it | Who buys it | Price | Reward |
|---|---|---|---|---|---|
| **Draft** | `draft` | Only the author | Author (24 h priority) | 20 credits (analysis already paid) + 20 to acquire = 40 total | — |
| **Pre-alert** | `pending` | Everyone: date and location | Anyone | 60 credits in the market | — |
| **Alert** | `reserved` → `converted` | Buyer: everything; others: date and location | Buyer (citizen or documenter) | Already paid | — |
| **Pre-case** | `paid` | Everyone: date and location; buyer: everything | — | — | 200–500 credits to the buyer, when the documenter scores 2–5 |
| **Published case** | `published` | Everyone: date, location, facts, alleged perpetrators, victims and acts | — | — | — |

### 2.2 Flow

```mermaid
flowchart TD
    A[Proposal: URL or notes] -->|20 credits| B[Automatic analysis]
    B -->|Agent fails or duplicate| R1[Refund 20 credits]
    B -->|No case| R2[No refund + operator appeal]
    B -->|Case found| C[Draft: 24 h priority window]
    C -->|Author buys: +20 credits| D[Reserved]
    C -->|Not bought in 24 h or author releases| E[Pending in market]
    E -->|Anyone buys: 60 credits| D
    D -->|Buyer submits alert| F[Converted]
    F -->|Documenter scores 2–5| G[Paid + reward 200–500 credits]
    F -->|Documenter scores 0| H[Rejected]
    F -->|Documenter publishes| I[Published]
```

### 2.3 Prices

| Operation | Credits | What it includes |
|---|---|---|
| Send proposal (URL or notes) | **20** | Automatic AI analysis; refunded if the agent fails or the case is already duplicated, not refunded on `sin_caso` (which offers an operator appeal) |
| Acquire the author's pre-alert (24 h priority) | **20** additional | 40 total versus 60 in the market; 24 h priority |
| Buying a pre-alert in the market | **60** | Full view of the proposed case |
| Reward for a verified alert | **200–500** | Score 2–5; incentive, not income |

### 2.4 Rules

- **The reward is paid when the documenter scores the alert** (score 2–5). There is no reward for pre-case or published case.
- **The author's priority window** is 24 h. If the author does not buy within that period, the pre-alert goes to the general market at 60 credits.
- **The buyer** is the wallet that pays for and converts the alert (a documenter can buy too). Documenter-only paths are separate: a documenter's own alert (`POST /api/pre-alerts`, signed) is born `converted` with `origin='documenter'` and pays no citizen reward, and `POST /api/pre-alerts/:id/take` converts an expired market pre-alert to `converted` with `origin='documenter'` after 30 days.
- **Score 0** rejects the alert, with no reward.
- **The reward is an incentive, never income**: each purchase pays more than it charges (60 credits purchase vs. 200–500 reward), and the system issues credits that are spent within the platform.
- **The agent's pre-alert** (`origin='agente'`) is born directly in the market (`pending`), with no priority window, and anyone can buy it.
- **The old paid human review + pre-alert flow** is superseded by the `sin_caso` operator appeal notification (`POST /api/propuestas/apelacion`); no purchasable human review flow is implemented.

### 2.5 References

- https://gitlab.com/pasosdeJesus/sivel3/-/issues/72: design of pre-alerts paid and rewarded in credits.
- `lib/creditos.ts`: credit ledger.
- `app/api/pre-alerts/[id]/buy/route.ts`: pre-alert purchase.
- `app/api/pre-alerts/[id]/score/route.ts`: documenter scoring and reward.


## 3. Credit operation gas schedule

Inspired by EVM gas: each operation has a cost measured by the resource it consumes,
and **it is only charged if the operation succeeds**.

| Operation | Credits | What it includes |
| :---- | :---- | :---- |
| Map with filters and aggregates | **0** (rate capped) | Public shop window; zoom and pan free |
| Filter change | **2** with wallet; **5/day free** without wallet | Anonymous: 5 applied changes/day per IP; with wallet: 2 credits per applied change; only when the filter changes, not on pan or zoom |
| Case sheet | **4** | Date, location, facts, alleged perpetrators, number of victims, acts with category and sources; after the monthly free quota of the wallet (16, or 24 verified) |
| Structured case | **10** | The case sheet plus victim records (affiliation, social sector, profession, age range, sex, sexual orientation, ethnicity, church, organization, armed organization, state link, children, notes), collective victims, acts with alleged perpetrator, context and observations. Names only if the victim did not ask for anonymity; the document is not published |
| Export (JSON or XRLAT) | **50** | The structured case, serialized |
| Consultation day | **300** | 24 h without counting per case (reference: CINEP press archive, COP 12,000/day) |
| API | **0.5 per call; 500 per 1,000** | Automated access |
| Send proposal (URL or notes) | **20** | Automatic AI analysis; refunded if the agent fails or the case is already duplicated, not refunded on `sin_caso` (which offers an operator appeal) |
| Acquire the author's pre-alert (24 h) | **20** | Additional to the 20 of the analysis (40 total versus 60 in the market); 24 h priority |
| Buying a pre-alert in the market | **60** | Full view of the proposed case |
| Reward for a verified alert | **200–500** | Score 2–5; incentive, not income |

Gas rules:

- Every wallet receives **100 free credits per month** (not accumulable): when the wallet
  reconnects and at least one month has passed since the last reload, the balance is topped
  up to 100, so without purchases it never exceeds 100.
- Accredited victims are exempt only from the detail of cases where their `person_id` is a
  victim.
- The debit happens when the operation completes, with an idempotent reference scoped to
  the wallet; every debit stores the rule applied and the **version of the table** (like an
  EVM gas schedule).
- Country and role are planned to multiply the gas, not the unit; no multiplier is
  implemented yet. learn.tg already returns `countryId` (passport nationality) in its
  verification; SIVeL 3's `/api/verify` currently discards the country on purpose (data
  minimization), so it would have to be extended for professional users.
- There are no refunds, except the proposal analysis when the agent fails or the case is
  already duplicated.
- Anonymous visitors have their own daily limits without credits: **3 case details** and
  **5 filter changes per day**.

## 4. Buying credits

- Credits are bought with USDT through `POST /api/credits/purchase`, which requires
  `CREDITS_TREASURY_ADDRESS` before being enabled.
- The purchase is **hidden** (2026-12-14) and enabled only for wallets in
  `TEST_BUY_CREDITS`, or in the temporary test whitelist `SIVEL3_PURCHASE_WALLETS` when
  defined.
- Free, earned or granted credits can be spent without any whitelist.
- Later, USDT may be acquired with Nequi-Bancolombia through an outsourced service.

### Credit purchase pricing

The credit purchase price varies with the income band published by learn.tg
(`gniBand` + `bandCutsVersion`): the price is `gniBandAverage ÷ 25,541.21` USDT per 100
credits, rounded to 0.05 and floored at 0.10. With 2026-11 data this gives 0.10 · 0.15 ·
0.35 · 1.00 · 2.75, and 3.05 when unverified (10% over the most expensive band).

`gniBandAverage` is the average GNI of the countries in the band, so SIVeL 3 never receives
the country or the exact GNI. The divisor is the band-4 average, chosen so that Colombia
pays 1.00 USDT per 100 credits. Operations cost the same credits worldwide and the reward
stays at 200–500 credits. That USDT from buying credits is what is split according to the
table in `VISION.md` §6.

## 5. Victim fund

The Restoration Fund receives the 5% tithe from credit purchase income and also funds
victim support. An accredited victim receives a welcome payout of up to 5 USDT by default
(`VICTIM_FUND_PAYOUT_USDT`, the configured value is capped at 5 USDT); if the fund has
balance, the payout is sent when the victim is accredited. If the fund is short or its key
is not configured, the victim waits in the `victim_fund_payout` queue. The queue is
retried when the fund receives new income, on the next accreditation, or through
`POST /api/victims/fund/process` with `x-credits-secret`. Stale claims in `pagando` are
recovered after a timeout by checking the transaction hash. A welcome bonus in credits is
still pending definition.

Implementation details, migrations and invariants are in the corresponding requirements
and in `lib/fondos.ts`.

## 6. Financial distribution implementation

- The split in `VISION.md` §6 is calculated on the income from credit purchases; the USDT
  reaches the project treasury (`CREDITS_TREASURY_ADDRESS`) and the operator distributes it
  according to the table.
- `SIVeL3RegionalDonationV2` keeps each region's balance and `withdraw` releases it to the
  destination the operator chooses; **that is donation money**, reserved for the stipends
  of the documenters of that region.
- **Unified tithe implementation (2026-12-16):** each verified credit purchase records two
  idempotent obligations in `tithe_transfer` (one per `(source tx, kind)`) and attempts
  their transfer from the treasury (`CREDITS_TREASURY_PRIVATE_KEY`, falling back to
  `PRIVATE_KEY`, whose derived address must match `CREDITS_TREASURY_ADDRESS`): **5% to
  learn.tg's church fund wallet** (`LEARNTG_CHURCH_FUND_ADDRESS`, address only) and **5%
  to the Restoration Fund wallet** derived from `RESTORATION_FUND_PRIVATE_KEY`. If an
  address or key is missing or the transfer fails, the row stays `pendiente` and the
  purchase is never lost. Pending tithe rows are retried on the next credit purchase and
  through `POST /api/credits/tithe/process` with `x-credits-secret`; stale claims in
  `enviando` are recovered after a timeout by checking the transaction hash. Regional
  donations keep their 10% SLEARN + 90% region split and do not enter the tithe.
- The **cap mechanism** in `VISION.md` §6 (redistribution of the excess over $1,500
  USD/month for PdJ) is a policy target and is not implemented yet; see
  https://gitlab.com/pasosdeJesus/sivel3/-/issues/75.
- Rewards to citizens (200–500 credits per verified alert) are credited in the ledger,
  with no on-chain transaction and without touching `SIVeL3RewardEscrow`.

## 7. Export and license

**Cases** are CC BY and therefore can be exported and copied (with the request that the
license not be changed); what does not allow copying is the **CINEP press archive**, which
is another matter.

## 8. Canonical credit endpoints

There are no compatibility aliases: the old upstream names `/api/cases/:id/estructurado`,
`/api/cases/:id/exportar` and `/api/credits/consulta` were removed, and the generic
`/api/credits/use` endpoint was also removed. All charges go through `lib/cobros.ts`
(`cobrarOperacion`: monthly reload check + `gastar` with rule, gas version and a
wallet-scoped idempotent reference).

- **Structured case**: `GET /api/cases/:id/structured` uses `lib/casoEstructurado.ts`
  (victim records with names unless marked anonymized; no press sources) and charges
  10 credits per call unless an `idempotency-key` is sent.
- **Export**: `GET /api/cases/:id/export` uses `lib/exportacion.ts` and emits the relato
  JSON (`doc/relato.schema.json`) or the XRLAT XML of DTD `relatos-099`, charging 50 credits
  per call unless an `idempotency-key` is sent.
- **Consultation day**: `GET/POST /api/credits/day-pass` uses `credit_day_pass` and
  charges 300 credits, enabling 24 h without per-case quota or detail charges. A repeated
  reference does not renew the pass (`duplicada: true`); it returns the current pass state.
- **API pack**: `GET/POST /api/credits/api-pack` charges 500 credits for 1,000 calls and
  returns one API key per purchase; a repeated reference answers `409
  referencia_repetida` and does not create another key.
- **Tithe transparency**: `GET /api/transparency/tithe` exposes `tithe_transfer` rows
  (amount, destination, status and transfer hash; never `source_tx_hash`), with no personal
  data. API pack and day pass charge and side effect run in one DB transaction.
