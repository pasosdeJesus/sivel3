# Vision: SIVeL 3: a protocol to testify to political violence ethically

## 1. Fundamental principles

SIVeL 3 follows the principles formulated by Jesuit priest Javier Giraldo:

- **Maximum accessibility**: information about human rights violations belongs to the
  victims and to society. It must be free and open. The source code is licensed under
  ISC and the data under CC BY. The general public and the victims never pay to access
  the documented cases.
- **Confidentiality of the sources**: for personal safety.
- **No commercialization of victim data**: income comes from institutional services and
  credits, not from selling information.
- **Alignment with International Humanitarian Law**: classification follows the CINEP
  Data Bank conceptual framework until 2026.
- **Social co-responsibility in sustaining memory** (the operator's principle, not
  Giraldo's): the memory of political violence is a common good that belongs to the
  victims and to society. Sustaining it must not fall only on the operator or on foreign
  donors; society (researchers, institutions, citizens) has the responsibility to
  contribute so that the system that custodies it keeps existing. SIVeL 3 must make that
  co-responsibility easy, with funding mechanisms that are accessible, transparent and
  proportional to each actor's capacity, without basic access to information ever ceasing
  to be free for victims and the general public.


These principles are not negotiable and do not depend on any institution. They are the
ethical foundation of sivel.xyz at any stage.

## 2. Summary

SIVeL 3 is a Web3 protocol designed to transform the ethical documentation of political
violence. It runs from **https://sivel.xyz** and is sustained by a hybrid model that
combines donations, value-added services for institutional users, a credit system and a
pre-alert market where citizens buy and improve AI-generated alerts. Initial operations
are funded with the operator's personal income until the model reaches sustainable
income.

The system lets an **AI agent** detect potential events in public sources, lets citizen
witnesses verify and improve those alerts, rewards them for their contributions, gives
professional researchers a path to valuable data, and establishes an immutable,
blockchain-certified record of events on the Celo network.

**SIVeL 3 never charges victims or the general public to access case data.** Information
about human rights violations belongs to the victims and to society; it must remain free
and open. Professional users (researchers, journalists, security companies, government
agencies) who need bulk access may contribute to the sustainability of the platform,
remembering that we do not share the sources of information.

## 3. Ecosystem actors and roles

### 3.1 Community roles

- **General public (no wallet)**: explores the map freely (zoom and pan are never
  limited). Without a wallet it has daily allowances while it stays anonymous: up to **5
  filter changes** and up to **3 case details per day**; when either limit is spent, the
  site asks for a wallet. No credits.
- **General public (with a wallet)**: the whole map (filter changes cost 2 credits each),
  case details (16/month, then 4 credits each) and the **100 free credits per month**
  allowance. Full access with credits.
- **Citizens (reporters)**: browse the available pre-alerts, buy access to a pre-alert
  with credits, investigate the event with their own sources, improve the pre-alert with
  verified information (photos, exact location, testimonies) and submit it as a
  **citizen alert**. If it is verified, they receive a reward in credits from the alerts
  and documenters fund (subject to availability). They can also submit direct alerts
  without going through a pre-alert if they have first-hand information about a case the
  AI agent has not found. A proposal (URL or notes) pays 20 credits for the automatic
  analysis; if the agent fails or the case is already duplicated the credits are
  refunded, if the result is `sin_caso` they are not refunded and an operator appeal is
  offered. When a case is found, the author has 24 h to acquire it for 20 more credits;
  afterwards it goes to the market for 60 credits.
- **Victims or relatives**: can **register** and **claim a case** that already exists
  (already published by the Data Bank) and meet a documenter or validator to have it
  verified. Accreditation is keyed by the `msip_persona.id` (`person_id`) the victim
  appears with in `sivel2_gen_victima`. By doing so they receive **credits** and, if the
  victims fund allows it, up to **5 USDT**; if the fund is short at the moment of
  crediting, they wait in a queue until there is availability. Their wallets are recorded
  for possible donations to their case, and for future reparations or assistance without
  having to keep their personal information online. If security or privacy so requires,
  they can ask for the victim's name to be anonymized on sivel.xyz (permanently or
  temporarily). **Accredited victims have free access to the detail of every case where
  that `person_id` is a victim, with no quota and no credits; purchases and other credit
  operations are charged normally.**

### 3.2 Operational roles

- **AI agent**: monitors public sources (news, RSS, APIs) to detect possible human rights
  violations. It generates **pre-alerts** (structured JSON reports following the SIVeL
  methodology and the Data Bank conceptual framework) and publishes them in a section of
  sivel.xyz.
- **Documenters**: investigate citizen alerts, turn them into structured cases and take
  part in peer review. **Their role is defined in the database, not by an SBT**, because
  besides trust it depends on them doing effective work on the platform. They receive
  **monthly credits** and, if there is USDT in the fund for them, also USDT (if there is
  none, no debt is left). If the system reaches financial stability, they will receive a
  monthly stipend instead of payment per case. In Colombia, members of the Network of
  Data Banks are already trained in the conceptual framework and only need to register
  to be preferred for authenticating victims in their region.
- **Regional publishing validators** (for example the CINEP Political Violence Data Bank
  in Colombia): a recognized human rights organization of the region that performs the
  final audit for its region and certifies cases on the Celo blockchain. It keeps its own
  internal information system with full access to all the data of its region. It also
  helps authenticate victims and their relatives when they file a claim.

### 3.3 Professional and funding roles

- **Professional users** (researchers, journalists, security companies, institutions):
  access the case database and specialized tools through a **credit system**. They buy
  credits according to their country and role.
- **Donors**: donate USDT to document cases in specific regions or as
  micro-reparations to victims registered on the platform. They receive recognition and
  courtesy credits.

## 4. AI agent and pre-alert market

The AI agent is a central innovation of SIVeL 3:

1. **Monitors public sources** (RSS, ReliefWeb API, HRW, Amnesty, etc.) at no cost.
2. **Detects potential events** using a small LLM.
3. **Generates pre-alerts** (structured JSON reports following the SIVeL methodology and
   the Data Bank conceptual framework) and publishes them in the corresponding section of
   sivel.xyz with blockchain certification.
4. **Checks for duplicates** by consulting the existing database, making sure redundant
   pre-alerts are not published.

**Pre-alert market (prices in credits):** the full spending table is in section 5. In the
market: **send a proposal 20 credits** (AI analysis), **acquire the author's pre-alert in
its first 24 h 20 credits**, **buy a pre-alert in the general market 60 credits** and
**reward for a verified alert 200–500 credits** (always an incentive, never income: every
purchase pays more than it charges).

Citizens browse the available pre-alerts on an interactive map. To access the full
details they pay in credits. After the purchase they investigate, improve and submit the
pre-alert as a citizen alert. If a documenter verifies the alert, the citizen receives
the reward in credits.

## 5. Graduated access and credits

SIVeL 3 uses a **credit system that is spent per operation**. Credits are bought with
USDT, received for free every month (allowance) and earned through contributions
(rewards).

| Tier | Access | Cost | Audience |
| :---- | :---- | :---- | :---- |
| **Accredited victim** | Free detail of every case where their `person_id` is a victim, no quota, no credits; other operations charged | $0 |
Victims and verified relatives |
| **General public (no wallet)** | Map (zoom and pan libre) with **3 case details/day** and **5 filter changes/day**; past those limits it asks for a wallet | $0 |
Occasional visitors |
| **General public (with wallet)** | Map with filter changes at **2 credits** each + free monthly allowance of **100 credits** (not accumulable) | $0 until the allowance runs out | Users registered with a wallet |
| **Basic researcher** (verified wallet) | Professional fee + API | Purchased credits |
Academics, journalists |
| **Professional** (verified wallet) | Expanded professional fee + full API |
Purchased credits | NGOs, security companies |
| **Institutional** (verified wallet of the representative) | Custom (bulk export,
priority support) | Purchased credits | Governments, universities |

**Access rules:**

- **The original news item is free at its source** (for now, the CINEP Data Bank with
  URLs such as `https://base.nocheyniebla.org/casos/<id>`). What spends credits is
  **structured access**: the case with metadata, filters, aggregates and export.
- **The confidential source** (citizens' notes, documenters, direct testimonies) **is
  never revealed**, not even to whoever buys credits or exports.
- **The free monthly allowance** exists because the service costs money. It is not an
  economic barrier to basic access; it is a way of sustaining it.
- **Accredited victims are exempt** from the allowance and from credits only for the
  detail of every case where their `person_id` is a victim; purchases and other credit
  operations are charged normally.
- **What is never limited is the map**: zoom, pan, counts and aggregates are free and
  rate-capped only; the anonymous daily limits are on filter **changes** (5) and case
  **details** (3), each counted once, not per tile or per request.
- **When the anonymous limits are spent** the site asks for a wallet: from there the
  operations spend the 100 free credits per month (which do not accumulate: without
  purchases the balance never goes above 100) or purchased credits.

### How credits are spent (gas per operation)

Inspired by **EVM gas**: every operation has a cost measured by the resource it consumes,
it is paid in advance and **it is only charged if the operation succeeds**.

| Operation | Credits | What it includes |
| --- | --- | --- |
| Map with filters and aggregates | **0** (rate capped) | public shop window; zoom and pan free |
| Filter change (wallet) | **2** | after the 5 free changes/day without a wallet; only when the filter changes, not on pan or zoom |
| Case sheet | **4** | date, location, facts, alleged perpetrators, number of victims, acts with category and sources; after the monthly free quota of the wallet (16, or 24 verified) |
| Structured case | **10** | the above plus the victim records (affiliation, social sector, profession, age range, sex, sexual orientation, ethnicity, church, organization, armed organization, state link, children, notes), collective victims, acts with alleged perpetrator, context and observations. Names only if the victim did not ask for anonymity; the document is not published |
| Export (JSON or XRLAT) | **50** | the structured case, serialized |
| Consultation day | **300** | 24 h without counting per case (reference: CINEP press archive, COP 12,000/day) |
| API | **0.5 per call; 500 per 1,000** | automated access |
| Send proposal (URL or notes) | **20** | automatic AI analysis; refunded if the agent fails (or the case is already duplicated), not refunded on `sin_caso` (which offers an operator appeal) |
| Acquire the author's pre-alert (24 h) | **20** | additional to the 20 of the analysis (40 total versus 60 in the market); 24 h priority |
| Buying a pre-alert in the market | **60** | full view of the proposed case |
| Human review + pre-alert | **100** | non-refundable; if accepted, the pre-alert is bought by whoever paid |
| Reward for a verified alert | **200–500** | score 2–5; incentive, not income |

**Gas rules.** Every wallet receives **100 free credits per month** (not accumulable), and
without purchases its balance never exceeds 100; accredited victims are exempt only from
the detail of cases where their `person_id` is a victim; the debit happens when the
operation completes, with an idempotent reference; every debit stores the rule applied and
the **version of the table** (like an EVM *gas schedule*); country and role multiply the
gas, not the unit; there are no refunds, except the proposal analysis when the agent fails
or the case is already duplicated. Anonymous visitors have their own daily limits without
credits: **3 case details** and **5 filter changes per day**.

**Country and role.** learn.tg already returns `countryId` (passport nationality) in its
verification; SIVeL 3 can receive the country and the multiplier from there. Today SIVeL
3's `/api/verify` discards the country on purpose (data minimization), so it would have
to be extended for professional users.

**Buying credits.** For now with USDT (`/api/credits/purchase`, requires
`CREDITS_TREASURY_ADDRESS`); purchase is **hidden** (2026-12-14) and enabled only for
wallets in `TEST_BUY_CREDITS`, or in the temporary test whitelist
`SIVEL3_PURCHASE_WALLETS` when defined. Free, earned or granted credits can be spent
without any whitelist. Later, acquiring USDT with Nequi-Bancolombia through an outsourced
service.

**Export and license.** **Cases** are CC BY and therefore can be exported and copied
(with the request that the license not be changed); what does not allow copying is the
**CINEP press archive**, which is another matter.

**Proposed change of principle (2026-12-09).** Intensive consultation is sustained like a
museum: Colombian society contributes a **symbolic entrance fee** in credits instead of
depending only on international cooperation, which is shrinking. The data remains CC BY
and the basic map stays free; what is charged is the intensive consultation service and
professional operations. This qualifies the rule "the general public never pays to access
cases" and awaits the operator's approval.

## 6. Financial model and revenue distribution

The percentages in the table apply to **what is raised by buying credits** (and, when
they exist, by subscriptions): it is the new money entering sivel.xyz. They do **not**
apply to regional donations or to the SLEARN reserve. **Regional donations** are reserved
for the stipends of the documenters of that region (decision 2026-12-09), so as not to
take from one region and move it to other purposes; per-region balances are public. From
every donation, when the backend verifies it, **10% goes to the SLEARN reserve** and
**90% to the region's fund**; if the SLEARN step is unavailable, 100% goes to the regional
fund.

In other words: every time someone buys credits with USDT, that USDT is split like this:
20% to the CINEP Data Bank, 30% to Pasos de Jesús, etc. Buying a pre-alert, a case sheet,
an export or a consultation day consumes credits that were already bought; it does not
distribute money again.

| Recipient | Percentage of credit purchases | Notes |
| :---- | :---- | :---- |
| **CINEP Data Bank** | 20% | Data access, conceptual framework, internal
process. Subject to it continuing to produce information and keep its ethical principles;
subject to change. |
| **Pasos de Jesús (operator)** | 30% | Capped at **$1,500 USD per month**.
Operation, development, hosting, AI agent, seed capital. |
| **Independent documenters** | 30% | Monthly credits. Any USDT they also receive comes
from their region's fund (donations), not from this split. |
| **Restoration Fund (victims)** | 5% | Welcome bonus, reparations, commemorative
events, reforestation. |
| **Church Fund** | 5% | Verified pacifist churches (through learn.tg). |
| **Reinvestment** | 10% | Marketing, new features, hackathons. |

Every row is a percentage of the **USDT received for buying credits** (100% = the income
of that purchase). The credits a citizen receives as a reward are not money leaving the
system: they are credits that the system issues and that are spent inside the platform.

**Implementation:** the split is calculated on the income from credit purchases; the USDT
reaches the project treasury (`CREDITS_TREASURY_ADDRESS`) and the operator distributes it
according to the table. `SIVeL3RegionalDonationV2` keeps each region's balance and
`withdraw` releases it to the destination the operator chooses, but **that is donation
money**, reserved for the stipends of the documenters of that region. The Restoration
Fund and the Church Fund (5% each) are pending. Rewards to citizens (200–500 credits per
verified alert) are credited in the ledger, with no on-chain transaction and without
touching `SIVeL3RewardEscrow`.

**Cap mechanism:** if 30% of the monthly credit income for PdJ exceeds $1,500 USD, the
surplus is distributed equally among the Restoration Fund, the Church Fund and each active
regional contract.

**Adjustments:** Pasos de Jesús may change the percentages to address operational,
ethical or legal concerns, informing all users of the platform.

**Data license:** cases coming from the CINEP Data Bank are licensed under **Creative
Commons Attribution (CC BY)**. Information coming from system users and from the AI agent
is **public domain**.

**Unified tithe:** 10% of the income from **credit purchases and subscriptions** goes to
verified churches (5%, to the wallet learn.tg already has as its church fund) and to the
Restoration Fund (5%, to another wallet managed by the system), as described in
`PRINCIPLES.md`. Regional donations do not enter the tithe: they stay in their region, for
the stipends of its documenters.

## 7. Sustainability

- **Buying credits with USDT is the real money intake.** `CREDITS_TREASURY_ADDRESS` must
  be defined before enabling `/api/credits/purchase`.
- **The purchase price of the credit varies with the income band** published by learn.tg
  (`gniBand` + `bandCutsVersion`): the price is `gniBandAverage ÷ 25,541.21` USDT per 100
  credits, rounded to 0.05 and floored at 0.10, which with the 2026-11 data gives 0.10 ·
  0.15 · 0.35 · 1.00 · 2.75, and 3.05 when unverified (10% over the most expensive band).
  `gniBandAverage` is the average GNI of the countries in the band, so SIVeL 3 never
  receives the country or the exact GNI. The divisor is the band-4 average, chosen so that
  **Colombia pays 1.00 USDT per 100 credits**, the reference price in this section. Operations cost the same credits worldwide and
  the reward stays at 200–500 credits. **That USDT from buying credits is what is split
  according to the table in §6.**
- **Credit income enters the tithe calculation** (5% churches, 5% Restoration Fund).
- **The operator funds sivel.xyz from personal income** until the model reaches
  sustainable income.

## 8. Scalability

This decentralized mechanism with hybrid funding is inherently scalable. As the project
grows, new regions can be added, letting the system expand organically wherever there is a
need for ethical testimony and community support.

**Use:** when starting in a new region, the service operator (Pasos de Jesús) can
initially play the documenter role while local documenters emerge.

## 9. Success metrics

- **System integrity**: 1 Regional Validator and at least 3 Documenters on board (of whom
  at least 1 is from the Network of Data Banks in Colombia).
- **AI agent effectiveness**: the agent consistently produces relevant pre-alerts that
  lead to verified citizen alerts.
- **Citizen participation**: a growing number of active citizens buy, investigate and
  improve pre-alerts.
- **Immutable record**: a steady flow of documented cases certified on Celo.
- **Sustainability**: the pay-per-researcher model generates enough income to cover
  operating costs, hardware and documenter stipends.
- **Donations to victims**: victims receive the donations made.
- **Platform functionality**: all core functionality implemented and running in
  production on sivel.xyz.
- **Recurring income**: active subscriptions, retention, churn.
- **Cost per documented case**: to know whether the model is sustainable or merely not
  running a deficit.

---

**Created:** 2026-12-09
**Status:** Draft for team review. Do not publish until the operator approves it.
