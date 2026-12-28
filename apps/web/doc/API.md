# SIVeL 3 — Public API Reference

> "The truth will set you free" (John 8:32)

All endpoints are read-only except where noted. Base URL: `https://sivel.xyz`.

---

## Reference Data

### `GET /api/regions`

Donation-enabled regions.

**Query:** `?locale=en|es`

**Response:** `{ id: number, nombre: string }[]`

---

### `GET /api/regions/[id]/balance`

On-chain balance for a region's donation contract.

**Response:** `{ regionId: number, balance: string }`

---

### `GET /api/departments`

Colombian departments with active cases.

**Response:** `{ id: number, nombre: string }[]`

---

### `GET /api/categories`

Violence categories aligned with International Humanitarian Law.

**Response:** `{ id: number, nombre: string }[]`

---

### `GET /api/alleged-perpetrators`

Alleged perpetrators (state actors, armed groups, corporations).

**Response:** `{ id: number, nombre: string }[]`

---

## Cases

### `GET /api/cases/datos-osm`

Geo-referenced case data for the interactive map. Read from PostgreSQL with Kysely (no Rails). It
serves only what the map draws: the case id and its coordinates, bounded by the viewport and
aggregated when zoomed out (https://gitlab.com/pasosdeJesus/sivel3/-/issues/69).

**Query:** `bbox=minLng,minLat,maxLng,maxLat`, `zoom=0..20` (default 4), plus the filters
`filtro[fechaini]`, `filtro[fechafin]`, `filtro[departamento_id]`, `filtro[categoria_id]`,
`filtro[presponsable_id]`.

**Response:** `{ modo: 'marcadores' | 'celdas', total, respuesta: { "<id>": { latitud, longitud } },
celdas?: [{ latitud, longitud, n }] }`. Below zoom 11 the server aggregates into cells (0.5°,
0.1° and 0.02° by zoom); from zoom 11 it returns markers. Maximum 5,000 rows (`413`),
`Cache-Control: public, s-maxage=300` with `ETag`/`304`, and 60 requests/min per IP (`429`).

---

### `GET /api/cases/counts`

Aggregated case counts matching filters. Used by the map for marker counts.

**Query:** Same filter params as `datos-osm`.

**Response:** `{ casos: number, victimas: number, actos: number, victimizaciones: number }`. Limited to 60 requests/min per IP (`429`).

---

### `GET /api/cases/[id]`

Single case detail.

**Response:** Case object with `victimas_count`, `actos` (`[{ categoria, presunto_responsable }]`, includes the violence categories of the case), `presponsables` and `presentacion`, the NyN general-report factorisation by type of violence, category (with `supracategoria`) and alleged perpetrator (`tipos[].categorias[].presuntos[]`), built from individual and collective acts plus categories assigned to a perpetrator without victims; each group carries `victimas_count` and, with a session, its victims. Victim names are personal data: anonymous callers only get counts (confidentiality, `PRINCIPLES.md` §2); with a site session the response also carries `victimas` (`[{ nombre, categorias }]`) and victim names inside `presentacion`, hiding the name of victims marked as anonymized. `cuota` returns `{ restantes, creditos }`: anonymous visitors have a daily quota and no credits; with a site session each detail is charged 10 credits, so `creditos` reports the new balance (accredited victims of the case are exempt). The endpoint is limited to 120 requests/min per IP; wallets' credits are tracked in https://gitlab.com/pasosdeJesus/sivel3/-/issues/17.

---

### `GET /api/cases/[id]/structured`

Case structured payload (10 credits, `VISION.md` §5): victims, collective victims, acts
with perpetrator, contexts and observations. Requires a wallet (`?wallet=`, `x-wallet`
header or session); spending free or earned credits is not gated (only buying credits is
restricted). Victims do not get this operation free (R-#74 grants only the
detail of the cases where their `person_id` is a victim).

---

### `GET /api/cases/[id]/export`

Exports the case as a relato (50 credits) as `format=json` (default) or `format=xrlat`,
following `doc/relato.schema.json` / DTD `relatos-099`: `{ relatos: [relato] }` or the
XRLAT XML. Requires a wallet; returns `Content-Disposition` and
`X-Credito-Costo`/`X-Credito-Saldo` headers. The former upstream alias names
(`/estructurado`, `/exportar`) and `/api/credits/consulta` were removed; see
`doc/design.md` §8 for the canonical credit endpoints.

---

### `GET /api/transparency/tithe`

**Public.** Reads the unified tithe ledger (`tithe_transfer`) ordered by newest first:
`{ porcentajes: { church: 10, restoration: 10 }, limit, transferencias: [{ id, kind,
amount_usdt, destination, status, tx_hash, created_at, updated_at }] }`.
The purchase transaction hash is not exposed; only the tithe transfer hash is public. No
personal data or configuration secrets are included; `limit` is capped at 500.

---

### `GET /api/v1/cases`

Paginated automated access (`limit` max 1,000, `offset`). Requires an API key bought
with `POST /api/credits/api-pack` (`Authorization: Bearer …` or `x-api-key`; it charges
the 500 credits of the pack, spending free/earned credits without any whitelist); each call
consumes one of the 1,000 prepaid calls and answers `402 sin_llamadas_api` when exhausted.

---

## Credentials (SBTs)

All credential endpoints read from `credential_emission` + `credential_metadata` cache tables
and the `PasosDeJesusCredentials` contract on Celo.

### `GET /api/credential/[tokenId]`

**Public.** ERC-1155 metadata JSON for a credential badge. Immutable (cached 1 year).

**Response:**
```json
{
  "name": "Connector",
  "description": "SIVeL 3 Credentials — Achievement",
  "image": "https://sivel.xyz/img/credential/2.png",
  "attributes": [
    { "trait_type": "Collection", "value": "SIVeL 3 Credentials" },
    { "trait_type": "Type", "value": "Achievement" }
  ]
}
```

---

### `GET /api/credential/breakdown`

**Public.** SBT types with mint counts. Used by `/stats` page.

**Response:** `{ tokenId: number, chainId: string, name: string, imageUrl: string, count: number }[]`

---

### `GET /api/credential/leaderboard?limit=10`

**Public.** Top donors by total USDT donated, with SBTs earned.

**Response:** `{ wallet: string, totalDonatedUsdt: string, sbtCount: number }[]`

---

### `GET /api/credential/wallet/[wallet]`

**Public.** Wallet profile: SBT badges earned, donation summary, first activity.

**Response:**
```json
{
  "sbts": [{ "tokenId": number, "name": string, "imageUrl": string, "earnedAt": string }],
  "totalDonated": "string",
  "donationCount": number,
  "firstActivity": "ISO date"
}
```

---

## Web Analytics

All analytics read from `web_event` table.

### `GET /api/web-analytics/summary`

**Public.** Aggregated stats: page views, unique wallets/IPs, donation conversion, top pages, on-chain KPIs.

**Response:**
```json
{
  "pageViews": { "24h": number, "7d": number, "30d": number },
  "uniqueSessions": { "24h": number, "7d": number, "30d": number },
  "uniqueWallets": { "24h": number, "7d": number },
  "uniqueIps": { "24h": number, "7d": number },
  "donationConversion": { "started": number, "completed": number, "rate": number },
  "errors24h": number,
  "topPages": [{ "path": string, "views": number }],
  "onChain": {
    "totalDonations": number,
    "totalUsdtDonated": string,
    "uniqueDonors": number,
    "totalLearningPoints": string,
    "donationsByRegion": [{ "regionId": number, "count": number, "total": string }]
  }
}
```

---

### `GET /api/web-analytics/timeline?metric=<name>&days=<n>`

**Public.** Daily aggregated counts for chart rendering.

**Params:**
- `metric` — `pageviews` (default), `uniqueWallets`, `uniqueIps`, `errors`, `donations`
- `days` — number of days (default 30, max 90)

**Response:** `{ metric: string, days: number, data: [{ date: string, count: number }] }`

---

## Health

### `GET /api/health/credentials`

Checks if credential contracts are reachable on Celo and Base.

**Response:** `{ celo: boolean, base: boolean, timestamp: string }`
- Status 200 if at least one chain is healthy; 503 if both unreachable.

---

## Internal Endpoints

These are called by the frontend/backend and are **not intended for direct public use**:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/credential/mint-connector` | POST | Mints Connector SBT on wallet connect |
| `/api/credential/mint-explorer` | POST | Mints Explorer SBT after 3+ case views |
| `/api/donations/assign` | POST | Verifies on-chain donation, assigns to region, awards LP |
| `/api/web-analytics/event` | POST | Records a client-side analytics event |
| `/api/asistente/[...ruta]` | GET/POST/DELETE | Signed proxy to the documentation assistant (`sivel3agent`): ingestion, status, extraction, XRLAT, candidates, deletion |
| `/api/pre-alerts` | POST | Documenter's pre-alert draft from the assistant |
| `/api/pre-alerts/sync` | POST | Agent-signed pre-alert: without `citizen_wallet` it is an automatic pre-alert and is born `pending` (market, 50 credits); with `citizen_wallet` it is a citizen draft (`draft`), invisible until paid, owned by that wallet, 24 h priority (`priority_until`/`exclusive_until`), 5 per wallet/day (`cuota_borradores`); expired drafts pass to the market |
| `/api/pre-alerts/[id]/buy` | POST | Reserves a `pending` or `draft` pre-alert by charging credits: 50 in the general market, or 0 for the author acquiring their own citizen draft within its 24 h priority window (the author already paid 50 for the analysis and pays 10 when converting). Debits `prealerta:<id>` (idempotent), stores `price_credits`/`price_rule` and answers `402 creditos_insuficientes` when the balance is short. Credit purchases require the buyer EIP-191 signature (`comprar:{id}:{sha256(body)}:{ts}:{nonce}`); applies the requirement matrix (`lib/requisitos.ts`, `m` work item 78 §2.5): a session of another wallet answers `403 wallet_ajena`, a session whose claims deny the passport answers `403 missing_claim:passport_consistent`, and without a session the old `/api/verify` channel fails closed (`403 claims_stale`). A draft with a known owner only accepts that wallet (`borrador_ajeno`). Victims are not exempt. The legacy 1 USDT `tx_hash` path was removed and answers `410 legado_eliminado` |
| `/api/pre-alerts/[id]/release` | POST | Author-signed (`liberar:{id}:{ts}:{nonce}`) immediate release of the author's draft to the market at 50 credits (`no_autor`, `no_disponible`) |
| `/api/pre-alerts/[id]/take` | POST | Documenter-signed (`tomar:{id}:{ts}`) free claim of a `pending` pre-alert after `PREALERT_TAKE_AFTER_DAYS` in the market (30 by default): becomes `converted` with `origin='documenter'` and returns `editor_url` (`/casos/nuevo?prealerta=<id>`) for the pre-case editor (`aun_en_mercado`, `no_disponible`, `no_documenter`) |
| `/api/pre-alerts/funnel` | GET | Admin pre-alert funnel: counts and percentages per status (`draft`, `pending`, `reserved`, `converted`, `paid`, `published`, `rejected`), total and `by_status`; requires the site session of a wallet in `OPERATOR_WALLETS` (`401 sin_permiso`, `403 no_operador`) |
| `/api/propuestas` | POST | Citizen-signed (`propuesta:{sha256(cuerpo)}:{ts}:{nonce}`) proposal: a news URL or the citizen's own notes. Costs 50 credits for the automatic AI analysis (refunded if the agent fails or the case is duplicated; non-refundable on `sin_caso`, which offers appeal). If a case is found, creates a private `draft` owned by the wallet with 24 h priority to acquire it for 0 credits (`price_credits`, `price_rule`, `priority_until`) and convert it for 10 |
| `/api/propuestas/apelacion` | POST | Citizen-signed (`apelacion:{sha256(cuerpo)}:{ts}:{nonce}`) appeal after `sin_caso`; creates an internal notification for the operator with the URL or notes |
| `/api/notifications` | GET | Operator notifications (`recipient='operator'`), e.g. `propuesta_apelacion`; optional `unread=1` and `limit`; returns `{ notifications, unread }`. Accepts only the site session (`sivel3_sesion`, SIWE) of a wallet in `OPERATOR_WALLETS` (not `x-credits-secret`); no custom headers required. Uses the shared `@pasosdejesus/m/notifications` module |
| `/api/notifications/me` | GET | Notifications of the session wallet (`wallet:<address>`), newest first with `{ notifications, unread }`; optional `unread=1`, `limit`, `offset`. Repairs missing credit notifications from `credit_ledger`; requires a valid site session (`401 sin_sesion`) |
| `/api/notifications/me/read` | POST | Marks the session wallet's notifications as read (all, or `{ id }` / `{ ids: [...] }`); returns `{ success, actualizadas }`; requires a valid site session |
| `/api/pre-alerts/convert` | POST | Buyer-signed conversion request (`convertir:{id}:{sha256(cuerpo)}:{ts}:{nonce}`) of a `reserved` alert: since R-#93 it saves optional `citizen_notes`, keeps the pre-alert `reserved` and returns `{success, requires_editor: true, status: 'reserved', editor_url: '/casos/nuevo?prealerta=<id>'}`. The case is created, the conversion charged once (10 creds for a draft, 20 for the market, ref `prealerta:convertir:<id>`) and the pre-alert moved to `converted` by `POST /api/casos` |
| `/api/verify` | GET | Is this wallet verified on learn.tg, and in which income band? Signs with the partner key (`lib/learnTgPartner.ts`), caches 5 min, fails closed, returns `{verified, gniBand, bandCutsVersion}` (no personal data, no country, no exact GNI) |
| `/api/session` | GET/POST/DELETE | Site session (https://gitlab.com/pasosdeJesus/m/-/work_items/82 §4.2): `GET ?nonce=1` issues a single-use SIWE nonce, `POST {message, signature}` verifies it with `auth/siwe` (site domain + allowed chain), asks learn.tg for the claims server-side and sets the signed `sivel3_sesion` cookie (HttpOnly, SameSite=Lax, 12 h, and `Secure` on HTTPS) with `wallet`, `sub`, `epoch`, `claims`, `gniBand` and `claimsAt`; `GET` authenticated also reports `operador` when the wallet is in `OPERATOR_WALLETS` (used to show the operator menu) and refreshes stale learn.tg claims (reissuing the cookie when they change). `DELETE` clears it. The SIWE domain is the first entry of `SESSION_DOMAINS`, else `x-forwarded-host`, else `Host`, else the internal URL (behind a proxy that rewrites the host, without `SESSION_DOMAINS` the wallet prompt shows `localhost:PORT` although the login still verifies); the browser signs the `domain` the endpoint returns. `503 sesion_no_configurada` without `SIVEL3_SESSION_SECRET` |
| `/api/claims` | GET | Claims of this wallet from learn.tg: the server requests `POST /api/claims` signed as a partner and verifies the HS256 JWT **offline** with `@pasosdejesus/m/auth` (`verifyClaims`); returns `{sub, epoch, claims, passportConsistent, gniBand, bandCutsVersion}`, never personal data (`passportConsistent` already resolves the `passport_consistent`/`id_verified` alias, so it does not depend on the `m` version). `501 claims_no_configurado` without `CLAIMS_SECRET_SIVEL3`; the expected `iss` comes from `LEARNTG_ISSUER`, then `CLAIMS_ISSUER`, and defaults to the API base (dev `https://learn.tg:9001`, production `https://learn.tg`); a `502` carries `detalle` (`bad-issuer`, `bad-signature`, `bad-audience`, `expired`) for operators |
| `/api/alerts` | GET | Published alerts (reviewed documenter cases): paginated, no personal data |
| `/api/pre-alerts/review` | GET | Documenter-signed queue of `converted`/`paid`/`published` documenter alerts (includes `caso_id` for the linked pre-case/case) |
| `/api/pre-alerts/[id]/publish` | POST | Documenter-signed publish (`converted` or `paid` → `published`, records who/when) |
| `/api/pre-alerts/[id]/unpublish` | POST | Documenter-signed rollback (`published` → `converted`) |
| `/api/casos` | POST | Creates a `sivel2_gen` case from a pre-alert (`prealertaId`, `caso`, optional `actos`); requires the site session `sivel3_sesion` (SIWE) of the buyer (`reserved`, within deadline), the documenter assigned to a `converted`/`paid` documenter alert or an operator. In one transaction it persists the case with `sivel3_engine`, stores `pre_alert.caso_id`, charges the buyer conversion once, sets `converted` (buyer) or `paid` (documenter pre-case) and writes `msip_bitacora`; idempotent (`ya_creado: true` when `caso_id` exists), `402 creditos_insuficientes`, `409/410/403` on wrong state/expired/foreign wallet |
| `/api/casos/[id]` | GET/PUT | Reads or edits a case (with its `actos` and linked `prealerta`) under the same session authorization (`puedeEditarCaso`: buyer, assigned documenter or operator); PUT validates and updates through `sivel3_engine`, syncs acts, promotes a documenter pre-alert `converted` → `paid` and audits in `msip_bitacora` (`401/403/404/422`) |
| `/api/casos/catalogos` | GET | Editor catalogs (departments, municipalities, alleged perpetrators, categories, contexts, sources, tags, persons) for a SIWE session |
| `/api/cases/filtro` | POST | Counts/charges one map **filter change** (`VISION.md` §5, R-#17): anonymous 5/day per IP, then `402 cuota_filtro` with `requiere_billetera: true`; with a session wallet it charges `GAS.filtro` (2 credits) with the monthly free allowance first (`402 creditos_insuficientes`). The client calls it once per applied filter (the «Filtrar» button), never per keystroke, pan or zoom; if the quota table fails it fails open (`degradado: true`) |
| `/api/credits/history` | GET | Last ledger entries of a wallet (`limit` <= 100) with `motivo`, `referencia`, `regla` and `gas_version` |
| `/api/credits/balance` | GET | Credit balance of a wallet; reloads the free allowance up to 100 after one month since the last reload and, for a learn.tg-verified wallet, claims the one-time 400-credit welcome bonus (`bienvenida: 400` only on the first claim) |
| `/api/credits/purchase` | POST | Hidden until the operator publishes it (2026-12-14): only wallets listed in `TEST_BUY_CREDITS` (or in the optional temporary test whitelist `SIVEL3_PURCHASE_WALLETS` when defined) get past the gate; any other answers `404 compra_no_disponible` (or `403 compras_no_habilitadas` with the temporary whitelist). The wallet must be verified in learn.tg; an unverified wallet answers `403 missing_claim:passport_consistent` before the on-chain check. Requires a valid `gniBand` with known `bandCutsVersion`; a missing or outdated band answers `503 banda_no_disponible`. Verifies a USDT transfer to `CREDITS_TREASURY_ADDRESS` and credits credits at the income-band price (`gniBandAverage ÷ 25,541.21` USDT per 100, floor 0.10, rounded 0.05) multiplied by the server-assigned professional tier (`standard`/`basic_researcher` ×1, `professional` ×1.25, `institutional` ×1.50); the client never declares role/tier/country. Idempotent by `tx_hash`; the ledger row records the rule (`compra:banda:N@V[:rol:tier]`) and `gas_version`. Also records/attempts 10% church + 10% Restoration tithe, the 30% regional share, pending retries and the victim payout queue; missing keys leave rows `pendiente` without blocking the purchase |
| `/api/credits/tithe/process` | POST | Operator retry of pending `tithe_transfer` obligations (`x-credits-secret`); returns `{ enviados, pendientes }` |
| `/api/regions/payouts/process` | POST | Operator retry of pending regional rewards/compensation and 30% regional-share rows (`x-credits-secret`) |
| `/api/transparency/regional-funds` | GET | Public auditable list of regional payouts (amount, equivalent credits, score, status, tx hash; no personal data) |
| `/api/transparency/income-cap` | GET | Public monthly income cap calculation and surplus distribution (`?period=YYYY-MM`; no personal data) |
| `/api/credits/stipend` | POST | Legacy monthly 4.000-credit stipend to `DOCUMENTER_WALLETS` (credits fallback; cron secret, idempotent per month) |
| `/api/credits/price` | GET | Price per 100 credits for a verified wallet: income band, server-assigned professional tier, multiplier and rule (R-#88) |
| `/api/credits/tier` | GET/POST | Current professional tier of a wallet; operator `POST` (site session of a wallet in `OPERATOR_WALLETS`) assigns `basic_researcher`, `professional` or `institutional` (or `revoke`) |
| `/api/credits/cap/process` | POST | Computes and executes the monthly income cap and surplus redistribution idempotently (`x-credits-secret`; optional `{period}`) (R-#75) |
| `/api/credits/grant` | POST | Operator-granted credits without crypto (site session of a wallet in `OPERATOR_WALLETS`), idempotent by `reference` |
| `/api/credits/api-pack` | GET/POST | Status or purchase of the API pack (500 credits = 1,000 calls + one API key per wallet); charge and key creation run in one transaction; a repeated reference answers `409 referencia_repetida` |
| `/api/victims/accreditation` | GET/POST/DELETE | Minimal victim accreditation status, accreditation by operator (site session of a wallet in `OPERATOR_WALLETS`) or signed documenter with required `person_id` (R-#74), and revocation. POST triggers the Restoration Fund welcome payout (`fondo_victima`: `pagado` or `pendiente`/`en_cola`, USDT amount from `VICTIM_FUND_PAYOUT_USDT`, capped at 5 USDT); GET also reports it when present |
| `/api/victims/fund/process` | POST | Operator retry of the Restoration Fund payout queue (`x-credits-secret`); returns `{ pagados, pendientes }` |
| `/api/victims/anonymization` | GET/POST/DELETE | Victim-requested permanent or temporary name anonymization (victim EIP-191 signature or operator site session of a wallet in `OPERATOR_WALLETS`); structured/detail views omit the name; no personal data stored |
| `/api/operator/citizen-notes/[preAlertId]` | GET | Decrypted read of citizen proposal notes stored in `pre_alert_note`: operator (site session of a wallet in `OPERATOR_WALLETS`) or documenter EIP-191 signature (`nota:{id}:{ts}:{nonce}`, `X-Documenter-*`). Requires `SIVEL3_NOTES_KEY` and returns `no-store`; used by the operator administration panel |

### Assistant proxy (`/api/asistente/[...ruta]`)

The browser signs `asistente:{METHOD}:{ruta}:{sha256(cuerpo)}:{timestamp}:{nonce}` with the
documenter wallet (`personal_sign`) and sends `X-Documenter-Address`, `X-Documenter-Signature`,
`X-Documenter-Timestamp` and `X-Documenter-Nonce`; the proxy verifies the role
(`DOCUMENTER_WALLETS`), the 5-minute window and that the nonce is new (a replayed action
returns `401 nonce_repetido`) before signing the server-to-server request with
`SIVEL3_MESSAGES_PRIVATE_KEY` (`sivel3agent:1` canonical message with the documenter's
opaque user). Allowed routes: `ingesta` (POST), `ingesta/:id` (GET),
`ingesta/:id/reintentar` (POST), `extraer` (POST), `xrlat` (POST), `health` (GET),
`:id` (GET), `:id/candidato` (POST), `candidato` (POST: candidates from the
documenter's own notes, no ingestion) and `:id` (DELETE). The agent responses pass through
unchanged, with `Cache-Control: no-store`, and `Retry-After`/`Location` are propagated
(the UI can wait as long as the agent asks).

The browser sends `fuente.source_id` (the agent's `source_id` from `GET /ingesta/:id`,
**not** the ingestion id) plus `ingesta_id` to `POST /extraer`: the ingestion id applies
the per-ingestion generation quota, feeds the trace (`GET /:id` → `generaciones`) and lets
the candidate copy the generation metadata.

`POST /api/pre-alerts` (documenter signed,
`prealerta:{sha256(cuerpo)}:{timestamp}:{nonce}`)
creates the pre-alert as a documenter **alert under review**: status `converted`,
`origin = 'documenter'`, the documenter as publisher and deduplication by
`event_hash` (the same case returns `409`). It never enters the market (buying
requires `pending`), pays no citizen reward, and cannot be scored by its own
author; the payment for the documented case comes from the documenters fund.

### Public corpus window (R-#22)

`PUBLIC_CASES_FROM` / `PUBLIC_CASES_TO` (YYYY-MM-DD, inclusive; empty = whole archive)
bound what the public endpoints show: `GET /api/cases/datos-osm`, `GET /api/cases/counts`
and `GET /api/cases/:id` apply the window **server-side** (a client-sent
`filtro[fechaini]`/`filtro[fechafin]` wins) and a case outside it answers `404
fuera_de_ventana`. `GET /api/cases/ventana` publishes that configuration to the UI
(`{ ventana: { desde, hasta, activa } }`, cached 5 min) so the map **initialises** its
From/To filters with it: the first view asks for the window, and no information box is
needed. `counts` now restricts the four numbers (cases, victims, acts,
victimizations) to the **same** case set as the map — only cases **with a location and at
least one act** (the plottable ones: 39.866 of 48.187 in dev), and before only `casos`
honoured the dates while the legend did not match — and, when the window is active, returns
`ventana` and `total_archivo` (also plottable) for API consumers.

The map only warns about the access tiers (`lib/accesoPublico.ts`) when the user **widens**
the dates beyond the window **and** the filtered total exceeds the public row cap: 2.000
cases anonymous, 10.000 with the wallet connected (`TOPE_FILAS_ANONIMO` /
`TOPE_FILAS_BILLETERA`, issue 17). Exports are never free: only credits (R-#17) may
export, and the AI surface runs on `sivel3agent`'s local model, never a paid remote API.

### Alerts, quota and credits (R-#22)

**Prealertas: mercado y propuestas.** `POST /api/pre-alerts/sync` (firmado por el
agente) distingue dos caminos. Sin `citizen_wallet` es una **prealerta automática**:
entra al mercado como `pending`, la ve cualquier billetera conectada (R-#46) y se
compra con **50 créditos** (o la toma un documentador cuando lleva `PREALERT_TAKE_AFTER_DAYS`
(30 por defecto) sin comprador). Con `citizen_wallet` es una **propuesta de
ciudadano**: nace `draft`, no aparece en el mercado, sólo la ve su dueño y tiene 24 h
de prioridad para adquirirla por **0 créditos** (y convertirla por **10 créditos**) (o liberarla antes con `POST /:id/release`);
el dueño es esa billetera y **sólo ella** puede pagarla (`403 borrador_ajeno`), con cuota
de 5 borradores por día (`429 cuota_borradores`) contada por billetera. La compra
(`POST /:id/buy`) debita los créditos, guarda `price_credits` y `price_rule` y la pasa a
`reserved`; desde ahí sigue el flujo normal: conversión firmada por el comprador —que
reserva y abre el editor de casos (`/casos/nuevo?prealerta=<id>`), donde al guardar se
cobra una sola vez (10 desde borrador, 20 desde mercado), se crea el caso `sivel2_gen`
enlazado y la prealerta pasa a `converted`— y
calificación 2–5 del documentador, que **paga 2–5 USDT del fondo regional** (o `score × 100` créditos como respaldo) al
`buyer_wallet` (sin transacción en cadena). Si no se adquiere en 24 h, pasa al mercado
como `pending` por **50 créditos**.

**Toma del documentador.** `POST /api/pre-alerts/:id/take` permite a un
documentador tomar sin pagar una prealerta que ya cumplió el plazo de mercado:
el ciudadano tiene prioridad mientras el plazo corre y, al vencer, la prealerta no se
pierde. La toma exige firma EIP-191 (`tomar:{id}:{timestamp}`), mueve la prealerta
a `converted` con `origin='documenter'` y el documentador como `publisher_wallet`
(él no la califica: la revisa otro), y es atómica (dos documentadores no pueden
tomarla a la vez). El documentador construye el pre-caso en el editor
(`/casos/nuevo?prealerta=<id>`), que al guardar enlaza el `sivel2_gen_caso`, cobra nada
y deja la prealerta `paid` (pre-caso) lista para la revisión existente sin
auto-publicar. Listado para el panel: `GET /api/pre-alerts?takeable=1&wallet=…`
(sólo documentadores; `403 no_documenter`). Las alertas creadas por un
documentador desde el asistente no pasan por este camino: nacen `converted` con
`origin='documenter'` y no pagan recompensa de ciudadano.

**Propuesta de ciudadano (borrador).** `POST /api/propuestas` recibe un URL de
noticia o las notas propias del ciudadano, firmadas con su billetera
(`propuesta:{sha256(cuerpo)}:{timestamp}:{nonce}`, cabeceras `X-Citizen-*`). El
envío cuesta **50 créditos** por el análisis automático: se devuelven si el agente
falla o el caso ya estaba duplicado; si el resultado es `sin_caso` no se devuelven y la UI
ofrece una apelación al operador (`POST /api/propuestas/apelacion`, que crea una
notificación). Si el modelo
encuentra un caso, el sitio guarda un `draft` con `publisher_wallet` = ciudadano:
sólo él lo ve durante 24 h, puede adquirirlo por **0 créditos** (`POST /:id/buy`) o
liberarlo antes (`POST /:id/release`); si no lo adquiere, pasa al mercado por **60
créditos**. Cuota: 5 por billetera y día; la UI vive en `/[locale]/proponer` y el
mapa enlaza allí. La información que el ciudadano suministre se supone **de dominio
público y de autoría anónima** (la UI lo advierte antes de enviar). Las notas
aportadas se guardan cifradas en `pre_alert_note` (XChaCha20-Poly1305 de
libsodium vía addon N-API con
`SIVEL3_NOTES_KEY`); sin llave, las propuestas por notas fallan cerradas con `503
notas_no_configuradas`.

`GET /api/alerts` y `GET /api/alerts/:id` son públicas y sólo devuelven alertas
`published`: el caso propuesto, la fuente y las fechas. La proyección vive en
`lib/alertsPublicas.ts` y **nunca** incluye `citizen_notes`, `buyer_wallet` ni la billetera
del documentador (hay prueba que falla si aparecen). Publicar y despublicar exigen la
firma del documentador (`publicar:{id}:{ts}:{nonce}` / `despublicar:…`) y dejan
`published_by`/`published_at` para auditar.

`GET /api/cases/:id` cobra la ficha de caso a la billetera de la sesión (`sivel3_sesion`, ver
`/api/session`): **10 créditos por detalle**, sin vistas gratuitas (salvo víctima acreditada del
caso). El anónimo tiene 3 vistas/día por IP (decisión 2026-12-13); al agotarlas
responde `402` con `code: cuota_detalle` y `limite: 3`. Si la billetera no tiene saldo
responde `402` con `code: creditos_insuficientes` y su `saldo`. El antiguo pase de cuota
(`/api/wallet-pass`, cookie `sivel3_pase`) se retiró el 2026-12-14; si la tabla de cuota o el
cobro no están disponibles, la lectura sigue (falla abierto y se registra el incidente). Con
sesión, la respuesta incluye `victimas: [{nombre, categorias}]` y nombres en `presentacion`
(categorías de violencia de los actos de esa persona en el caso, decisión 2026-12-14); el
anónimo sigue recibiendo sólo `victimas_count` (R-#69).

Los créditos siguen la tabla de gas de `VISION.md` §5 (`lib/precios.ts`, `GAS_VERSION`):
ficha de caso con billetera 10 (anónimo 3/día gratis), caso estructurado 10 (`/api/cases/:id/structured`),
exportación 50 (`/api/cases/:id/export`, JSON or XRLAT), API 500 por 1.000 llamadas
(`/api/credits/api-pack` y `/api/v1/cases`, idea histórica I-#82), análisis de
propuesta 50, adquirir el borrador del autor en 24 h 0 (convertir +10), prealerta en
mercado 50 (convertir +20), recompensa 2–5 USDT del fondo regional o `score × 100`
créditos como respaldo.
Cada billetera recibe **100 créditos gratis**, recargados hasta 100 al reconectar tras un
mes desde la última recarga (no acumulables). Una víctima
acreditada (R-#74, con `person_id` obligatorio de `msip_persona`) ve gratis el detalle de
**todos los casos donde figure como víctima su `person_id`** en `GET /api/cases/:id`; no
tiene compras ni operaciones gratis: las demás operaciones se cobran con créditos.
**Todas las operaciones de gasto funcionan con los créditos gratuitos o ganados sin lista
blanca.** El libro mayor es idempotente por `(billetera, referencia)`, cada asiento guarda
`gas_version` y `rule`, y el historial se consulta en `GET /api/credits/history`. **El estipendio de
documentadores es en créditos, no en cripto**: `make credits-stipend` acredita 4.000 al mes
a cada billetera de `DOCUMENTER_WALLETS` con referencia `stipend:YYYY-MM:<wallet>`, y
`POST /api/credits/grant` permite al operador acreditar o ajustar una billetera
concreta con su sesión de sitio (sin token, sin cadena). La compra con USDT
(`POST /api/credits/purchase`) **está oculta** (decisión 2026-12-14): sólo la habilitan
las billeteras de `TEST_BUY_CREDITS` (o la lista temporal `SIVEL3_PURCHASE_WALLETS` si
está definida); las demás reciben `404 compra_no_disponible` (o `403
compras_no_habilitadas`). Para las habilitadas exige verificación en learn.tg y una
banda de ingreso válida (la resuelve el servidor con la llave de socio): sin verificación
responde `403 missing_claim:passport_consistent` antes de consultar la cadena, y sin banda
o con cortes de otra versión responde `503 banda_no_disponible`. El precio es el de la
banda (`gniBandAverage ÷ 25.541,21`, piso 0.10, redondeo 0.05; no hay tarifa para no
verificados) y exige `CREDITS_TREASURY_ADDRESS` (sin ella responde `503` en vez de inventar
un destino).

**Diezmo y Fondo de Restauración (R-#18/R-#19).** Cada compra de créditos verificada
registra en `tithe_transfer` dos obligaciones idempotentes por `(source_tx_hash, kind)`:
10% a la billetera del fondo de iglesias de learn.tg (`LEARNTG_CHURCH_FUND_ADDRESS`) y
10% a la billetera del Fondo de Restauración derivada de `RESTORATION_FUND_PRIVATE_KEY`.
Las obligaciones pendientes se reintentan en cada compra y por
`POST /api/credits/tithe/process` (`x-credits-secret`); los reclamos vencidos en
`enviando`/`pagando` se recuperan verificando la transacción.
Las transferencias las firma la tesorería (`CREDITS_TREASURY_PRIVATE_KEY` o
`PRIVATE_KEY`, cuya dirección debe coincidir con `CREDITS_TREASURY_ADDRESS`); si falta
dirección/llave o falla la red, la obligación queda `pendiente` y la compra responde 200. El
mismo 10% del fondo financia el desembolso de bienvenida a víctimas acreditadas (5 USDT
por omisión, `VICTIM_FUND_PAYOUT_USDT`): si no hay saldo o llave la víctima entra en
`victim_fund_payout` (fila de espera) y se reintenta al recibir nuevos créditos, en la
siguiente acreditación o con `POST /api/victims/fund/process`.

### Partner verification (`/api/verify`)

`GET /api/verify?wallet=0x…` answers whether the wallet is verified on learn.tg and its
**income band** (the map uses it to invite visitors to verify; `/api/credits/purchase`
requires `verified=true` and uses the band to price credits). The signing happens server-side (`lib/learnTgPartner.ts`) with
the **dedicated partner key** (`LEARNTG_AUTHPARTNER_PRIVATE_KEY`; `LEARNTG_ADDRESS`
decides which key signs, with fallback `PRIVATE_KEY` then
`SIVEL3_MESSAGES_PRIVATE_KEY`), the result is cached for five minutes and **every failure
is a `false`** (no key, timeout, `403`, invalid body), so no SBT is minted on an outage.

Since learn.tg R-#313 the answer is `{verified, gniBand, bandCutsVersion}` (plus
`gniBandAverage`, which stays server-side): the country, the exact GNI and any personal
data are discarded. sivel3 keeps `BANDAS_CORTES_VERSION = 1` in `lib/precios.ts`; a band
published with other cuts is **not** used silently: the purchase fails closed with `503
banda_no_disponible` until the table is updated.
The endpoint is rate limited (60/min per IP) and rejects calls declared as cross-site
(`Sec-Fetch-Site`), but a header-less client cannot be told apart: the real contract is
the signed claims token of `m/REQ/78`, whose verifier (`@pasosdejesus/m/auth/claims`)
ships in `m` 0.46.0 and is not published yet, so today the supported path is this
endpoint.
