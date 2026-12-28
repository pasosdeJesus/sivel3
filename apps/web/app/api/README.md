# app/api/ — Internal Next.js Endpoints

> *"Let your 'yes' be 'yes' and your 'no' be 'no'"* (Matthew 5:37, CSB)

These endpoints are consumed by the frontend and in turn query the shared PostgreSQL database with Kysely or the blockchain.

## Endpoints

| Route | Method | Purpose | Data source |
|-------|--------|---------|-------------|
| `/api/cases/counts` | GET | Count cases, victims, and acts with filters | Kysely → PostgreSQL |
| `/api/cases/geojson` | GET | GeoJSON of cases for the map | Hardcoded (placeholder) |
| `/api/cases/datos-osm` | GET | OSM data for interactive map | Kysely → PostgreSQL |
| `/api/cases/[id]` | GET | Case detail by ID (case, victims, alleged perpetrators) | Kysely → PostgreSQL |
| `/api/cases/[id]/structured` | GET | Structured case with victim records (10 credits, per call unless `idempotency-key`; victims are not exempt; see `doc/design.md` §8) | Kysely → PostgreSQL + credits |
| `/api/cases/[id]/export` | GET | Relato export JSON (`doc/relato.schema.json`) or XRLAT (DTD `relatos-099`) (50 credits, per call unless `idempotency-key`; victims are not exempt; see `doc/design.md` §8) | Kysely → PostgreSQL + credits |
| `/api/v1/cases` | GET | Paginated API listing (max 1,000 rows) with API key | Kysely → PostgreSQL + API pack |
| `/api/categories` | GET | Enabled violence categories | Kysely → PostgreSQL |
| `/api/departments` | GET | Enabled Colombian departments | Kysely → PostgreSQL |
| `/api/regions` | GET | Donation regions (supports `?locale=es`) | Kysely → PostgreSQL |
| `/api/regions/[id]/balance` | GET | On-chain balance of a region | Viem → Celo blockchain |
| `/api/alleged-perpetrators` | GET | Enabled alleged perpetrators | Kysely → PostgreSQL |
| `/api/donations/assign` | POST | Assign donation: verifies tx on-chain, calls the V2 contract, mints donation SBTs, and increments Learning Points on learn.tg | Viem + Kysely + HTTP |
| `/api/asistente/[...ruta]` | GET/POST/DELETE | Documenter-only, EIP-191 signed proxy to `sivel3agent` (nonce per action; `Retry-After`/`Location` propagated): ingestion, status, extraction, XRLAT, candidates, deletion. The browser never talks to the agent | HTTP (signed) |
| `/api/pre-alerts` | POST | Documenter alert from the assistant (`converted`, `origin='documenter'`, dedup by `event_hash`; never in the market) | Kysely → PostgreSQL |
| `/api/pre-alerts/[id]/release` | POST | Author-signed release of a draft to the market (50 credits) before the 24 h priority expires | Kysely → PostgreSQL |
| `/api/pre-alerts/funnel` | GET | Pre-alert funnel counts by status (site session of a wallet in `OPERATOR_WALLETS` only) | Kysely → PostgreSQL |
| `/api/pre-alerts/convert` | POST | Buyer-signed conversion request (R-#93): saves notes, keeps the pre-alert `reserved` and returns `{requires_editor, editor_url}`; the case is created and charged by `POST /api/casos` | Kysely → PostgreSQL |
| `/api/casos` | POST | Creates a `sivel2_gen` case from a pre-alert with the SIWE session (`sivel3_engine` in one transaction with `pre_alert.caso_id`, conversion charge, state transition and `msip_bitacora`); buyer → `converted`, documenter → `paid` | Kysely → PostgreSQL + `generated-sivel3_engine` |
| `/api/casos/[id]` | GET/PUT | Reads or edits a case with its acts and linked pre-alert; buyer / assigned documenter / operator only; validates through the engine and audits the change | Kysely → PostgreSQL + `generated-sivel3_engine` |
| `/api/casos/catalogos` | GET | Catalogs for the case editor (departments, municipalities, perpetrators, categories, contexts, sources, tags, persons); SIWE session required | Kysely → PostgreSQL |
| `/api/propuestas/apelacion` | POST | Signed appeal after `sin_caso`; creates an operator notification via `@pasosdejesus/m/notifications` | Kysely → PostgreSQL |
| `/api/notifications` | GET | Operator notifications (site session of a wallet in `OPERATOR_WALLETS` only) | Kysely → PostgreSQL |
| `/api/notifications/me` | GET | Wallet notifications of the session (`credit_ledger` repair + shared `m` module) | Kysely → PostgreSQL |
| `/api/notifications/me/read` | POST | Mark the session wallet's notifications as read (all or `{ id }` / `{ ids }`) | Kysely → PostgreSQL |
| `/api/credits/history` | GET | Ledger movements with `rule`/`gas_version` | Kysely → PostgreSQL |
| `/api/credits/api-pack` | GET/POST | 500-credit API pack (1,000 calls, one key per wallet; charge and key in one transaction) | Kysely → PostgreSQL |
| `/api/credits/purchase` | POST | Hidden credit purchase (USDT → treasury) requiring learn.tg verification, a valid income band and server-assigned professional tier: rejects unverified wallets (403 `missing_claim:passport_consistent`) and missing/outdated bands (503 `banda_no_disponible`) before checking the transfer; then verifies payment, credits credits, records/sends 10% church + 10% Restoration Fund tithe and the 30% regional share, retries pending tithe obligations and victim payout queue | Viem + Kysely + PostgreSQL |
| `/api/credits/tithe/process` | POST | Operator retry of pending tithe obligations (`x-credits-secret`) | Viem + Kysely + PostgreSQL |
| `/api/regions/payouts/process` | POST | Operator retry of pending regional rewards/compensation and 30% regional share (`x-credits-secret`) | Viem + Kysely + PostgreSQL |
| `/api/credits/cap/process` | POST | Monthly income cap and surplus redistribution (R-#75, `x-credits-secret`) | Viem + Kysely + PostgreSQL |
| `/api/transparency/regional-funds` | GET | Public auditable regional payouts (no personal data) | Kysely → PostgreSQL |
| `/api/transparency/income-cap` | GET | Public monthly cap calculation and surplus distribution | Kysely → PostgreSQL |
| `/api/credits/price` | GET | Price per 100 credits by income band and professional tier | Kysely → PostgreSQL |
| `/api/credits/tier` | GET/POST | Query or operator-assign professional tier (site session of a wallet in `OPERATOR_WALLETS`) | Kysely → PostgreSQL |
| `/api/credits/grant` | POST | Operator credit adjustment without crypto (site session of a wallet in `OPERATOR_WALLETS`) | Kysely → PostgreSQL |
| `/api/transparency/tithe` | GET | Public tithe transparency read (`tithe_transfer`: amount, destination, status, transfer hash; no purchase hash) | Kysely → PostgreSQL |
| `/api/victims/accreditation` | GET/POST/DELETE | Victim accreditation status, operator (session of `OPERATOR_WALLETS`) or documenter accreditation and revocation; POST triggers Restoration Fund payout or queue (`fondo_victima`) | Kysely + Viem |
| `/api/victims/fund/process` | POST | Operator retry of Restoration Fund victim payout queue (`x-credits-secret`) | Viem + Kysely + PostgreSQL |
| `/api/victims/anonymization` | GET/POST/DELETE | Victim permanent/temporary name anonymization preference (R-#74; operator via session of `OPERATOR_WALLETS`) | Kysely → PostgreSQL |
|| `/api/credential/breakdown` | GET | SBT counts by type (JOIN `credential_emission` + `credential_metadata`) | Kysely → PostgreSQL |
|| `/api/credential/leaderboard` | GET | Top donors with SBT counts (`?limit=10`) | Kysely → PostgreSQL |
|| `/api/credential/wallet/[wallet]` | GET | SBTs + donation summary for a specific wallet | Kysely → PostgreSQL |
|| `/api/credential/mint-connector` | POST | Mints Connector + Global Founder SBTs on wallet connect | Viem + Kysely |
|| `/api/credential/mint-explorer` | POST | Mints Explorer SBT when user has viewed ≥3 distinct cases | Viem + Kysely |
|| `/api/web-analytics/event` | POST | Records a web event (pageview, donation, wallet connect) | Kysely → PostgreSQL |
|| `/api/web-analytics/summary` | GET | Aggregated analytics (page views, wallets, IPs, donations, SBTs) | Kysely → PostgreSQL |
|| `/api/web-analytics/timeline` | GET | Daily timeline for a metric (`?metric=pageviews&days=30`) | Kysely → PostgreSQL |

## Key endpoints detail

### `POST /api/donations/assign`

Full flow documented in `doc/donation-flow.md`. Receives `{ regionId, donor, amount, txHash }`, verifies the USDT transfer on-chain, executes `assignDonation` on the contract, mints cumulative donation SBTs (Donor, Bronze, Silver, Gold, Diamond) when thresholds are reached, and finally notifies learn.tg to increment Learning Points.

### `GET /api/cases/datos-osm`

Reads the map markers from the shared database (`sivel2_gen_caso` JOIN `msip_ubicacion`), replicating the `Sivel2Gen::Conscaso` filter scopes (`filtro[fechaini]`, `filtro[fechafin]`, `filtro[departamento_id]`, `filtro[presponsable_id]`, `filtro[categoria_id]`). It serves only the id and coordinates, requires `bbox`/`zoom`, aggregates into cells when zoomed out, caps the response at 5,000 rows and sets `Cache-Control`/`ETag` (https://gitlab.com/pasosdeJesus/sivel3/-/issues/69). No longer goes through Rails.

### `GET /api/cases/[id]`

Reads a case and its alleged perpetrators from the shared database with Kysely. Victims are returned as a count (`victimas_count`), not by name: the public read is anonymous (https://gitlab.com/pasosdeJesus/sivel3/-/issues/69). No longer goes through Rails.

### `GET /api/regions/[id]/balance`

Reads the balance directly from the `RegionalDonation` contract on Celo using Viem.
