# SIVeL 3 - Project Principles

> *"For I, the Lord, love justice; I hate robbery and iniquity"*
> — **Isaiah 61:8**

Our team operates from a deep conviction in the inherent dignity of every 
human person—a dignity that precedes any legal or political framework. 
We welcome partners of all backgrounds who share this
commitment to truth and justice.

---

## Foundational Principles

For the development of SIVeL 3, we adhere to the following principles for 
handling information on political violence. Principles 1 to 4 were suggested by
Jesuit priest Javier Giraldo; **principle 5 is our own** (Pasos de Jesús, the
operator of sivel.xyz) and is not attributed to him.

### 1. Maximum Accessibility

SIVeL 3 and its documentation are practically public domain (ISC license) and 
available on the internet at no cost. All recommended tools use open-source 
licenses (MIT, BSD, GPL). We do not rely on closed-source software.

### 2. Confidentiality of Information Sources

Guaranteeing the confidentiality of sources is paramount, especially in 
sensitive cases involving Human Rights (HR), International Humanitarian Law 
(IHL), and socio-political violence. Security is prioritized throughout 
development.

### 3. Non-Commercialization of Victim Information

Personal information of victims will never be commercialized. This is a foundational ethical commitment of the project, reflected in our donation-based funding model.

### 4. Alignment with International Humanitarian Law

Violence categories must correspond to IHL categories to avoid diluting State responsibility.

### 5. Social Co-responsibility in Sustaining Memory (operator's principle)

*This principle comes from Pasos de Jesús, the operator of sivel.xyz; it is not one of
Javier Giraldo's principles.*

The memory of political violence is a common good that belongs to the victims and to
society. Sustaining it must not fall only on the operator or on foreign donors: society
(researchers, institutions, citizens) shares the responsibility of keeping the system that
custodies it alive. SIVeL 3 must make that co-responsibility easy, with funding mechanisms
that are accessible, transparent and proportional to each actor's capacity, without the
basic access to information ever ceasing to be free for victims and the general public.

---

## Security Practices

*   **Open Source for Public Auditing:** All code is open and auditable by the community.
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
to justice and non-violence, churches must be verified in `learn.tg`. The
verification process includes:
- A declaration by the pastor rejecting Christian Zionism and any theology that
  justifies violence against civilians.
- At least 20 members with connected wallets confirming their membership and
  the same declaration required of the pastor.
- Confirmation by a trusted user that the church does not display symbols of
  political Zionism (e.g., Israeli flags) and does not preach violence.
