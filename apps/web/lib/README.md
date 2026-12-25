# lib/ — Logic Modules

> *"Let the wise listen and add to their learning"* (Proverbs 1:5, CSB)

Directory of logic modules shared between components and API routes.

| File | Purpose |
|------|---------|
| `donate.ts` | Orchestrates the unified donation: builds the ERC-20 transaction, sends it through the effective EIP-1193 provider (in-app wallet or external EIP-6963), and calls the backend for assignment. See `doc/donation-flow.md`. |
| `slearn.ts` | SLEARN cashback for donors: transfers 10% of the USDT and calls `mintAndReserve` on the SLEARN contract (replaces the retired learn.tg Learning Points API). |
| `learnTgPartner.ts` | Partner channel with learn.tg (`GET /api/verify`): signs with the dedicated `LEARNTG_AUTHPARTNER_PRIVATE_KEY` (the key is chosen by `LEARNTG_ADDRESS`; fallback `PRIVATE_KEY`, then `SIVEL3_MESSAGES_PRIVATE_KEY`), caches the answer 5 minutes and **fails closed**. Keeps only the boolean plus the income band (`gniBand`, `bandCutsVersion`, `gniBandAverage`); learn.tg's `name`/`countryId` are discarded. |
| `errors.ts` | Translates wallet/blockchain errors to user-friendly messages (`parseWalletError`). |
| `logger.ts` | Unified logging system with floating debug console for embedded browsers. See `doc/mobile-debug-console.md`. |
| `debug.ts` | Debug utilities: `safeStringify` for circular objects, `debugLog`. |
| `alertsPublicas.ts` | Public projection of a published alert (R-#22): summary and detail without `citizen_notes`, wallets or score. |
| `prealertaFirma.ts` | Documenter EIP-191 signatures for the review queue, publish and unpublish (`revisar|publicar|despublicar`); the role is decided by the requirement matrix, not here. |
| `documenter.ts` | Documenter role (`DOCUMENTER_WALLETS` today; it moves to a database role, `VISION.md` §3.2, R-#52), signature window and the single-use nonce store — the window and the nonce come from `@pasosdejesus/m/auth/action` ([R-#82](https://gitlab.com/pasosDeJesus/m/-/work_items/82)). |
| `documenterClient.ts` | Browser side of those signatures (personal_sign + nonce). |
| `claims.ts` | Claims of learn.tg for this site (https://gitlab.com/pasosdeJesus/m/-/work_items/78 §2.1): requests `POST /api/claims` signed as a partner and verifies the HS256 token **offline** with `@pasosdejesus/m/auth` (`verifyClaims`, m 0.46.1). Keeps the opaque account (`sub`), the revocation `epoch`, the booleans and the income band; `pasaporteConsistente()` accepts the `passport_consistent`/`id_verified` alias, so it works with any `m` that knows either name; fails closed without `CLAIMS_SECRET_SIVEL3`. `emisorEsperado()` reads the expected `iss` from `LEARNTG_ISSUER`, then `CLAIMS_ISSUER`, and defaults to the API base: the issuer names the learn.tg instance (dev `:9001`, production `https://learn.tg`). |
| `sesion.ts` | Site session (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2): signed cookie (`auth/cookie`) with the wallet, the opaque `sub`, `epoch`, the boolean claims, the income band and `claimsAt`; `asegurarReclamos()` refreshes them and keeps the last good ones for a 24 h grace, `estadoReclamo()` answers `si`/`no`/`stale`. `GET /api/session` refreshes stale claims and reissues the cookie. |
| `sesionClient.ts` | Browser side of the session: asks `GET /api/session?nonce=1`, signs the SIWE message with the effective provider, posts it and deletes the cookie on logout. The cookie is HttpOnly, so it never reads it. |
| `requisitos.ts` | Requirement matrix per action (https://gitlab.com/pasosdeJesus/m/-/work_items/78 §2.5): `none`, `wallet`, `documenter` or `claim:<nombre>`, with `exigirRequisito()` as the server guard and stable codes (`missing_wallet`, `missing_claim:<nombre>`, `claims_stale`, `no_documenter`). Buying a pre-alert requires learn.tg verification: with a session the claim applies (stale claims are refreshed on demand); without one it consults `/api/verify` and fails closed (`claims_stale`). |
| `sivel3agent.ts` | Service channel to the documentation assistant: the seven-line message, its signing and the `X-Sivel3-*` headers come from `@pasosdejesus/m/auth/channel` ([R-#82](https://gitlab.com/pasosDeJesus/m/-/work_items/82)). |
| `cobros.ts` | Charges one operation against the wallet balance: checks monthly reload, then `gastar()` with a wallet-scoped idempotent reference, the rule and `gas_version`; returns `duplicada` so routes with side effects do not repeat them. `cobrarOperacionEnTransaccion()` runs the charge inside the caller's transaction for atomic side effects (API key, day pass). |
| `ventanaPrealerta.ts` | 24 h exclusive window of a citizen draft; when it expires the pre-alert goes back to the market (`pending`), lazily on the next read or purchase. |
| `filtros.ts` | Map filter changes (`VISION.md` §5, R-#17): anonymous 5/day per IP (`LIMITES_FILTRO`), then a wallet pays `GAS.filtro` (2 credits) through `cobrarOperacion` with an idempotent reference; `POST /api/cases/filtro`. Zoom and pan are never counted. |
| `quota.ts` | Detail quota of R-#17 (3/day anonymous, 16/24 per month) with an atomic `ON CONFLICT` counter. |
| `creditos.ts` | Credit ledger of R-#17 and R-#72: idempotent credit/debit by `(wallet, reference)`, no negative balance, every row carries `gas_version` and `rule` and purchases store `usdt_micro` (R-#75); `cuotaMensual()` (top up to 100 after one month since the last reload), `historialDe()`, day pass and API packs. |
| `victimas.ts` | Victim accreditation (R-#74): `esVictimaAcreditada`, `esVictimaDeCaso` (all cases where the accredited `person_id` is a victim are free), `acreditarVictima`, `revocarVictima`, minimal status query; permanent/temporary name anonymization (`solicitarAnonimizacionVictima`, `personasAnonimizadas`) without personal data. |
| `fondos.ts` | Unified tithe and Restoration Fund (R-#18/R-#19): 10% of each credit purchase to the learn.tg church fund (`LEARNTG_CHURCH_FUND_ADDRESS`) and 10% to the Restoration Fund wallet (`RESTORATION_FUND_PRIVATE_KEY`), idempotent in `tithe_transfer` with pending retries/stale-claim recovery and public read (`diezmosPublicos`); victim welcome payouts (`VICTIM_FUND_PAYOUT_USDT`, max 5) and queued retries in `victim_fund_payout`. |
| `fondosRegionales.ts` | Regional fund payouts (R-#78): citizen rewards (2–5 USDT or `score × 100` credits fallback), documenter compensation (`7 − score` or 6 USDT, monthly stipend cap), `withdraw` of `SIVeL3RegionalDonationV2` with owner key, auditable `regional_payout`, idempotent pending retries and the 30% regional share of credit purchases (`regional_share_transfer`). |
| `topeIngresos.ts` | Monthly income cap (R-#75): base from `credit_ledger.usdt_micro`, 30% PdJ capped at $1,500 and surplus split among Restoration, Church and each active region (`income_cap_period` / `income_cap_transfer`). |
| `tiers.ts` | Professional tiers assigned by the operator (R-#88): multipliers for the USDT credit price and rule suffix `:rol:<tier>`. |
| `casoEstructurado.ts` | Structured case loader for `/api/cases/:id/structured` (victims, collective victims, acts, contexts, observations); never includes identity documents. |
| `exportacion.ts` | DTD-based export for `/api/cases/:id/export`: `relatoDeCaso()` / `aJson()` (`doc/relato.schema.json`) and `aXrlat()` (XML of DTD `relatos-099`), with aggregate victim data and no names. |
| `walletRequest.ts` | Resolves the paying wallet from `x-wallet`, `x-buyer-address`, `wallet` query or signed pass; idempotency key helper. |
| `purchaseGate.ts` | Optional temporary whitelist for buying credits only (`SIVEL3_PURCHASE_WALLETS` on `/api/credits/purchase`, in addition to the hidden `TEST_BUY_CREDITS` list): empty = credit purchase closed; spending free/earned/granted credits is not gated. Credit purchase also requires learn.tg verification and a valid income band. |
| `prealerts.ts` | 24 h author priority (`priority_until`), draft-expiry release to the market (`liberarDraftsVencidos`), immediate release helper. |
| `prealertasFunnel.ts` | Operator pre-alert funnel: groups pre-alert counts by status in market-flow order and computes totals and percentages for `GET /api/pre-alerts/funnel`. |
| `notificacionesCredito.ts` | Wallet credit notifications (R-#90): creates idempotent `creditos_cuota`/`bono_bienvenida` notifications via `@pasosdejesus/m/notifications` and repairs missing ones from `credit_ledger` (`sincronizarNotificacionesCredito`). |
| `operator.ts` | Operator wallets (`OPERATOR_WALLETS` today, R-#52 later): `isOperatorWallet()` for allowing their site session to read `recipient='operator'` notifications and the pre-alert funnel. |
| `notasCiudadanas.ts` | XChaCha20-Poly1305 (libsodium addon, 24-byte nonce) encryption of citizen notes (`pre_alert_note`): `cifrarNota()`, `descifrarNota()`, and `notasCifradasConfiguradas()`; uses `SIVEL3_NOTES_KEY` (32 bytes base64/hex) and fails closed when key or addon is missing. |
| `precios.ts` | Price table (gas schedule, `GAS_VERSION`) of `VISION.md` §5: credits per operation, GNI-PPP band → USDT per 100 credits (`precioCredito100`, `creditosPorUsdt`, requiring a verified band and known `bandCutsVersion`; no unverified tariff), `precioPrealerta()`, `precioConvertirPrealerta()` and `recompensaCreditos()` (`score × 100`). |
| `buyPreAlert.ts` | Buys a pre-alert with credits: a single signed `POST /api/pre-alerts/:id/buy` (`comprar:{id}:{sha256}:{ts}:{nonce}`), no transaction and no gas (the legacy 1 USDT `tx_hash` path answers `410 legado_eliminado`). |
| `ventanaPublica.ts` | Public corpus window (R-#22) from `PUBLIC_CASES_FROM`/`PUBLIC_CASES_TO`: validates the dates, decides `fueraDeVentana` and formats the text for the UI. |
| `accesoPublico.ts` | Row caps of the public map (2,000 anonymous, 10,000 with the wallet) and whether the access notice applies: only when the query widens the window and exceeds the cap. |
| `usdtTransfer.ts` | Verifies a USDT `Transfer` receipt to a given address (credits purchase). |
| `utils.ts` | General utilities (`cn()` for Tailwind class merging). |
|| `web-analytics.ts` | Web analytics helpers: `recordEvent()` for pageviews, donations, wallet connects. |

For detailed feature and protocol documentation, see `doc/`.
