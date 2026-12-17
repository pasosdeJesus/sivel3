# Vision: SIVeL 3: a protocol for ethical documentation of political violence

> *"For I, the Lord, love justice; I hate robbery and iniquity"* — **Isaiah
> 61:8**

## 1. Operational principles applied to SIVeL 3

SIVeL 3 adopts the four principles of Javier Giraldo as stated in
`PRINCIPLES.md` (`PRINCIPIOS.md`), applies them to this project as described
below, and adds a fifth operator principle.

- **Maximum accessibility**: information about human rights violations belongs
  to the victims and to society. Basic access must be free and open: the map 
  and its counts are always free; the general public has free case-sheet 
  quotas, and accredited victims have access to their cases without quotas. 
  Structured, bulk or automated access is financed with credits. The 
  source code of SIVeL is licensed under ISC and the data under 
  CC BY or public domain.
- **Confidentiality of sources**: The reservation of sources applies to direct
  sources (testimonies, victims, organizations). The press source of a case is
  not subject to this reservation, except when it involves a local or community
  journalist at risk. See 
  [Security Practices](ARCHITECTURE.md#security-practices).
- **Non-commercialization of victims' data**: income comes from institutional
  services and credits, not from selling information.
- **Alignment with Customary International Humanitarian Law**: classification
  follows the Noche y Niebla conceptual framework until 2026.
- **Social co-responsibility in sustaining memory** (the operator's principle,
  not Giraldo's): the memory of political violence is a common good that 
  belongs to the victims and to society. Sustaining it must not fall 
  only on an operator or on foreign donors; society (researchers, 
  institutions, citizens) has the responsibility to contribute so that the 
  system that custodies it keeps existing. SIVeL 3 must make that 
  co-responsibility easy, with funding mechanisms that are accessible, 
  transparent and proportional to each actor's capacity, without basic 
  access to information ever ceasing to be free for victims and the 
  general public.

## 2. Summary

SIVeL 3 is a Web3 protocol designed to transform the ethical documentation of
political violence. It runs from **https://sivel.xyz** and is sustained by a
hybrid model that combines donations, value-added services using a credit 
system and a pre-alert market where citizens buy and improve AI-generated 
alerts.
Initial operations are paid from the operator's personal fund until either the
model reaches sustainable income or the fund is depleted.

The system lets citizens propose pre-alerts and an AI agent operated by Pasos
de Jesús detects potential events in public sources and analyzes citizen
proposals; citizen witnesses verify and improve those alerts, are rewarded for
their contributions, professional researchers get a path to valuable data, and
an immutable, blockchain-certified record of events is established on the 
blockchain.

## 3. Ecosystem actors and roles

### 3.1 Community roles

- **General public (no wallet)**: explores the map freely (zoom and pan are
  not limited). Without a wallet it has limited daily allowances for filter
  changes and case details while it stays anonymous; when either allowance is
  spent, the site asks for a wallet. No credits.
- **General public (with an unverified wallet)**: full access with a free 
  monthly credit allowance. 
- **General public (with a verified wallet)**: full access with a welcome 
  bonus of credits and a free monthly credit allowance. Within this tier
    - **Citizens (reporters)**: browse the available pre-alerts, buy access to 
      a pre-alert with credits, investigate the event with their own sources, 
      improve the pre-alert with verified information (photos, exact location,
      testimonies other press sources) and submit it as a **citizen alert**.
      If a documenter verifies the alert (score 2–5), the citizen receives a 
      reward in USDT from the regional fund; if there is no USDT in the fund,
      they receive the equivalent in credits. They can also submit direct 
      pre-alerts if they have first-hand information about a case the AI 
      agent has not found. A proposal (URL or notes) costs credits for the 
      automatic analysis; if the agent fails or the case is already 
      duplicated the credits are refunded, if no case is found they are not 
      refunded and an operator appeal is offered. When the pre-alert is not
      duplicated the author has a first-priority window to acquire it 
      before it goes to the market.
    - **Victims or relatives**: can **register** and **claim a case** that 
      already exists (already published by Noche y Niebla) and meet a 
      documenter or validator to have it verified. Accreditation is tied to 
      the victim's person record in the case database. By doing so they can 
      receive support from the victims fund in USDT when available; if the 
      fund is short at the moment of accreditation, they wait in a queue 
      until there is availability. Their wallets are recorded for possible 
      donations to their case, and for future reparations or assistance 
      without having to keep their personal information online. If security 
      or privacy so requires, they can ask for the victim's name to be 
      anonymized on cases published at sivel.xyz (permanently or temporarily).
      **Accredited victims have free access to the detail of every case 
      where they appear as victims, with no quota and no credits.**

### 3.2 Operational roles

- **AI agent (sivel3agent)**: external component operated by Pasos de Jesús, 
  it runs locally and securely. It monitors public sources (news, RSS, APIs) 
  to detect potential human rights violations and also analyzes citizen 
  proposals (URL or notes) to build a case when possible. It generates 
  pre-alerts (structured JSON reports following the SIVeL methodology and 
  the Noche y Niebla conceptual framework) and publishes them on sivel.xyz
  as public domain items.
- **Documenters**: investigate citizen alerts, turn them into structured 
  cases and take part in peer review. Their role depends on their effective 
  work on the platform, not only on trust. They receive a higher quota of
  monthly credits as well as a stipend in USDT or if the cases per month
  are under a threshold they receive a compensation in USDT according to 
  the amount of cases and the work on them; if there is no enough USDT in 
  the regional fund, they receive the equivalent in credits. Concrete 
  amounts are proposed in doc/design.md, subject to change.
- **Regional publishing validators** (for example the CINEP Political 
  Violence Data Bank in Colombia): a recognized human rights organization 
  of the region that performs the final audit for its region, 
  certifies cases on the blockchain and may publish a periodical 
  publication with the cases. It keeps its own internal information system 
  with full private access to all the data of its region. It also helps 
  authenticate victims and their relatives when needed.

### 3.3 Professional and funding roles

- **Professional users** (researchers, journalists, security companies,
  institutions): access the case database and specialized tools through a
  **credit system**. They buy credits at a price that depends on their 
  country and role.
- **Donors**: donate USDT to document cases in specific regions or as
  micro-reparations to victims registered on the platform. They receive
  recognition and courtesy credits.

## 4. Pre-alert market

Pre-alerts come from citizens (proposals by URL or notes) and from the 
external AI agent (described in §3.2). Citizens can (1) send a proposal of
prealert for analysis and if it is a prealert, acquire it during a priority
window --after that window the prealert enters the general pre-alert market, 
(2) buy a pre-alert in the general market and if it becomes an alert after
a documenter scoring, receive a reward in USDT from the regional fund 
(or credits if there is not enough USDT in the fund).
Prices are in doc/design.md subject to change.

Users browse pre-alerts on an interactive map. To access the full details 
they pay in credits; after the purchase they investigate, improve and submit 
the pre-alert as a citizen alert. If a documenter verifies it, the citizen 
receives the reward in USDT from the regional fund (or the equivalent in
credits if there is not enough USDT in the fund).


## 5. Financial model and revenue distribution

Credits are bought with USDT, received monthly as a free allowance and earned 
through contributions. Every operation has a cost measured by the resource 
it consumes and is only charged if it succeeds; the concrete schedule, 
prices and refunds are in `doc/design.md`.

**Regional donations** are reserved to pay citizen alerts of the region and 
the stipends of the documenters of that region. From every donation, 
when the backend verifies it, **10% goes as cashback to the donor in SLEARN** 
and **90% to the region's fund**.

The percentages in the following table apply to **what is raised by 
buying credits** (and, when they exist, by subscriptions): it is the new 
money entering sivel.xyz. They do **not** apply to regional donations or 
to the SLEARN reserve. Buying a pre-alert, a case sheet, an export or a 
consultation day consumes credits that were already bought; it does 
not distribute money again.

| Recipient | Percentage of credit purchases | Notes |
| :---- | :---- | :---- |
| **CINEP Data Bank** | 20% | Data access, conceptual framework, internal process. Subject to it continuing to produce information and keep its ethical principles. |
| **Pasos de Jesús (operator)** | 30% | Capped at **$1,500 USD per month**. Operation, development, hosting, AI agent, seed capital. |
| **Regional funds** | 30% | To pay alerts and cases to citizens and documenters of all the regions. |
| **Restoration Fund (victims)** | 10% | Welcome bonus, reparations, commemorative events, memory reforestation. |
| **Church Fund** | 10% | Verified pacifist churches (through learn.tg). |

**Cap mechanism:** if 30% of the monthly credit income for PdJ exceeds $1,500 
USD, the surplus is distributed equally among the Restoration Fund, the 
Church Fund and each active regional contract.

**Adjustments:** Pasos de Jesús may change the percentages to address 
operational, ethical or legal concerns, informing all users of the platform.

**Data license:** cases coming from the CINEP Data Bank are licensed under 
**Creative Commons Attribution (CC BY)**. Information coming from system 
users and from the AI agent is **public domain**.

The **Church Fund** share goes to learn.tg's church fund wallet; the church 
directory, verification and distribution rules belong to learn.tg. 

The **Restoration Fund** share goes to the wallet managed by the system. 
Technical details are in doc/design.md.


## 6. Sustainability

- **Buying credits with USDT will be the real money intake.** The operational 
  requirements for enabling purchases are documented in `doc/design.md` and 
  `doc/environments.md`.
- **The purchase price of the credit varies with the income band** published 
  by learn.tg, so lower-income countries pay less and **Colombia is the 
  reference price**. Operations cost the same credits worldwide and 
  rewards keep their incentive character. The exact formula and current 
  values are in `doc/design.md`.
- **The operator funds sivel.xyz from a personal fund** until the model 
  reaches sustainable income or the fund is depleted.

## 7. Scalability

This decentralized hybrid-funding mechanism is inherently scalable.
As the project grows, new regions can be added, letting the system expand
organically wherever there is a need for ethical testimony and community
support.

**Use:** when starting in a new region, the service operator (Pasos de Jesús) 
can initially play the documenter role while local documenters emerge.

## 8. Success metrics

- **System integrity**: 1 Regional Validator and at least 3 Documenters on 
  board (of whom at least 1 is from the Network of Data Banks in Colombia).
- **AI agent effectiveness**: the agent consistently produces relevant 
  pre-alerts that lead to verified citizen alerts.
- **Citizen participation**: a growing number of active citizens who propose, 
  buy, investigate and improve pre-alerts.
- **Immutable record**: a steady flow of documented cases certified on the
  blockchain.
- **Sustainability**: the pay-per-researcher model generates enough income 
  to cover operating costs, hardware, rewards for citizen alerts and 
  documenter stipends.
- **Donations to victims**: victims receive the welcome bonus.
- **Platform functionality**: all core functionality implemented and running in
  production on sivel.xyz.
- **Recurring income**: active subscriptions, retention.
- **Cost per documented case**: to know whether the model is sustainable 
  or merely not running a deficit.

---

**Updated:** 2026-12-17
**Status:** Draft.
