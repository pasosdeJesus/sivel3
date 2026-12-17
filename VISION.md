# Vision: SIVeL 3: a protocol to testify to political violence ethically

> *"For I, the Lord, love justice; I hate robbery and iniquity"*
> — **Isaiah 61:8**

## Operational Principles

In order to have a sustainable system, we propose an interpretation of the 4 
principles described in PRINCIPLES.md and add a fifth one:

- **Maximum accessibility**: information about human rights violations belongs to the
  victims and to society. Basic access must be free and open: the map with its
  counting are always free, the general public have free case-sheet allowances 
  (verified victims have access to their case without allowances/quotes).
  Structured, bulk or automated access is financed with credits.
  The source code of SIVeL is licensed under ISC and the data under CC BY or public
  domain.
- **Confidentiality of the sources**: for personal safety.
- **No commercialization of victim data**: income comes from institutional services and
  credits, not from selling information.
- **Alignment with International Humanitarian Law**: classification follows the 
  Noche y Niebla conceptual framework until 2026.
- **Social co-responsibility in sustaining memory** (the operator's principle, not
  Giraldo's): the memory of political violence is a common good that belongs to the
  victims and to society. Sustaining it must not fall only on the operator or on foreign
  donors; society (researchers, institutions, citizens) has the responsibility to
  contribute so that the system that custodies it keeps existing. SIVeL 3 must make that
  co-responsibility easy, with funding mechanisms that are accessible, transparent and
  proportional to each actor's capacity, without basic access to information ever ceasing
  to be free for victims and the general public.



### Security Practices

*   **Open Source for Public Auditing:** The source code of SIVeL is open and auditable by the community.
*   **Continuous Security Audits:** Especially for smart contracts and backend services.
*   **Recommended Secure Platform:** We contribute to the development of **`Aprendiendo de Jesús` (adJ)** , based on OpenBSD. In its default configuration, all databases and backups are encrypted.
*   **Client-Side Security:** We strongly recommend users connect through secure operating systems (e.g., Ubuntu or other Linux distributions).

We define a critical security failure as one that can be exploited on the stable version of our software when operating on the recommended platform (default configuration of `adJ`, available at http://aprendiendo.pasosdeJesus.org).

---

### Unified Tithe: 10% for Churches and Restoration Fund

As a Christian-led system `sivel.xyz` commits to allocating **10% of the revenue from
credit purchases** (and subscriptions, when they exist) to two destinations. Regional
donations are not part of this tithe: they stay in their region, for the stipends of its
documenters.

| Destination | Percentage | Distribution |
|-------------|------------|--------------|
| **Verified Local Churches** (through learn.tg) | 5% | Distributed **proportionally based on the square root of the verified member count** among all verified churches, capped at 20% per church. Funds are sent to the church's designated wallet. |
| **Restoration Fund** (victims) | 5% | Welcome bonus, reparations and commemorative events; the destination wallet and its governance are detailed in the corresponding requirements and `doc/design.md` |


**Verification of Churches:** To ensure that funds align with our commitment 
to justice and non-violence, churches must be verified in `learn.tg`.
## 1. Fundamental principles


## 2. Summary

SIVeL 3 is a Web3 protocol designed to transform the ethical documentation of political
violence. It runs from **https://sivel.xyz** and is sustained by a hybrid model that
combines donations, value-added services for institutional users, a credit system and a
pre-alert market where citizens buy and improve AI-generated alerts. Initial operations
are funded with the operator's personal fund until the model reaches sustainable
income.

The system lets an **AI agent** detect potential events in public sources, lets citizen
witnesses verify and improve those alerts, rewards them for their contributions, gives
professional researchers a path to valuable data, and establishes an immutable,
blockchain-certified record of events on the Celo network.

**SIVeL 3 does not charge victims for the detail of cases where they appear as victims,
nor the general public for basic access (map, counts and free case-sheet allowance).**
Information about human rights violations belongs to the victims and to society; its
basic access must remain free and open. Professional users (researchers, journalists,
security companies, government agencies) who need structured, bulk or automated access
contribute to the sustainability of the platform through credits, remembering that we do
not share the sources of information.

## 3. Ecosystem actors and roles

### 3.1 Community roles

- **General public (no wallet)**: explores the map freely (zoom and pan are never
  limited). Without a wallet it has limited daily allowances for filter changes and case
  details while it stays anonymous; when either allowance is spent, the site asks for a
  wallet. No credits.
- **General public (with a wallet)**: the whole map, case details and the free monthly
  credit allowance. Full access with credits.
- **Citizens (reporters)**: browse the available pre-alerts, buy access to a pre-alert
  with credits, investigate the event with their own sources, improve the pre-alert with
  verified information (photos, exact location, testimonies) and submit it as a
  **citizen alert**. If it is verified, they receive a reward in credits from the alerts
  and documenters fund (subject to availability). They will also be able to submit direct
  alerts (planned, not implemented yet) without going through a pre-alert if they have
  first-hand information about a case the
  AI agent has not found. A proposal (URL or notes) pays credits for the automatic
  analysis; if the agent fails or the case is already duplicated the credits are
  refunded, if no case is found they are not refunded and an operator appeal is offered.
  When a case is found, the author has a first-priority window to acquire it before it
  goes to the market.
- **Victims or relatives**: can **register** and **claim a case** that already exists
  (already published by the Data Bank) and meet a documenter or validator to have it
  verified. Accreditation is tied to the victim's person record in the case database.
  By doing so they can receive support from the victims fund in USDT when available (a
  welcome bonus in credits is pending definition); if the fund is short at the moment of accreditation, they wait in a
  queue until there is availability. Their wallets are recorded
  for possible donations to their case, and for future reparations or assistance without
  having to keep their personal information online. If security or privacy so requires,
  they can ask for the victim's name to be anonymized on sivel.xyz (permanently or
  temporarily). **Accredited victims have free access to the detail of every case where
  they appear as victims, with no quota and no credits; purchases and other credit
  operations are charged normally.**

### 3.2 Operational roles

- **AI agent**: monitors public sources (news, RSS, APIs) to detect possible human rights
  violations. It generates **pre-alerts** (structured JSON reports following the SIVeL
  methodology and the Data Bank conceptual framework) and publishes them in a section of
  sivel.xyz.
- **Documenters**: investigate citizen alerts, turn them into structured cases and take
  part in peer review. **Their role depends on their effective work on the platform**,
  not only on trust or a token. They receive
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
2. **Detects potential events** using a small, private, local LLM.
3. **Generates pre-alerts** (structured JSON reports following the SIVeL methodology and
   the Data Bank conceptual framework) and publishes them in the corresponding section of
   sivel.xyz.
4. **Checks for duplicates** by consulting the existing database, making sure redundant
   pre-alerts are not published.

**Pre-alert market:** citizens can send a proposal for analysis, acquire the author's
pre-alert during a priority window, buy a pre-alert in the general market and receive a
reward for a verified alert. The current prices are operational parameters documented in
`doc/design.md`.

Citizens browse the available pre-alerts on an interactive map. To access the full
details they pay in credits. After the purchase they investigate, improve and submit the
pre-alert as a citizen alert. If a documenter verifies the alert, the citizen receives
the reward in credits.

## 5. Graduated access and credits

SIVeL 3 uses a **credit system that is spent per operation**. Credits are bought with
USDT, received for free every month (allowance) and earned through contributions
(rewards).

Access is graduated in tiers. The general public can always see the map and the basic
information; researchers and institutions use a credit system for structured access,
automated access and bulk operations. Accredited victims access free of charge the detail
of every case where they appear as victims, with no quota and no credits; purchases and
other credit operations are charged normally. The detailed tier table and current
allowances are in `doc/design.md`.

**Access rules:**

- **The original news item is free at its source** (for now, the CINEP Data Bank). What
  spends credits is **structured access**: the case with metadata, filters, aggregates and
  export.
- **The confidential source** (citizens' notes, documenters, direct testimonies) **is
  never revealed**, not even to whoever buys credits or exports.
- **The free monthly allowance** exists because the service costs money. It is not an
  economic barrier to basic access; it is a way of sustaining it.
- **Accredited victims are exempt** from the allowance and from credits only for the
  detail of every case where they appear as victims; purchases and other credit
  operations are charged normally.
- **What is never limited is the map**: zoom, pan, counts and aggregates are free and
  rate-capped only; anonymous daily limits apply to filter changes and case details, each
  counted once, not per tile or per request.
- **When the anonymous limits are spent** the site asks for a wallet: from there the
  operations spend the free credits (reloaded to 100 when the wallet reconnects after a
  month since the last reload, and not accumulable) or purchased credits.

### How credits are spent (gas per operation)

Inspired by **EVM gas**: every operation has a cost measured by the resource it consumes,
and **it is only charged if the operation succeeds**. The concrete
schedule of operations, prices and refunds is in `doc/design.md`. Every debit stores the
rule applied and the version of the table (like an EVM *gas schedule*); country and role
may multiply the gas, not the unit; refunds exist only for failed or duplicate proposal
analyses, as detailed in `doc/design.md`.

**Country and role.** learn.tg verification can inform the user's country and role so
that credit pricing is proportional to capacity while minimizing personal data. The
current handling of that information is documented in `doc/design.md`.

**Buying credits.** Credits are currently bought with USDT; later they may be acquired
through local payment services. Free, earned or granted credits can be spent normally.
Operational details of the purchase, its current availability and its price bands are in
`doc/design.md` and `doc/environments.md`.

**Export and license.** **Cases** are CC BY and therefore can be exported and copied.

**Intensive consultation.** Researchers contribute a **symbolic entrance fee** in credits
instead of depending only on international cooperation, which is shrinking. The data
remains CC BY and the basic map stays free; what is charged is the intensive consultation
service and professional operations.

## 6. Financial model and revenue distribution

The percentages in the table apply to **what is raised by buying credits** (and, when
they exist, by subscriptions): it is the new money entering sivel.xyz. They do **not**
apply to regional donations or to the SLEARN reserve. **Regional donations** are reserved
for the stipends of the documenters of that region, so as not to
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
process. Subject to it continuing to produce information and keep its ethical principles. |
| **Pasos de Jesús (operator)** | 30% | Capped at **$1,500 USD per month**.
Operation, development, hosting, AI agent, seed capital. |
| **Independent documenters** | 30% | Monthly credits. Any USDT they also receive comes
from their region's fund (donations), not from this split. |
| **Restoration Fund (victims)** | 5% | Welcome bonus, reparations, commemorative
events, reforestation. |
| **Church Fund** | 5% | Verified pacifist churches (through learn.tg). |
| **Reinvestment** | 10% | Marketing, new features, hackathons. |

Every row is a percentage of the **USDT received for buying credits**. The credits a citizen
receives as a reward are not money leaving the system: they are credits that the system
issues and that are spent inside the platform.

**Implementation:** the split is calculated on income from credit purchases and the funds
are managed by the operator. The Restoration Fund and the Church Fund (5% each) are
funded by the unified tithe described below; technical details and current mechanisms are
documented in `doc/design.md` and the corresponding requirements.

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

- **Buying credits with USDT is the real money intake.** The operational requirements
  for enabling purchases are documented in `doc/design.md` and `doc/environments.md`.
- **The purchase price of the credit varies with the income band** published by learn.tg,
  so lower-income countries pay less and **Colombia is the reference price**. Operations
  cost the same credits worldwide and rewards keep their incentive character. The exact
  formula and current values are in `doc/design.md`. **That USDT from buying credits is
  what is split according to the table in §6.**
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
- **Recurring income**: active subscriptions, retention.
- **Cost per documented case**: to know whether the model is sustainable or merely not
  running a deficit.

---

**Created:** 2026-12-09
**Status:** Draft.
