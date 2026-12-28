# E2E Testing

End-to-end testing for sivel3 uses `@pasosdejesus/m`'s test runner
(`bin/m test:e2e`), the same system learn.tg uses. Tests have two layers:

- **Smoke** (`e2e/smoke/*.spec.mjs`) — plain HTTP, no browser (fast, ~2 s each).
- **Specs** (`e2e/specs/*.spec.mjs`) — real Chrome via Puppeteer (~30 s each).

`bin/m test:e2e` is only registered **when `e2e/` exists** (this is why it does
not appear in `bin/m --help` in a checkout without the directory). See
https://gitlab.com/pasosdeJesus/sivel3/-/issues/66 for the plan; **Blocks A (smoke)
and B (browser + signature specs) are implemented**.

Two names, used consistently below and in `doc/environments.md`: the **test site**
is `https://sivel.xyz:9001` (another physical server, `celoSepolia`, test data) and
the **production site** is `https://sivel.xyz` (`celo`, real cases). This VM is only
the local sandbox (`http://localhost:4000`).

## Quick reference

| Command | What | Needs Chrome? | Target |
|---|---|:---:|---|
| `make test-smoke` | All HTTP smoke specs | ❌ | `https://sivel.xyz:9001` |
| `make test-e2e` | All browser specs | ✅ | `https://sivel.xyz:9001` |
| `make test-e2e-spec SPEC=<name>` | One spec by filename pattern | ✅ | `https://sivel.xyz:9001` |
| `make test-smoke-prod` | Read-only smokes (`PROD_READONLY_SMOKES`) | ❌ | `https://sivel.xyz` |
| `make warmup` | Compiles the routes of `e2e/warmup-paths.json` | ❌ | `https://sivel.xyz:9001` |
| `make warmup-local` | Same, sequential | ❌ | `http://localhost:4000` |
| `make wait-site` | Waits until `--path` answers (`test:e2e:wait`) | ❌ | `https://sivel.xyz:9001` |
| `make wait-deploy` | Same, plus `EXPECT_CHANGE=1` (a new build is visible) | ❌ | `https://sivel.xyz:9001` |
| `bin/m test:e2e --smoke` | Smoke only | ❌ | ⚠️ falls back to `learn.tg:443` |
| `bin/m test:e2e <pattern>` | Browser specs matching `<name>` | ✅ | ⚠️ `learn.tg:443` |

### ⚠️ Run through the Makefile targets, not a bare `bin/m test:e2e`

The `make` targets export `IPDES=sivel.xyz PUERTOPRU=9001 CHAIN_ID=11142220`.
A bare `bin/m test:e2e` uses the runner defaults (host `learn.tg`, port `443`,
chain `42220` — **production**). Always use the targets, or export the three
variables yourself.

Override the target: `SITE_URL=https://sivel.xyz:9001 bin/m test:e2e`.

### Never run a local server for E2E

The agent's E2E always targets the **deployed test site**:
`https://sivel.xyz:9001`. The operator compiles and deploys; the agent waits for the
new build and tests it:

```sh
WAIT_PATH=/en/cases/osmmap make wait-deploy
CHROME_PATH=/usr/local/bin/chrome make test-smoke
CHROME_PATH=/usr/local/bin/chrome make test-e2e-spec SPEC=public-pages
```

Do **not** start `bin/dev`/`next dev` in this VM for an E2E run (not even briefly):
a local server has a different database, different RPC (the Alchemy key in `apps/.env`
is IP-whitelisted) and a different build, so it proves nothing about the test site. Unit
tests (`make test`) and type checks need no server and stay local.

## Smoke specs (`e2e/smoke/`)

| Spec | What it checks |
|---|---|
| `public-site.spec.mjs` | `/en`, `/es`, and both OSM map routes return 200 without error markers. |
| `public-api.spec.mjs` | Public reference endpoints (counts, categories, departments, regions, alleged perpetrators, OSM data) return their expected JSON shape. |
| `no-rails.spec.mjs` | The public data routes are served by Kysely (R-#65) and the HTML does not reference the Rails host. |
| `credentials.spec.mjs` | Credential health (200 or 503), breakdown, and leaderboard answer. |
| `credential-metadata.spec.mjs` | ERC-1155 metadata for the deployment's own chain (`celo` / `celoSepolia`), the composed badge PNG of every token in the breakdown, a wallet profile, and a regional on-chain balance. |
| `api-validation.spec.mjs` | Malformed requests get the documented 4xx codes (donations, pre-alerts buy/convert/queue/sync, verify, geocode, case detail, credential); the case editor routes (`/api/casos`, `/api/casos/[id]`, `/api/casos/catalogos`) require a SIWE session (`401`); pagination is clamped; a real case id returns its payload. |
| `pages-and-i18n.spec.mjs` | Stats, dashboard, documenter, propuestas, and wallet pages return 200 in EN/ES; unprefixed paths redirect through the locale proxy; unknown pages stay 404. |
| `pool-lifecycle.spec.mjs` | The analytics summary does not end the shared pg pool: after it runs, pre-alerts, counts, credentials, and regions still return 200 (regression for "Cannot use a pool after calling end on the pool"). |
| `session.spec.mjs` | The site session contract: `GET /api/session` is anonymous and `no-store`, `GET ?nonce=1` issues a fresh single-use nonce with the site domain and an allowed chain, `POST` answers `400 json_invalido` / `400 datos_invalidos` / `401 siwe_*` (never 500), `DELETE` clears the cookie, and buying without a session passes the requirement matrix (reaching `401 sin_firma`, or `404`, never a claim-based `403`). |
| `creditos-fondos-transparencia.spec.mjs` | Public tithe transparency (10/10 percentages, `limit` clamped to 500, cacheable, no `source_tx_hash`), regional payouts transparency and anonymization status, retired routes answer 404, operator-only diezmo/fund processors reject anonymous callers, victim accreditation validates wallet and requires documenter signature, credit GETs validate wallet without exposing personal data, structured/export require wallet and validate format before charging, and `/api/v1/cases` requires an API key and validates pagination. |

## Browser and signature specs (`e2e/specs/`)

| Spec | Needs | What it checks |
|---|---|---|
| `connect-wallet.spec.mjs` | Chrome + server | The **external EIP-6963** wallet (shared mock, real signer) is discovered and shown connected, with the injected address. |
| `alerts.spec.mjs` | Chrome + server | R-#22 P0 read-only surface: `/es/alerts` renders (empty state or list) and links to the map, a missing alert explains itself, `/es/documenter/alerts` and `/es/documenter` ask to connect a wallet and leak no alerts. |
| `in-app-wallet.spec.mjs` | Chrome + server | Creates the **in-app wallet** through `WalletDialog` (`setupInAppWallet`: password, phrase and 3-word quiz), ends on the new address; reloads (locks it) and unlocks (`unlockInAppWallet`). |
| `in-app-wallet-import.spec.mjs` | Chrome + server + `PRIVATE_KEY` | Imports the **known test wallet** (no new keys) and unlocks it after a reload; safe to run against production because it creates nothing and the SBT mint is skipped when the wallet already holds it. |
| `alerts-creditos.spec.mjs` (smoke) | server | R-#22: `/api/alerts` shape, review/publish/unpublish require the documenter signature (401), the credit ledger answers and the admin routes never open, and the case detail announces the quota (`X-Cuota-Restante`) or answers `402` when the anonymous daily quota is spent. |
| `public-pages.spec.mjs` | Chrome + server | Client pages hydrate against the live APIs: the OSM map renders its Leaflet container, initialises the public window, bubbles add up to the counts, and widening the range (with the filter-billing gate mocked so the shared quota is not spent) shows the access notice; EN/ES stats render, and the wallet profile leaves the loading state (with or without on-chain activity). |
| `signatures.spec.mjs` | server (+ `PREALERT_ID`, `DOCUMENTER_WALLETS` for the positive path) | `/api/pre-alerts/[id]/score` accepts a valid **EIP-191** signature (fails later on the score range, 400) and rejects a tampered one (401); the positive path records a score 0 (**rejected**). |
| `prealert-buy.spec.mjs` | server | `/api/pre-alerts/[id]/buy` rejects a missing `buyer_wallet` (400), a credit purchase without buyer signature (401 `sin_firma`) and an unknown pre-alert (404); with `PENDING_PREALERT_ID` the positive path signs `comprar:{id}:{sha256}:{ts}:{nonce}` and **charges credits** (`price_credits`, 402 when the balance is short) — `PURCHASE_TX_HASH` only serves the legacy USDT path. |
| `prealert-lifecycle.spec.mjs` | server (+ `DOCUMENTER_WALLETS`; `PENDING_PREALERT_ID` optional) | Asserts that a reservation **without buyer signature** is rejected (`401 sin_firma`) and, with the buyer-signed credit purchase, runs `reserved →` signed `/convert` (stays `reserved`, `requires_editor`) `→` `POST /api/casos` with a SIWE session (charges the conversion, creates the case, `converted`) `→ rejected` (score 0). |
| `prealert-purchase.spec.mjs` | server | Removed legacy USDT path: a signed buy carrying `tx_hash` must answer `410 legado_eliminado` (no on-chain transfer is sent). |
| `asistente.spec.mjs` | server + `DOCUMENTER_WALLETS` (the spec wallet must be listed) + the agent's local model | R-#20 through the signed proxy: unsigned health `401`; signed health; **own notes** → anonymized candidate (`201`) and `422 sin_consentimiento` without consent; XRLAT; **news URL** → ingestion (`202`/`200`, `Retry-After` polling) until `listo` with clean text; the local model extracts the case from the notes. `E2E_ASISTENTE_MODELO=0` skips the model; the ingestion is deleted at the end (the cached source stays). The URL is downloaded once and then reused from `source.raw_content`. |
| `prealert-take.spec.mjs` | server + `DOCUMENTER_WALLETS` (the spec wallet must be listed) | `POST /api/pre-alerts/[id]/take`: unsigned `401`, a non-documenter wallet `403 no_documenter`, the takeable listing `403` without the role, a too-recent `pending` `409 aun_en_mercado` (when one exists), the real take of a `pending` whose market period expired → `200 converted` with `origin=documenter` and `editor_url`, gone from the market and **not** in its own author's review queue; then creates the pre-case through `POST /api/casos` with a SIWE session → `201` and pre-alert `paid` (not published). **Consumes one pre-alert per run**: pick it with `TAKEABLE_PREALERT_ID`. |
| `propuestas.spec.mjs` | server + the agent and its local model | Citizen proposal: unsigned `401`, another wallet's signature `401`, URL and notes together `400`, short notes `422`, **notes** and **news URL** → `201 draft` (50 credits charged for the AI analysis, 0 credits for the author to acquire their draft within 24 h, 10 to convert, no USDT payment), the drafts appear in the wallet's list and **not** in the public market. **Consumes two drafts per run** (5 per wallet/day); `PROPUESTA_URL` changes the test URL. |
| `session-ui.spec.mjs` | Chrome + server (in-app wallet) | Site session from the UI: connecting the in-app wallet starts the session automatically with one SIWE signature (no separate button), `sivel3_sesion` is HttpOnly, a **reload + unlock** keeps the session without signing again, and disconnecting the wallet closes the session and clears the cookie. If the server lacks `SIVEL3_SESSION_SECRET` it reports the `503` instead of failing. |
| `operator-funnel.spec.mjs` | Chrome + server + `PRIVATE_KEY` whose wallet is listed in `OPERATOR_WALLETS` | R-#91: without a session the operator APIs reject and the menu is hidden; with the operator SIWE session the header shows the operator menu, it opens `/[locale]/operador/prealertas`, the funnel matches `GET /api/pre-alerts/funnel`, and `GET /api/notifications` answers the operator (rejects `x-credits-secret`). |
| `operator-administracion.spec.mjs` | Chrome + server + `PRIVATE_KEY` whose wallet is listed in `OPERATOR_WALLETS` | R-#91: the operator menu lists funnel and administrative operations; `/[locale]/operador/administracion` loads the five forms and grants credits, queries/assigns/revokes professional tier, queries accreditation/anonymization, validates missing inputs without mutating data, and reads citizen notes with the operator session (no `x-credits-secret` required). |
| `mobile-fixes.spec.mjs` | Chrome mobile + server + in-app wallet (`apps/.env` `PRIVATE_KEY`) | On a mobile viewport, tapping a case marker opens the detail modal and it stays open; reloading locks the in-app wallet, and unlocking restores the site session without another `POST /api/session`. |
| `dashboard-convert.spec.mjs` | Chrome + server + reserved pre-alert owned by the `apps/.env` wallet (`CONVERT_PREALERT_ID`) | From `/[locale]/dashboard`, a `reserved` pre-alert exposes a direct convert button (no map link); clicking it requests `/api/pre-alerts/convert` (`requires_editor`, still `reserved`), opens `/casos/nuevo?prealerta=<id>`, saves the case through the editor (`POST /api/casos` 201) and returns to the dashboard with the pre-alert `converted`, the notes kept and the convert button gone. The reserved fixture is local/test data. |
| `map-cases-prealerts.spec.mjs` | Chrome mobile + server + in-app wallet (`apps/.env` `PRIVATE_KEY`, verified) | Mobile map regressions: case clusters appear, PreAlertas layer appears, returning to Casos restores the case clusters; the pre-alert card sits above the Casos/PreAlertas menu; with session, a case detail shows victim names and acts of violence; the purchase guard passes claims for a verified wallet (non-mutating `401 sin_firma`). `MAP_BUY_ON_OPEN=1` also buys the opened pending pre-alert from the UI (consumes 50 credits). |
| `citizen-journey.spec.mjs` | Chrome + server + in-app wallet (`apps/.env` `PRIVATE_KEY`, verified, ≥70 credits) | Full browser journey with one site session: connect in-app wallet, open the PreAlertas map layer, buy a pending pre-alert, request the conversion with notes from the same card (opens the case editor with the notes prefilled), save the case from the editor (`POST /api/casos`), and verify after each operation that the wallet stays connected and the session remains active with no new `POST /api/session`. Consumes one pending pre-alert and 70 credits. |
| `mobile-biometric.spec.mjs` | Chrome mobile + CDP WebAuthn virtual authenticator with PRF + in-app wallet (`apps/.env` `PRIVATE_KEY`) | Emulates a phone with a platform authenticator (`hasPrf: true`, user verified): imports the wallet, enables fingerprint unlock from the locked dialog, checks the WebAuthn prompt count (exactly 1 `create` + 1 `get` when enabling; no extra prompt on client-side navigation), reloads (wallet locks), unlocks with one simulated fingerprint and reuses the session cookie without a new `POST /api/session`. |

The wallet specs run on `/en`: the connect button lives in the shared Header, which
is the same on every route. The OSM map route (`/en/cases/osmmap`,
`/es/cases/osmmap`) is covered by the HTTP smoke layer (`public-site.spec.mjs`); the
map page itself now renders in the browser too (the counts widget no longer
white-screens when `/api/cases/counts` fails).

The in-app form is driven by `@pasosdejesus/m/e2e`'s `setupInAppWallet`/
`unlockInAppWallet` (testids of `WalletDialog`). Since `m@0.41.0` (REQ/75 of `m`)
sivel3 has no wallet dialog of its own: `ConnectWalletButton` only injects the
connection state and the language into the engine's `WalletConnect`, so
`helpers/wallet-ui.mjs` just opens the wallet (`connect-wallet` or `connected-wallet`)
and picks the in-app path; the dialog testids (`wallet-*`) are driven by the shared
driver. `wallet-styling.spec.mjs` asserts the dialog is `position: fixed`, centered,
themed with the site's primary and that Tailwind scanned the package.
**Cuota de detalle (R-#22 P1):** `GET /api/cases/:id` da 3/día por IP al anónimo; con
sesión de billetera cada detalle cobra 10 créditos (sin vistas gratuitas; exenta la víctima
acreditada del caso). El runner de humo comparte la IP del equipo, así que
`api-validation.spec.mjs` acepta `402` para el detalle anónimo y comprueba
`X-Cuota-Restante` cuando hay `200`.

Optional positive paths are gated by env (below) and otherwise print `[SKIP]`.

## Running against a local server

```sh
cd apps/web
make dev                                   # http://localhost:4000
SITE_URL=http://localhost:4000 make test-smoke
SITE_URL=http://localhost:4000 make test-e2e
```

`SITE_URL` is honoured by `@pasosdejesus/m`'s `initTestEnv` (P2, `m@0.23.0`), so
the specs navigate to the HTTP local server — no per-spec patching.

The documenter specs (`asistente`, `prealert-take`) sign with the wallet that the
server lists in `DOCUMENTER_WALLETS`; on a machine without `apps/.env` pass it
explicitly (keep the key outside the repo, chmod 600):

```sh
SITE_URL=https://sivel.xyz:9001 TEST_PRIVATE_KEY="$(cat ~/.config/sivel3-e2e/documenter.key)" \
  bin/m test:e2e asistente
```


### Warmup (cold compile)

`next dev` compiles each route on demand, so the first request can outlast the
smoke timeout (measured 2026-11-21: `public-site` failed `GET /en` with
`The operation was aborted due to timeout` and passed on the immediate retry).
`bin/m test:e2e:warmup` reads the route list from `e2e/warmup-paths.json` (the
pages and the GET endpoints the specs touch). `make warmup` targets the test site
and `make warmup-local` runs it sequentially against `localhost:4000`, because
this 1-CPU VM cannot compile routes in parallel. A production build needs no
warmup. The bare `warmup` command was renamed in `@pasosdejesus/m` 0.40.0 (no
alias): the target name stays `make warmup`, the binary call changes.

### Waiting for a deploy

`make wait-site` runs `bin/m test:e2e:wait` against the test site: it polls
`/en` until it answers 200. `make wait-deploy` adds `--expect-build-change`, so
it only returns once a new build is visible; a deploy that only adds files under
`public/` does not move the build marker, and that case is checked with an
asset:

```sh
EXPECT_ASSET=/img/credential/1.png make wait-deploy
SITE_URL=https://sivel.xyz:9001 WAIT_PATH=/es make wait-site
```

`--insecure` is passed by the target only when the URL ends in `:9001` (the dev
site's self-signed certificate); production keeps TLS verification.

### Production: read-only smokes

`make test-smoke-prod` runs an **explicit list** (`PROD_READONLY_SMOKES` in the
Makefile) of smokes that only read: public GETs, no session, no wallet, no funds,
no malformed requests. It defaults to `https://sivel.xyz` (`SITE_URL` overrides).
The list is explicit on purpose: a smoke that starts writing must not leak into a
production run by joining `--smoke`.

### Failure diagnostics

`e2e/helpers/diag.mjs` (`captureDiagnostics`) records `pageerror` and console
errors and, on a thrown failure, prints the visible `data-testid`s and the tail
of the page text. The two in-app wallet specs use it: the usual failure is a
timeout, and by then the wallet has already painted the reason.

## Fixtures (positive paths)

The optional positive paths **consume** a row (`pending → reserved`, `converted →
rejected`). Against a **local** DB you can (re)create the two fixtures with a stable
id:

```sh
cd apps/web && node scripts/e2e/seed-pre-alerts.mjs
# → PENDING_PREALERT_ID=<id>  DRAFT_PREALERT_ID=<id>  PREALERT_ID=<id>
```

It upserts two `pre_alert` rows (keyed by a fixed `event_hash`) and resets
status/buyer/scores, so a run is repeatable. It writes to `PGDATABASE` from
`apps/.env`: **never** run it against production. On a remote site the rows must
already exist there (the agent's pre-alerts); `prealert-lifecycle` picks a pending
one by itself, and `signatures`/`prealert-buy` take the id via env.

## Environment variables

| Variable | Default | Notes |
|---|---|---|
| `SITE_URL` | (unset) | explicit base (http or https); wins over IPDES/PUERTOPRU |
| `IPDES` | `learn.tg` | deployment host |
| `PUERTOPRU` | `443` | port |
| `CHAIN_ID` | `42220` | Celo chain (`11142220` = celoSepolia) |
| `CHROME_PATH` | auto-detect | Chrome/Chromium binary |
| `WALLET_INDEX` | `0` | wallet rotation across specs |
| `PREALERT_ID` | (unset) | a **converted** pre-alert → runs `signatures`' positive path |
| `PENDING_PREALERT_ID` | (unset) | a **pending** pre-alert → runs `prealert-buy`' positive path (and pins `prealert-lifecycle`) |
| `DRAFT_PREALERT_ID` | (unset) | a private **draft** owned by the test wallet → `prealert-purchase` exercises the citizen path (pay before publishing) |
| `PURCHASE_TX_HASH` | (unset) | legacy 1 USDT payment hash for manual reuse of the legacy buy path (not used by the credit specs) |
| `DOCUMENTER_WALLETS` | (server) | must list the test wallet for the `signatures`/`prealert-lifecycle` score step |
| `TEST_BUY_CREDITS` | (server) | hidden credit-purchase whitelist (`POST /api/credits/purchase`); without it the purchase answers `404 compra_no_disponible` |
| `SIVEL3_PURCHASE_WALLETS` | (server) | optional temporary whitelist for buying credits (`POST /api/credits/purchase`); spending free/earned credits does not need it |
| `E2E_RPC_URL` | `NEXT_PUBLIC_RPC_URL` | RPC for the client-side on-chain steps (`prealert-purchase`); set it when the app's RPC is IP-whitelisted (e.g. `https://forno.celo-sepolia.celo-testnet.org`) |
| `E2E_MARKET_ADDRESS` / `E2E_USDT_ADDRESS` | app env | override the PreAlertMarket / USDT address used by `prealert-purchase` (the runner reloads `apps/.env`, so a plain command-line var is not enough for a different site) |
| `PREALERT_PAY` | (unset) | `1` → `prealert-purchase` also runs the payout (score 2) |
| `TAKEABLE_PREALERT_ID` | first takeable | pre-alert the `prealert-take` spec claims (it consumes one per run; the spec picks the oldest eligible if unset) |
| `MAP_BUY_ON_OPEN` | (unset) | `1` → `map-cases-prealerts` also clicks the buy button of an opened pending pre-alert (consumes 50 credits) |
| `PREALERT_TAKE_AFTER_DAYS` | `30` | market period after which a documenter may take a `pending` pre-alert; the spec reads it to find a too-recent one |
| `E2E_ASISTENTE_URL` | Wikipedia (armed conflict) | public article ingested by `asistente`; downloaded once and then reused from `source.raw_content` |
| `E2E_ASISTENTE_MODELO` | `1` | `0` skips the model extraction in `asistente` |
| `TEST_PRIVATE_KEY` | `apps/.env` / Hardhat key | wallet the specs sign with; for the documenter specs it must be the wallet listed in the server's `DOCUMENTER_WALLETS` |

The remote test site has its own environment, so its contracts may not match this
checkout's `apps/.env`. If `prealert-purchase` reports `On-chain verification
failed`, send the USDT to the address the **server** expects with
`E2E_MARKET_ADDRESS` (measured 2026-10-18: the site verified against the
`celoSepolia` default `0x9024…`, while `apps/.env` pointed at `0x8923…`).

## Mobile and simulated biometrics

Mobile specs use `page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })`
(and touch/DOM clicks where needed). A mobile viewport alone does not emulate WebAuthn:
for the in-app biometric unlock (passkey + PRF), enable Chrome's virtual authenticator
through CDP **before** navigating:

```js
const client = await page.createCDPSession()
await client.send('WebAuthn.enable')
await client.send('WebAuthn.addVirtualAuthenticator', {
  options: {
    protocol: 'ctap2',
    transport: 'internal',
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
    automaticPresenceSimulation: true,
    hasPrf: true, // without it prf.enabled is false in the virtual authenticator
  },
})
```

Count the "fingerprint gestures" by wrapping `CredentialsContainer.prototype.create/get`
with `page.evaluateOnNewDocument`; `e2e/specs/mobile-biometric.spec.mjs` does this.
Enabling the gesture from the locked dialog asks exactly 2 prompts (one passkey `create` and
one PRF `get`; `@pasosdejesus/m` 0.50.2 removed an extra auto-unlock `get`).
Remember that the in-app key lives in module memory: a reload locks it (one gesture to
unlock, session cookie reused), while `personal_sign` operations (SIWE, buying and
converting pre-alerts) do not ask for the biometric gesture once unlocked. Funds
transactions (`eth_sendTransaction`) do ask for a fresh assertion (L1), except within the
known-destination grace window.

## OpenBSD / adJ notes

- Chrome is searched in `CHROME_PATH`, `/usr/local/bin/chrome`,
  `/usr/local/bin/chromium`, `/usr/local/bin/chromium-browser`.
- Launch headless (legacy mode); after several launches clean `/tmp/puppeteer*`.
- A spec counts as green **only by exit code**: end each spec with
  `const failures = summary(t0); process.exit(failures > 0 ? 1 : 0)`.

## References

- `@pasosdejesus/m`: `doc/e2e.md`, `packages/m/src/e2e/README.md`,
  `packages/m/src/tasks/e2e.ts`.
- sivel3 https://gitlab.com/pasosdeJesus/sivel3/-/issues/66 (this suite),
  https://gitlab.com/pasosdeJesus/sivel3/-/issues/65 (no-Rails guard),
  https://gitlab.com/pasosdeJesus/sivel3/-/issues/67 (wallet rework — Block B
  tests against in-app + EIP-6963, not RainbowKit).
- sivel3 [environments.md](../../../doc/environments.md): environments, chains, wallets, and
  the deploy constraint (a fix in the tree is not visible on `:9001` until the
  operator deploys).
- learn.tg `doc/e2e-testing.md` (the reference implementation).

> **Coordinate before running E2E.** The agent's changes reach `https://sivel.xyz:9001`
> only when the operator deploys them (`make prod` on the test site). Agree on the deploy
> first, then `make wait-deploy` (a new build hash) and only then run the specs: a red spec
> against the previous build measures the old code, not the change.
