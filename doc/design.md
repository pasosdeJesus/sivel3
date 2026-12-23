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
|---|---|---|---|
| **General public (no wallet)** | Free map (zoom and pan never limited) | Up to 5 filter changes/day and 3 case details/day while anonymous; then asks for a wallet; no credits | Occasional visitors |
| **General public (unverified wallet)** | Whole map, case details and free monthly allowance; cannot buy credits | 16 free case details/month with a session, then 10 credits each; filter changes 2 credits each; max. 100 free credits reloaded to 100 on reconnection after a month since the last reload (not accumulable, balance never above 100 without purchases) | Wallet users without learn.tg verification |
| **General public (verified wallet)** | Same as an unverified wallet plus credit purchases at the income-band price and a welcome bonus of 400 credits | 24 free case details/month with a session; welcome bonus of 400 credits; max. 100 free credits reloaded monthly as above | Wallet users verified in learn.tg |
| **Citizens (report)** | Any wallet, verified or not: propose pre-alerts | Proposal costs 50 credits for automatic analysis (refunded if the agent fails or the case is duplicated) | Any wallet user (verified or not) |
| **Citizens (review)** | Buy pre-alerts, review them and receive USDT rewards | Requires learn.tg verification; reward of 2–5 USDT from the regional fund (equal to the score), or credits if there is no USDT, when a documenter verifies the alert (score 2–5) | Wallet users verified in learn.tg |
| **Accredited victim** | Detail of every case where their person record is a victim, no quota, no credits; other operations charged normally | Requires learn.tg verification first; keyed by the victim's `person_id` (`msip_persona.id`) in `sivel2_gen_victima` | Victims and verified relatives |
| **Basic researcher** (verified wallet) | Professional fee | Purchased credits | Academics, journalists |
| **Professional** (verified wallet) | Expanded professional fee | Purchased credits | NGOs, security companies |
| **Institutional** (verified wallet of the representative) | Custom (bulk export, priority support) | Purchased credits | Governments, universities |
| **Documenters** | Investigate citizen alerts, turn them into structured cases, take part in peer review; buy pre-alerts under the same conditions as any wallet | Higher monthly credit quota plus USDT compensation from the regional fund; per-case payment depends on whether they start from an alert or a pre-alert; monthly payment capped by the stipend; parameters in §6 | Documenters (role depends on effective work, not only trust) |
| **Operator (Pasos de Jesús)** | Operates the platform, the AI agent and the regional funds | 30% of credit purchases, capped at $1,500 USD/month | Pasos de Jesús |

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
- Proposing pre-alerts is anonymous (any wallet, verified or not). Buying a 
  pre-alert, buying credits and receiving USDT rewards require learn.tg verification;
  an unverified wallet keeps the free allowance but has no credit purchase tariff.
- **Accredited victims are exempt** from the allowance and from credits only for the detail
  of every case where their `person_id` is a victim.
- **The map is never limited**: zoom, pan and its count aggregates are free and only
  rate-capped. Anonymous daily limits count filter changes and case details once each,
  not per tile or per request.
- **When the anonymous limits are spent** the site asks for a wallet; from there wallets
  have their monthly free case-sheet quota and the 100 free monthly credits, and operations
  beyond those spend purchased credits.

### Implementation status

Status snapshot as of 2026-12-17. When a row differs from the source code or open issues,
those are authoritative.

| Area | Status | Notes |
| :---- | :---- | :---- |
| Public map and case detail | Implemented | `/api/cases/datos-osm`, `/api/cases/counts`, `/api/cases/:id`, `/api/cases/ventana`; public window, 3 details/day anonymous, 16/24 per month with session, row caps and access notice |
| Pre-alert market and citizen proposals | Implemented | Off-chain states (`draft`/`pending`/`reserved`/`converted`/`paid`/`rejected`/`published`); signed proposals, buys, conversions and scores; 24 h author priority; documenter take after 30 days; public `/api/alerts` |
| Credits, quotas and paid operations | Implemented | `credit_ledger` via `lib/cobros.ts`; gas schedule; 100-credit monthly allowance;  structured case, JSON/XRLAT export, filter changes |
| SBT credentials | Implemented | `PasosDeJesusCredentials` ERC-1155; metadata, breakdown, leaderboard and wallet profile (`apps/web/doc/sbts.md`) |
| Regional donations and SLEARN cashback | Implemented | `POST /api/donations/assign`: 90% to `SIVeL3RegionalDonationV2`, 10% to SLEARN (22:1); regional balances are kept separate per region inside the contract |
| Unified tithe and transparency | Implemented | Current code: 10% church + 10% Restoration Fund obligations in `tithe_transfer`, pending retries, `GET /api/transparency/tithe` without `source_tx_hash` |
| 10% + 10% tithe and 30% regional share | Implemented | 10% church, 10% Restoration Fund and 30% regional share per verified credit purchase (`regional_share_transfer`); pending rows retried by `POST /api/regions/payouts/process` |
| Victim accreditation and fund | Implemented | Keyed by `person_id`, free detail of cases where the person is a victim, USDT welcome payout/queue in `victim_fund_payout` |
| Victim learn.tg verification prerequisite | Implemented | `VISION.md` §3.1 requires the wallet to be verified in learn.tg before accreditation; `POST /api/victims/accreditation` rejects unverified wallets with `403 missing_claim:passport_consistent` |
| Verified-wallet welcome bonus in credits | Implemented | `VISION.md` §3.1; a verified wallet receives the one-time 400-credit bonus when querying `GET /api/credits/balance` (idempotent reference `bienvenida:<wallet>`) |
| Regional fund rewards and documenter compensation | Implemented (code and tests) | `VISION.md` §3.1/§4/§5: USDT from the regional fund (`withdraw` of `SIVeL3RegionalDonationV2`) with credits fallback; documenter per-case payment 7 − score USDT from an alert (score 5 → 2 USDT, score 3 → 4 USDT) or 6 USDT from a pre-alert, capped monthly by the stipend (300 USDT by default); auditable in `regional_payout`, pending retries via `POST /api/regions/payouts/process`; validated on `celoSepolia` 2026-12-20 with a real 5 USDT citizen reward (tx `0xc20ddaced50d86015235bd470fde0b501a35df0f7fdd0fd030c537fcd9214e1e`) |
| Site session and requirement matrix | Implemented | SIWE `sivel3_sesion`, learn.tg claims, signed purchases and documenter signatures; credit purchases require the buyer EIP-191 signature |
| Notifications (R-#90) | Partial | Shared `@pasosdejesus/m/notifications` server helpers and bell; sivel3 operator notifications (secret or operator session) and wallet notifications for the 100-credit monthly allowance and 400-credit welcome bonus; learn.tg refactor pending |
| USDT credit purchase | Implemented, hidden | `POST /api/credits/purchase`; operator-gated via `TEST_BUY_CREDITS` / `SIVEL3_PURCHASE_WALLETS` until enabled; requires learn.tg verification and a valid income band; no unverified tariff |
| On-chain pre-alert purchase (1 USDT) | Removed | Retired in favour of the credit ledger; `POST /api/pre-alerts/:id/buy` rejects `tx_hash` with `410 legado_eliminado` |
| Direct citizen pre-alerts (without an existing pre-alert) | Implemented | `POST /api/propuestas` creates the signed direct proposal with encrypted notes, 50-credit analysis, refunds and 24 h priority |
| Country/role multipliers | Implemented | Server-side `professional_tier` assigned by the operator (`standard`, `basic_researcher`, `professional`, `institutional`) multiplies the USDT price per 100 credits; the income band already captures country differences without receiving the country (`GET /api/credits/price`) |
| Monthly income cap and surplus redistribution | Implemented (code and tests) | `income_cap_period`/`income_cap_transfer`: monthly base from `credit_ledger.usdt_micro`, 30% PdJ capped at $1,500, surplus split equally among Restoration, Church and each active region; `POST /api/credits/cap/process` and `GET /api/transparency/income-cap`; 20% CINEP distribution still operator-manual |
| Citizen propose (anonymous) vs. buy (verified) | Implemented | Propose is anonymous (any wallet); buying a pre-alert fails closed without learn.tg verification, and USDT rewards fall back to credits when the wallet is unverified or the regional fund lacks USDT |

## 2. Pre-alert market and proposals

A pre-alert moves from proposal to published case in these stages. The reward is paid **once**, when a documenter scores the alert 2–5: in USDT from the regional fund (2–5 USDT, equal to the score), or the equivalent in credits if the fund lacks USDT (the documented fallback is `score × 100`, 200–500 credits).

### 2.1 Stages

| Stage | State | Who sees it | View price | Who acquires | Acquisition price | Conversion price | Validity | Reward |
|---|---|---|---|---|---|---|---|---|
| **Alert Draft** | `draft` | Only the author | — | Author (24 h priority window, verified in learn.tg to acquire) | 0 credits (already paid 50 for analysis) | 10 credits (convert to alert) | 24 h priority window | — |
| **Pre-alert** | `pending` → `reserved` | Everyone: date and location; buyer: everything | 20 credits (anyone) | Any verified wallet (including documenters) | 50 credits (includes viewing) | 20 credits (convert to alert) | In market while `pending`; 3 days as temporary owner (`reserved`); if not converted, returns to the market with no refund | — |
| **Alert** | `converted` | Everyone: date and location; buyer: everything | 40 credits (anyone) | Documenters only | 100 credits | — | — | Paid when a documenter acquires and scores it (score 2–5): 2–5 USDT from the regional fund, or credits if there is not enough USDT |
| **Alert acquired** (documenter) | `converted` (`origin='documenter'`) | Documenter: all; others: date and location | — | Documenters only | 50 credits (from own proposal) or 0 credits after 30 days (`take`) | 50 credits (convert to pre-case) | — | — |
| **Pre-case** | `paid` | Everyone: date and location; buyer: everything | 60 credits (anyone) | Verifier only | 0 credits (initially) | — | — | — |
| **Published case** | `published` | Everyone: date, location, facts, alleged perpetrators, victims and acts | 10 credits (anyone) | No one | — | — | — | — |


### 2.2 Flow

```mermaid
flowchart TD
    A[Proposal: URL or notes] -->|50 credits| B[Automatic analysis]
    B -->|Agent fails or duplicate| R1[Refund 50 credits]
    B -->|No case| R2[No refund + operator appeal]
    B -->|Case found| C[Alert Draft: 24 h priority window]
    C -->|Author acquires: 0 credits| D[Pre-alert acquired]
    C -->|Not acquired in 24 h or author releases| E[Pending in market]
    AG[External AI agent] -->|Publishes pre-alert| E
    E -->|Anyone views: 20 credits| V1[View only]
    E -->|Any verified wallet acquires: 50 credits| D
    D -->|Author converts: +10 credits| F[Alert]
    D -->|Market buyer converts: +20 credits| F
    F -->|Anyone views: 40 credits| V2[View only]
    F -->|Documenter acquires: 100 credits| DA[Alert acquired: documenter]
    DOC[Documenter proposal: URL or notes] -->|50 credits| DA
    DA -->|Documenter scores 0| X[Rejected]
    DA -->|Score 2–5: reward from regional fund (USDT or credits)| W[Reward]
    DA -->|Documenter converts to pre-case: 50 credits| PC[Pre-case]
    PC -->|Verifier publishes| I[Published case]
    I -->|Anyone views: 10 credits| V3[View only]
```


### 2.3 Prices

| Operation | Cost / reward | What it includes |
|---|---|---|
| **Send proposal (URL or notes)** | **50 credits** | Automatic AI analysis; refunded if the agent fails or the case is already duplicated; not refunded on `sin_caso` (which offers an operator appeal) |
| **Convert Alert Draft to alert (author, 24 h priority window)** | **10 credits** additional | 60 total (50 analysis + 10 conversion); 24 h priority |
| **View a pre-alert** | **20 credits** | Anyone can see the full details |
| **Acquire a pre-alert in the market** | **50 credits** (includes viewing) | Any verified wallet (including documenters); temporary owner for 3 days; if not converted, returns to the market with no refund |
| **Convert a pre-alert to an alert (market buyer)** | **20 credits** additional | 70 total (50 acquisition + 20 conversion) |
| **View an alert** | **40 credits** | Anyone can see the full details |
| **Acquire an alert (documenters only)** | **100 credits** | Documenter acquires the alert to convert it into a pre-case |
| **Documenter proposal (URL or notes)** | **50 credits** | Automatic AI analysis of URL or notes provided by the documenter; refunded if the agent fails or the case is already duplicated; not refunded on `sin_caso` (which offers an operator appeal); if a case is found, it becomes an "alert acquired" for the documenter |
| **Convert an alert acquired (documenter) to a pre-case** | **50 credits** | Documenter converts the acquired alert into a pre-case |
| **View a pre-case** | **60 credits** | Anyone can see the full details |
| **Acquire a pre-case (verifier only)** | **0 credits** (initially) | Verifier acquires the pre-case |
| **View a published case** | **10 credits** | Anyone can see the full details |
| **Reward for a verified alert** | **2–5 USDT from the regional fund** (credits fallback) | USDT amount equals the score (2–5 USDT); if the fund lacks USDT, the equivalent in credits (credits fallback: score × 100, 200–500) |

### 2.4 Rules

- **The reward is paid when the documenter scores the alert** (score 2–5), in USDT from the regional fund (2–5 USDT, equal to the score) or the equivalent in credits if the fund lacks USDT. There is no reward for pre-case or published case.
- **The author's priority window** is 24 h. If the author does not acquire within that period, the pre-alert goes to the general market at **50 credits**.
- **The buyer** of a pre-alert must be verified in learn.tg (the restriction is not enforced yet for buyers; see §1 implementation status). Any verified wallet, including a documenter, can acquire a pre-alert under the same conditions; documenters also acquire alerts (100 credits) or create their own acquired alert from a proposal (50 credits), and convert it to a pre-case (50 credits).
- **Documenter-only paths**: a documenter's own proposal (URL or notes) becomes an "alert acquired" for the documenter (50 credits); a documenter can also acquire an existing alert (100 credits) and convert it to a pre-case (50 credits). `POST /api/pre-alerts/:id/take` converts an expired market pre-alert to `converted` with `origin='documenter'` after 30 days.
- **Score 0** rejects the alert, with no reward.
- **The agent's pre-alert** (`origin='agente'`) is born directly in the market (`pending`), with no priority window, and any verified wallet can buy it.
- **The old paid human review + pre-alert flow** is superseded by the `sin_caso` operator appeal notification (`POST /api/propuestas/apelacion`); no purchasable human review flow is implemented.

### 2.5 References

- https://gitlab.com/pasosdeJesus/sivel3/-/issues/72: design of pre-alerts paid in credits; reward target updated by `VISION.md` 2026-12-17.
- `lib/creditos.ts`: credit ledger.
- `app/api/pre-alerts/[id]/buy/route.ts`: pre-alert purchase.
- `app/api/pre-alerts/[id]/score/route.ts`: documenter scoring and reward.

---

## 3. Credit operation gas schedule

Inspired by EVM gas: each operation has a cost measured by the resource it consumes, and **it is only charged if the operation succeeds**.

| Operation | Credits | What it includes |
|---|---|---|
| Map with filters and aggregates | **0** (rate capped) | Public shop window; zoom and pan free |
| Filter change | **2** with wallet; **5/day free** without wallet | Anonymous: 5 applied changes/day per IP; with wallet: 2 credits per applied change; only when the filter changes, not on pan or zoom |
| Case sheet | **10** | Date, location, facts, alleged perpetrators, number of victims, acts with category and sources; charged after the monthly free case-sheet quota is spent (16/month unverified, 24/month verified) |
| Structured case | **10** | The case sheet plus victim records (affiliation, social sector, profession, age range, sex, sexual orientation, ethnicity, church, organization, armed organization, state link, children, notes), collective victims, acts with alleged perpetrator, context and observations. Names only if the victim did not ask for anonymity; the document is not published |
| Export (JSON or XRLAT) | **50** | The structured case, serialized |

### 3.1 Gas rules

- Every wallet receives **100 free credits per month** (not accumulable): when the wallet reconnects and at least one month has passed since the last reload, the balance is topped up to 100, so without purchases it never exceeds 100. **Per-IP limit**: at most 3 wallets with an active free allowance per IP, or at most 300 free credits consumed per IP per day, to prevent abuse through multiple wallets.
- Wallets with a session also have a monthly free case-sheet quota: **16 case details/month** for an unverified wallet and **24 case details/month** for a wallet verified in learn.tg; beyond that the case sheet costs 10 credits.
- A **verified wallet** (learn.tg) also receives a welcome bonus of **400 credits** (amount and conditions subject to change).
- Accredited victims must be verified in learn.tg before accreditation and are exempt only from the detail of cases where their `person_id` is a victim; they pay normally for purchases and other credit operations.
- The debit happens when the operation completes, with an idempotent reference scoped to the wallet; every debit stores the rule applied and the **version of the table** (like an EVM gas schedule).
- There are no refunds, except the proposal analysis when the agent fails or the case is already duplicated.
- Anonymous visitors have their own daily limits without credits: **3 case details** and **5 filter changes per day per IP**.
- **API access is not offered at this time**; researchers or institutions that need automated or bulk access can write to info@pasosdeJesus.org.

### 3.2 Rate limits

| Operation | Per wallet | Per IP | Justification |
|---|---|---|---|
| **Case sheet** (10 credits) | 30/hour, 150/day | 100/hour, 300/day | 30/hour is a realistic reading pace (one sheet every 2 minutes). 150/day covers an intense day. Per IP, 300/day is 0.75% of the 40,000 corpus. |
| **Structured case** (10 credits) | 15/hour, 75/day | 50/hour, 150/day | Heavier (includes victims, acts, context), so half of case sheet. 15/hour is a detailed analysis pace. |
| **Export** (50 credits) | 10/day, 50/week | 30/day, 100/week | Exporting is expensive (50 credits) and is a bulk extraction vector. 10/day per wallet is enough for a researcher; 30/day per IP stops an attacker with multiple wallets. |
| **Proposals** (50 credits) | — | 5/day general public, 60/day documenters | Consistent with the anonymous filter limit (5/day per IP) and documenter volume. |
| **Free allowance** (100 credits/month) | 100 credits/month | 3 wallets with active free allowance per IP, or 300 free credits consumed per IP/day | Prevents abuse through multiple wallets. |


## 4. Buying credits

- Credits are bought with USDT through `POST /api/credits/purchase`, which requires `CREDITS_TREASURY_ADDRESS` before being enabled.
- The purchase is **hidden** (2026-12-14) and enabled only for wallets in `TEST_BUY_CREDITS`, or in the temporary test whitelist `SIVEL3_PURCHASE_WALLETS` when defined.
- Only wallets verified in learn.tg with a valid income band (`gniBand` + supported `bandCutsVersion`) can buy credits; unverified wallets receive `403 missing_claim:passport_consistent` and a missing or outdated band fails closed with `503 banda_no_disponible`, both before verifying the on-chain transfer. There is no unverified tariff.
- Free, earned or granted credits can be spent without any whitelist.
- Later, USDT may be acquired with Nequi-Bancolombia through an outsourced service.

### Credit purchase pricing

The credit purchase price varies with the income band published by learn.tg (`gniBand` + `bandCutsVersion`): the base price is `gniBandAverage ÷ 25,541.21` USDT per 100 credits, rounded to 0.05 and floored at 0.10. With 2026-11 data this gives 0.10 · 0.15 · 0.35 · 1.00 · 2.75. A server-assigned professional tier multiplies that base price: `standard` and `basic_researcher` × 1.00, `professional` × 1.25, `institutional` × 1.50, rounded to 0.05; the tier comes from `professional_tier` (operator-managed) and the rule stored is `compra:banda:N@V:rol:<tier>` when not standard. The client never declares role, tier or country. There is no unverified tariff: purchases require learn.tg verification and a valid band.

| Tier (`professional_tier.tier`) | Multiplier | Role / audience |
|---|---|---|
| `standard` | ×1.00 | Default wallet (no assigned tier) |
| `basic_researcher` | ×1.00 | Verified basic researcher |
| `professional` | ×1.25 | Verified professional (NGOs, security companies) |
| `institutional` | ×1.50 | Verified institutional representative |

`GET /api/credits/price?wallet=0x...` returns the band, tier, multiplier, price per 100 credits and rule before purchase; `POST /api/credits/tier` with the site session of a wallet in `OPERATOR_WALLETS` assigns or revokes the tier.

`gniBandAverage` is the average GNI of the countries in the band, so SIVeL 3 never receives the country or the exact GNI. The divisor is the band-4 average, chosen so that Colombia pays 1.00 USDT per 100 credits. Operations cost the same credits worldwide. The reward for a verified alert is paid in USDT from the regional fund and equals the score (2–5 USDT), or the equivalent in credits if the fund lacks USDT (score × 100 credits, 200–500). The USDT from buying credits is what is split according to the table in `VISION.md` §5.


## 5. Victim fund

The Restoration Fund receives the **10%** share of credit purchase income (`VISION.md` §5) and also funds victim support. An accredited victim (verified in learn.tg first) receives a welcome payout of up to 5 USDT by default (`VICTIM_FUND_PAYOUT_USDT`, the configured value is capped at 5 USDT); if the fund has balance, the payout is sent when the victim is accredited. If the fund is short or its key is not configured, the victim waits in the `victim_fund_payout` queue. The queue is retried when the fund receives new income, on the next accreditation, or through `POST /api/victims/fund/process` with `x-credits-secret`. Stale claims in `pagando` are recovered after a timeout by checking the transaction hash. The **welcome bonus in credits (400 credits)** applies to verified wallets in learn.tg (see §1), not to accredited victims; accredited victims receive the USDT payout described above.

Implementation details, migrations and invariants are in the corresponding requirements and in `lib/fondos.ts`.

## 6. Financial distribution implementation

- `VISION.md` §5 sets the target split of credit-purchase income: **20% CINEP Data Bank,
  30% Pasos de Jesús (capped at $1,500 USD/month), 30% regional funds, 10% Restoration
  Fund, 10% Church Fund**. The USDT reaches the project treasury
  (`CREDITS_TREASURY_ADDRESS`) and the operator distributes it according to that table.
- `SIVeL3RegionalDonationV2` is the regional donation contract with separate balances per
  region. Its target income is 90% of its regional donations plus its share of the 30% of
  credit purchases; its two outflows are citizen alert rewards and documenter
  stipends/compensation. The code tracks donation balances (90% region / 10% SLEARN), distributes the 30%
  regional share of every verified credit purchase (`regional_share_transfer`,
  `registrarParticipacionRegionalCompra`) and pays rewards/compensation from the
  regional balances (`lib/fondosRegionales.ts`).
- **Unified tithe implementation (2026-12-16):** each verified credit purchase records two
  idempotent obligations in `tithe_transfer` (one per `(source tx, kind)`) and attempts
  their transfer from the treasury (`CREDITS_TREASURY_PRIVATE_KEY`, falling back to
  `PRIVATE_KEY`, whose derived address must match `CREDITS_TREASURY_ADDRESS`): the code
  sends **10% to learn.tg's church fund wallet** (`LEARNTG_CHURCH_FUND_ADDRESS`,
  address only) and **10% to the Restoration Fund wallet** derived from
  `RESTORATION_FUND_PRIVATE_KEY`, matching `VISION.md` §5. If an
  address or key is missing or the transfer fails, the row stays `pendiente` and the
  purchase is never lost. Pending tithe rows are retried on the next credit purchase and
  through `POST /api/credits/tithe/process` with `x-credits-secret`; stale claims in
  `enviando` are recovered after a timeout by checking the transaction hash. Regional
  donations keep their 10% SLEARN + 90% region split and do not enter the tithe.
- **Monthly cap mechanism (R-#75):** `lib/topeIngresos.ts` computes each UTC month
  from `credit_ledger.usdt_micro` (`reason='compra'`), applies the 30% nominal PdJ
  share, caps it at $1,500 USD (`INCOME_CAP_USD`) and splits any surplus equally
  among Restoration, Church and each active region in `income_cap_period` /
  `income_cap_transfer`. `POST /api/credits/cap/process` runs it idempotently and
  `GET /api/transparency/income-cap` exposes the audit; the 20% CINEP share remains
  an operator-manual distribution.
- **Citizen rewards (R-#78):** a verified alert scored 2–5 pays 2–5 USDT from the
  region's `SIVeL3RegionalDonationV2` balance (`withdraw`) recorded in
  `regional_payout`; if the wallet is not verified in learn.tg, the fund lacks
  USDT or `REGIONAL_FUND_PRIVATE_KEY` is missing, the equivalent `score × 100`
  credits are credited idempotently. `SIVeL3RewardEscrow` is not used.
- **Documenter compensation (R-#78):** per case, 7 − score USDT from an alert or
  6 USDT from a pre-alert, capped monthly by the stipend (`DOCUMENTER_STIPEND_USDT`,
  300 USDT by default); it uses the same regional-fund/credits fallback and is
  retried by `POST /api/regions/payouts/process`. The historical 4,000-credit
  monthly stipend endpoint remains as the legacy credits fallback.


## 7. Export and license

**Cases** are CC BY and therefore can be exported and copied. Information coming from
system users and from the AI agent is **public domain** (`VISION.md` §5).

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
- **Tithe transparency**: `GET /api/transparency/tithe` exposes `tithe_transfer` rows
  (amount, destination, status and transfer hash; never `source_tx_hash`), with no personal
  data. The endpoint reports 10% church + 10% Restoration; regional payouts and the
  30% regional share are exposed by `GET /api/transparency/regional-funds`, and the
  income cap by `GET /api/transparency/income-cap`.
- API endpoints (not offered at this time): the API endpoints (/api/v1/cases, api-pack, and any other API-level access) are disabled for now. Researchers or institutions that need API-level access can write to info@pasosdeJesus.org to discuss their needs.
