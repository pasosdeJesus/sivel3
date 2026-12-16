# SIVeL 3 Design Details

Operational and implementation decisions that put `VISION.md` into practice. The vision
document states principles, roles and the financial model; this document holds the
concrete parameters, rules and technical references. When this document and the code
differ, the requirements and the source code are authoritative.

Related documents:

- `VISION.md` / `VISION-es.md`: principles, roles and strategic vision.
- `apps/web/doc/API.md`: HTTP endpoints.
- `doc/environments.md`: environments, chains, wallets and `.env` variables.
- `REQ/`: requirement-by-requirement implementation notes.

## 1. Access tiers and limits

| Tier | Access | Current parameters | Audience |
| :---- | :---- | :---- | :---- |
| **Accredited victim** | Detail of every case where their person record is a victim, no quota, no credits; other operations charged normally | Keyed by the victim's `person_id` (`msip_persona.id`) in `sivel2_gen_victima` | Victims and verified relatives |
| **General public (no wallet)** | Free map (zoom and pan never limited) | Up to 5 filter changes/day and 3 case details/day while anonymous; then asks for a wallet; no credits | Occasional visitors |
| **General public (with wallet)** | Whole map, case details and free monthly allowance | Filter changes 2 credits each; case sheets after the monthly quota; 100 free credits/month (not accumulable, balance never above 100 without purchases) | Users registered with a wallet |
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
- **The free monthly allowance** is 100 credits per wallet per month, not accumulable.
- **Accredited victims are exempt** from the allowance and from credits only for the detail
  of every case where their `person_id` is a victim.
- **The map is never limited**: zoom, pan, counts and aggregates are free and only
  rate-capped. Anonymous daily limits count filter changes and case details once each,
  not per tile or per request.
- **When the anonymous limits are spent** the site asks for a wallet; from there operations
  spend the 100 free monthly credits or purchased credits.

## 2. Pre-alert market and proposals

- **Send a proposal (URL or notes)**: 20 credits for automatic AI analysis. Refunded if
  the agent fails or the case is already duplicated; not refunded if the result is
  `sin_caso`, which offers an operator appeal.
- **Author's priority window**: when a case is found, the author has 24 h to acquire the
  pre-alert for 20 additional credits (40 total versus 60 in the market).
- **General market**: buying a pre-alert costs 60 credits and shows the full proposed case.
- **Human review + pre-alert**: 100 credits, non-refundable; if accepted, the pre-alert is
  bought by whoever paid.
- **Reward for a verified alert**: 200–500 credits depending on score 2–5; always an
  incentive, never income.

## 3. Credit operation gas schedule

Inspired by EVM gas: each operation has a cost measured by the resource it consumes, it is
paid in advance and **only charged if the operation succeeds**.

| Operation | Credits | What it includes |
| :---- | :---- | :---- |
| Map with filters and aggregates | **0** (rate capped) | Public shop window; zoom and pan free |
| Filter change (wallet) | **2** | After the 5 free changes/day without a wallet; only when the filter changes, not on pan or zoom |
| Case sheet | **4** | Date, location, facts, alleged perpetrators, number of victims, acts with category and sources; after the monthly free quota of the wallet (16, or 24 verified) |
| Structured case | **10** | The case sheet plus victim records (affiliation, social sector, profession, age range, sex, sexual orientation, ethnicity, church, organization, armed organization, state link, children, notes), collective victims, acts with alleged perpetrator, context and observations. Names only if the victim did not ask for anonymity; the document is not published |
| Export (JSON or XRLAT) | **50** | The structured case, serialized |
| Consultation day | **300** | 24 h without counting per case (reference: CINEP press archive, COP 12,000/day) |
| API | **0.5 per call; 500 per 1,000** | Automated access |
| Send proposal (URL or notes) | **20** | Automatic AI analysis; refunded if the agent fails or the case is already duplicated, not refunded on `sin_caso` (which offers an operator appeal) |
| Acquire the author's pre-alert (24 h) | **20** | Additional to the 20 of the analysis (40 total versus 60 in the market); 24 h priority |
| Buying a pre-alert in the market | **60** | Full view of the proposed case |
| Human review + pre-alert | **100** | Non-refundable; if accepted, the pre-alert is bought by whoever paid |
| Reward for a verified alert | **200–500** | Score 2–5; incentive, not income |

Gas rules:

- Every wallet receives **100 free credits per month** (not accumulable); without purchases
  its balance never exceeds 100.
- Accredited victims are exempt only from the detail of cases where their `person_id` is a
  victim.
- The debit happens when the operation completes, with an idempotent reference; every
  debit stores the rule applied and the **version of the table** (like an EVM gas
  schedule).
- Country and role multiply the gas, not the unit. learn.tg already returns `countryId`
  (passport nationality) in its verification; SIVeL 3's `/api/verify` currently discards
  the country on purpose (data minimization), so it would have to be extended for
  professional users.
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
(`VICTIM_FUND_PAYOUT_USDT`); if the fund has balance, the payout is sent when the victim
is accredited. If the fund is short or its key is not configured, the victim waits in the
`victim_fund_payout` queue. The queue is retried when the fund receives new income, on
the next accreditation, or through `POST /api/victims/fund/process` with
`x-credits-secret`.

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
  purchase is never lost. Regional donations keep their 10% SLEARN + 90% region split and
  do not enter the tithe.
- Rewards to citizens (200–500 credits per verified alert) are credited in the ledger,
  with no on-chain transaction and without touching `SIVeL3RewardEscrow`.

## 7. Export and license

**Cases** are CC BY and therefore can be exported and copied (with the request that the
license not be changed); what does not allow copying is the **CINEP press archive**, which
is another matter.
