# Environments and Wallets

> "Whatever you do, work at it with all your heart, as working for the Lord,
> not for human masters." (Colossians 3:23)

Operational map of the sivel.xyz environments, chains, wallets, local run
modes, and deployment constraints. Read this before editing `apps/.env`,
running E2E, or assuming that a code change is visible on the test site.

## Naming

| Name                | URL                     | What it is                                                                                    |
| ------------------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| **Production site** | `https://sivel.xyz`     | The live platform: real cases, `celo` mainnet.                                                |
| **Test site**       | `https://sivel.xyz:9001` | The site under test, on **another physical server**: `celoSepolia`, test data, E2E and manual checks. |
| **Local sandbox**   | `http://localhost:4000` | This VM only: unit checks and local debugging. Never a substitute for the test site.          |

"Production" and "test" name the **site**; the chain each one uses is a
separate axis (see §2). Nothing in this repository deploys either of them:
both run on machines this VM has no shell on.

**SIWE domain.** The site session signs an EIP-4361 message whose `domain` must be the
site's own. Set `SESSION_DOMAINS` in each server's `apps/.env` to its public name
(`sivel.xyz` for production, `sivel.xyz:9001` for the test site): the first entry is
the name handed to the wallet, and the rest are extra accepted aliases. Without it the
server falls back to `x-forwarded-host`/`Host`; if the proxy rewrites those, the
domain is the internal `localhost:PORT`. The login still verifies in that case (the
browser signs the domain the endpoint returns), but the wallet prompt shows the
internal name. Found by the test site E2E on 2026-12-13.

> **Rails is not needed at runtime.** The public site and its APIs are Next.js
> plus PostgreSQL (Kysely). `sivel2/` is an optional backoffice and owns the
> Rails-side migrations, but neither the test site nor the tests run it.

## 1. Environments

|              | Production site      | Test site                      | Local sandbox                          |
| ------------ | -------------------- | ------------------------------ | -------------------------------------- |
| URL          | `https://sivel.xyz`  | `https://sivel.xyz:9001`       | `http://localhost:4000`                |
| Celo network | `celo` (chain 42220) | `celoSepolia` (chain 11142220) | `celoSepolia`                          |
| Next.js API  | same host            | same host (`:9001`)            | same host (`:4000`)                    |
| Data         | real cases           | test data (development data)   | the shared PostgreSQL from `apps/.env` |
| Runs on      | operator's machine   | another physical server        | this VM                                |
| Purpose      | live platform        | E2E and manual checks          | unit checks and local debugging        |

The production site and the test site run on **other machines**. This VM cannot
deploy to either of them (there is no shell there). A change reaches the test
site **only when the operator deploys the branch**; until then the test site
keeps serving the previous build. A fix can be in the tree and still not be
visible in a manual test against `:9001`.

`localhost:4000` is the agent's sandbox for checking code. It is **not** the
test site and is not a substitute for E2E against `:9001`.

## 2. Chains and contracts

The network is fixed by `NEXT_PUBLIC_NETWORK` (`celo` or `celoSepolia`). Both
the app and the contracts resolve addresses per network.

| Contract                   | Celo mainnet                                 | Celo Sepolia (canonical test default)        |
| -------------------------- | -------------------------------------------- | -------------------------------------------- |
| `SIVeL3RegionalDonationV2` | `0x563AbB7492bb496B9DD74d54D6daDd41374924E5` | `0xc50123fb87e4167fe9275cab90ae35551fe1248e` |
| `SIVeL3PreAlertMarket`     | `0x9aefBD59455efE0F7732638eF791f35F110ddB0c` | `0x902413432aD345bab37093404849C09193AB9A23` |
| `SIVeL3RewardEscrow`       | `0xBFD94B391882612425455305dc0c9b1eC41E155A` | `0x53aD49cBF4001aD0c8fe588dA330ED277bBD45f9` |
| `USDT` / `SLEARN`          | `NEXT_PUBLIC_USDT_TESTNET` / `NEXT_PUBLIC_SLEARN_TESTNET` in `apps/.env` | `@pasosdejesus/mpdj` ecosystem defaults |
| `PasosDeJesusCredentials`  | from Hardhat deployments                     | from Hardhat deployments                     |

Resolution order for the sivel3-specific contracts (`lib/contractAddresses.ts`):

1. `apps/contracts/deployments/<Contract>/V1/<network>.json`, written by the deploy
   scripts and read by `next.config.ts` at build time (a deployment file wins over
   any env var). The directory is gitignored.
2. The canonical Celo Sepolia default above.

`NEXT_PUBLIC_<CONTRACT>_ADDRESS` is only a last-resort override (unit tests and
per-VM experiments). On a fresh checkout without `deployments/` the canonical
default applies, so the app never depends on a missing file at build time.

The shared tokens (USDT, SLEARN) resolve in `@pasosdejesus/mpdj` from
`NEXT_PUBLIC_USDT_TESTNET` / `NEXT_PUBLIC_SLEARN_TESTNET`; the legacy
`..._ADDRESS` names are **ignored** since `mpdj@0.3.0`. `bin/m env:check`
(first step of `make all`) reports any leftover old name and exits 0.

The **remote test and production servers have their own `deployments/` and
`apps/.env`**; do not assume they share this checkout's addresses. To compare,
look at the deployment JSON of the server's network.

`credential_metadata.chain_id` is stored as `celo` or `celoSepolia`, never as
the numeric chain id. Routes that read credentials must resolve it with
`getChainId()` (`lib/credentials.ts`), not hardcode `'celo'`; the latter breaks
ERC-1155 metadata on the test site (fixed 2026-10-18).

## 3. Wallets

### The test wallet (this checkout)

`apps/.env` defines the wallet used by the E2E suite and by backend signing:

| Variable              | Value in this checkout                       |
| --------------------- | -------------------------------------------- |
| `NEXT_PUBLIC_ADDRESS` | `0x84272a6dd0D5fE9ea2Ab28Cf96e72f4F7da00C5C` |
| `PRIVATE_KEY`         | the shared Hardhat test key (E2E signer; fallback treasury key for the tithe) |
| `LEARNTG_ADDRESS`     | same address |
| `LEARNTG_CHURCH_FUND_ADDRESS` | destination wallet of learn.tg's church fund (managed by learn.tg; 10% of credit income; address only) |
| `RESTORATION_FUND_PRIVATE_KEY` | private key of the Restoration Fund wallet (receives 10% and signs victim payouts; server-only) |
| `CREDITS_TREASURY_PRIVATE_KEY` | optional treasury key for the tithe/regional-share transfers; fallback `PRIVATE_KEY`; must match `CREDITS_TREASURY_ADDRESS` |
| `VICTIM_FUND_PAYOUT_USDT` | `5` by default; welcome payout to each accredited victim (capped at 5 USDT) |
| `REGIONAL_FUND_PRIVATE_KEY` | owner key of `SIVeL3RegionalDonationV2` used by `withdraw()` for citizen rewards and documenter compensation (R-#78); without it payouts fall back to credits |
| `DOCUMENTER_STIPEND_USDT` | monthly cap of documenter compensation in USDT (default `300`, R-#78) |
| `INCOME_CAP_USD` | monthly cap of Pasos de Jesús's 30% share of credit income (default `1500`, R-#75) |
| `OPERATOR_WALLETS` | comma-separated operator/admin wallet addresses; with their site session (`sivel3_sesion`, SIWE) they can read `recipient='operator'` notifications and use the operator menu: pre-alert funnel at `/[locale]/operador/prealertas` and administrative operations (credits grant, professional tier, victim accreditation/anonymization, citizen notes) at `/[locale]/operador/administracion`; those endpoints do not accept `x-credits-secret` (R-#40/R-#52 temporary) |

It is registered on both the test site and the production site. On the test
site it has activity (SBTs, donations, wallet profile) and is used for on-chain
specs. Treat it as a **test** key: it only holds testnet funds.

### Wallet conventions

- **Addresses are lowercase at the API boundary.** Never store or compare
  EIP-55 mixed-case addresses.
- **TokenIds are resolved from `credential_metadata`** by `(name, chainId)`,
  never hardcoded.
- **Minting** goes through `mintSBT()` in `lib/credentials.ts` so the off-chain
  cache, the on-chain check, and the Celo L2 retry stay in sync.
- **RPC**: pass `NEXT_PUBLIC_RPC_URL` explicitly to `http()`. The default Forno
  endpoint rejects writes, and the Alchemy endpoint used in `apps/.env` is
  IP-whitelisted.
- **Purchase whitelist**: buying credits (`POST /api/credits/purchase`) is hidden
  by default; it is enabled only for `TEST_BUY_CREDITS` (comma-separated
  wallets, `*` in a sandbox; otherwise `404 compra_no_disponible`). The optional
  `SIVEL3_PURCHASE_WALLETS` temporary test list is also honored when defined
  (`403 compras_no_habilitadas` outside it). Only wallets verified in learn.tg with
  a valid income band can buy: unverified wallets answer `403
  missing_claim:passport_consistent` and missing/outdated bands `503
  banda_no_disponible`, both before the on-chain transfer is checked. Free, earned
  or granted credits can be spent normally without being in the list.
- **Unified tithe (10% churches + 10% Restoration Fund)**: when a credit purchase is
  verified, `POST /api/credits/purchase` transfers 10% of the USDT paid to the
  learn.tg church fund address (`LEARNTG_CHURCH_FUND_ADDRESS`) and 10% to the
  Restoration Fund wallet derived from `RESTORATION_FUND_PRIVATE_KEY`. The
  transfers are signed by the treasury key (`CREDITS_TREASURY_PRIVATE_KEY` or
  `PRIVATE_KEY`, whose address must match `CREDITS_TREASURY_ADDRESS`). If a key
  or address is missing or the transfer fails, the obligation remains `pendiente`
  in `tithe_transfer` (idempotent per source transaction) and the purchase still
  succeeds. The Restoration Fund key also signs welcome payouts to accredited
  victims (`VICTIM_FUND_PAYOUT_USDT`, default 5): if the balance is short the
  payout stays in the `victim_fund_payout` queue and is retried on new credit
  income, on the next accreditation, or by the operator via
  `POST /api/victims/fund/process` (`x-credits-secret`). Pending tithe obligations
  are retried on the next credit purchase and via `POST /api/credits/tithe/process`
  (`x-credits-secret`); stale claims are recovered by verifying the transaction hash.
- **Regional share, rewards and cap (R-#75/R-#78):** each verified credit purchase
  also records the 30% regional share in `regional_share_transfer` (transferred to
  `SIVeL3RegionalDonationV2` and assigned to each active region) and the regional
  fund pays citizen rewards (2–5 USDT) and documenter compensation (7 − score or 6
  USDT, capped at `DOCUMENTER_STIPEND_USDT`) with credits fallback when the fund
  lacks balance/key or the wallet is not verified in learn.tg. Pending rows are
  retried by `POST /api/regions/payouts/process` (`x-credits-secret`). The monthly
  income cap is calculated by `POST /api/credits/cap/process` and exposed by
  `GET /api/transparency/income-cap`.
  Keep
  `RESTORATION_FUND_PRIVATE_KEY` and `CREDITS_TREASURY_PRIVATE_KEY` only in the
  server `.env`, never in `NEXT_PUBLIC_*` or the repository. The church fund address
  is also server-side (`LEARNTG_CHURCH_FUND_ADDRESS`): it is a wallet managed by
  learn.tg, not a contract deployed by this repository.

## 4. Local run modes

| Mode                    | Command                            | Needs                          | Use it for                        |
| ----------------------- | ---------------------------------- | ------------------------------ | --------------------------------- |
| Full Next.js (no Rails) | `make dev` / `bin/dev`             | Node, PostgreSQL, `apps/.env`  | API routes, DB queries, wallet UI |
| Production build        | `make prod` (verified: `prod-check` + `bin/prod-restart`; `make prod-stop`) | Node, PostgreSQL | Reproducing a build-only failure or serving the deploy |
| E2E only                | `make test-smoke`, `make test-e2e` | Node, Chrome for browser specs | Checking the deployed test site   |

`bin/dev` removes `.next`, installs dependencies, builds the vendored engines
(`make eng-build`), and starts `next dev` on `PORT` (4000 in `apps/.env`). It
aborts if the engines fail, because a stale `dist/` would serve old engine code
with the new app. Do not start a local server to test the test site;
the E2E targets talk to `:9001` directly.

### `make prod` on this VM

`make prod` is safe to try here: it builds and serves **this checkout** on
`http://localhost:4000` (`PORT` in `apps/.env`) and touches nothing on the
production site (`https://sivel.xyz`) or the test site (`https://sivel.xyz:9001`);
those run on other machines. It is the way to reproduce a build-only failure.

Measured on this VM (2026-12-12, one CPU): the Next 16 build with the WASM SWC
fallback plus `tsc -b` for the two vendored engines **does finish** (~5–6 minutes,
several GB of RAM during the build) and the server answers on port 4000. It is at
the edge of the box, so:

- do not run it while another heavy job (a full `make test`, an engine rebuild)
  is running: that is when it dies with `ENOMEM`/`Killed`/`SIGSEGV`;
- read `prod.log` if it fails; a failed build exits non-zero and leaves no server
  pretending to serve;
- to validate a change without a full production build, prefer the gates
  (`make type`, `make type-check-tests`, `make test`) and the E2E against the
  deployed test site once the operator deploys.

Details of the verified deploy (`bin/prod-restart`, adopted from `m`'s template):

- `make prod-check` reports who holds `PORT` and touches nothing;
- `make prod` aborts **before** the build if the port is taken by something that
  is not this site's server, so a stray process cannot leave the site serving the
  old build;
- after the build it stops the previous server **of that port only**, starts the
  new one detached (`prod.log`, `tmp/prod.pid`) and waits until it answers;
- `next start` runs the server as a **child** of `bin/start`, so the launcher
  accepts as its own any listener that is the spawned pid or a descendant of it
  (otherwise it took the child for a foreign process and failed after a good
  build, as happened here the first time);
- `make prod-stop` stops only this site's server; `PROD_FOLLOW=1 make prod` ends
  following `prod.log`.

### Next 16 on OpenBSD/adJ (R-#71)

Next publishes no native `openbsd/x64` binding, so the app runs with `--webpack` and
the WASM SWC fallback. That binding rejects the code-frame options Next itself
passes ([vercel/next.js#99348](https://github.com/vercel/next.js/issues/99348)), so
the workspace patches `next`
(`patches/next@<ver>-pr100607.patch`, equivalent to PR #100607; today
`next@16.5.1`) and pins `@next/swc-wasm-nodejs` at the same version as `next`.

- `make swc-wasm` copies the pinned binding into `node_modules/next/wasm` (where
  Next looks for it); `pnpm install` wipes that directory, so `bin/dev`,
  `make all` and `make prod` call it after installing.
- `make next-patch-check` fails if the patch is not applied.
- `./bin/m next:check-codeframe-99348` must print **8/8** (it renders the real
  shapes with the installed binding).
- After upgrading Next: `./bin/m next:fix-codeframe-99348 && make swc-wasm &&
  ./bin/m next:check-codeframe-99348`, and bump the pinned binding to the same
  version (a mixed pair tests a binding Next never loads).

### Updating `@pasosdejesus/m`

`apps/web/package.json` pins the version twice: the direct dependency and the
`pnpm.overrides` entry. The vendored `generated-wallet` declares `"*"`, so the
override is what guarantees a single copy. Without it the lockfile can keep an
older `m` for the engine, and the in-app wallet setup and `WalletContext` end up
using different stores: the wallet is created and the recovery phrase is shown,
but the header never reaches "Connected".

When updating `m`, change both the dependency and the override, then:

```sh
cd apps/web
pnpm install
pnpm why @pasosdejesus/m   # must report one version
make eng-build             # or make all / make prod
```

## 5. E2E targets

> Antes de correr E2E hay que **acordar el despliegue con el operador**: los cambios llegan
> al sitio de pruebas cuando el operador despliega (`make prod` allí). Después,
> `make wait-deploy` (hash de build nuevo) y sólo entonces las pruebas; un spec en rojo
> contra el build anterior mide el código viejo.

Use the Makefile targets. A bare `bin/m test:e2e` falls back to the runner
defaults (`learn.tg:443`, chain `42220`, production).

| Command                          | Target                   | Chrome |
| -------------------------------- | ------------------------ | ------ |
| `make test-smoke`                | `https://sivel.xyz:9001` | no     |
| `make test-e2e`                  | `https://sivel.xyz:9001` | yes    |
| `make test-e2e-spec SPEC=<name>` | `https://sivel.xyz:9001` | yes    |
| `make test-e2e-retry`            | `https://sivel.xyz:9001` | yes    |
| `make wait-site`                 | `https://sivel.xyz:9001` | no     |
| `make wait-deploy`               | `https://sivel.xyz:9001` | no     |
| `make warmup`                    | `https://sivel.xyz:9001` | no     |

The targets export `IPDES=sivel.xyz PUERTOPRU=9001 CHAIN_ID=11142220`. Override
the site with `SITE_URL`. For client-side on-chain steps whose RPC is
IP-whitelisted, pass `E2E_RPC_URL=https://forno.celo-sepolia.celo-testnet.org`.
For contract addresses that differ from this checkout's `apps/.env`, pass
`E2E_MARKET_ADDRESS` / `E2E_USDT_ADDRESS`.

See [apps/web/doc/e2e-testing.md](../apps/web/doc/e2e-testing.md) for the spec catalog, fixtures, and the
positive-path environment variables.

## 6. Health checks and troubleshooting

| Symptom                                                    | Likely cause                                                                            | What to check                                                                                                                      |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Pages return 200 but every DB-backed API returns 500       | The test site's PostgreSQL is down or restarting                                         | `GET /api/cases/counts`; if it is 500, the specs cannot be trusted until the site recovers                                         |
| `GET /api/health/credentials` returns 503                  | The endpoint is reachable but one or both chains are not configured or unreachable      | Expected on the test site without credentials addresses                                                                            |
| `prealert-purchase` says "On-chain verification failed"    | The server verifies a different `PreAlertMarket` than the one `apps/.env` sent funds to | Set `E2E_MARKET_ADDRESS` to the server's market (measured 2026-10-18: site used the `0x9024…` default, `apps/.env` used `0x8923…`) |
| `GET /api/credential/<id>` returns 404                     | The metadata route filtered `chain_id = 'celo'` on a `celoSepolia` deployment           | Use `getChainId()`; redeploy the fix                                                                                               |
| SBT badges broken on `/stats`, wallet profiles and ERC-1155 metadata, while names and counts render | `public/img/credential/<tokenId>.png` is a derived artifact that was never committed, so the deploy has no image | `curl -o /dev/null -w '%{http_code}\n' https://<site>/img/credential/1.png`; compose with `bin/m eng:credentials:recompose-image` and commit the PNGs (`make test-smoke` now fails on a missing badge) |
| Every DB API returns 500 after the stats page loads        | A route called `db.destroy()` on the shared Kysely pool                                 | Never destroy clients from `newKyselyPostgresql()`; restart the server after removing the call                                     |
| In-app wallet shows the recovery phrase but never connects | `generated-wallet` resolves an older `@pasosdejesus/m` than the app (two wallet stores) | `pnpm why @pasosdejesus/m`; pin the version in `pnpm.overrides`; `pnpm install`; `make eng-build`; redeploy                        |
| A spec fails on a slow remote site                         | Timing, RPC latency, on-demand compilation                                              | Rerun the spec alone; use `make test-e2e-retry` for the full suite                                                                 |

The transfer in `prealert-purchase` is a real on-chain transaction and cannot
be undone. Run it only against testnet with test funds.

## 7. Deployment checklist

The deploy must rebuild the engines and the app. `make all` runs the four
steps below (the first one is the informative `env:check`); `make prod` builds
and starts the production server.

```sh
cd apps/web
./bin/m env:check
pnpm install
make eng-build
pnpm build
```

After the operator deploys:

```sh
cd apps/web
make wait-deploy     # a new build is visible (EXPECT_ASSET=… for static-only deploys)
make test-smoke
make test-e2e
```

A change is not "on the test site" until those commands can see it. If a new
spec asserts behavior introduced by an undeployed fix, the spec stays red on
`:9001` until the deploy lands. That is the expected workflow, not a spec bug.

## 8. References

- [apps/web/doc/e2e-testing.md](../apps/web/doc/e2e-testing.md) - spec catalog, fixtures, test environment.
- [apps/web/doc/deployment-credentials.md](../apps/web/doc/deployment-credentials.md) - credentials contract.
- [apps/web/doc/donation-flow.md](../apps/web/doc/donation-flow.md) - donation and SLEARN flow.
- [ARCHITECTURE.md](../ARCHITECTURE.md) - system architecture and contract overview.
- [apps/web/ARCHITECTURE.md](../apps/web/ARCHITECTURE.md) - Next.js data flow.
- learn.tg `doc/environments.md` - the reference implementation of this guide.
