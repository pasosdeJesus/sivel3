
# ── Next 16 on OpenBSD: WASM SWC binding (R-#71) ──────────────────────
# Next ships no native openbsd/x64 binding and its WASM fallback rejects the
# code-frame options Next itself passes (vercel/next.js#99348);
# `patches/next@<ver>-pr100607.patch` normalizes the wrapper (`m` regenerates it
# after a Next bump). `pnpm install`
# wipes `node_modules/next/wasm/@next/swc-wasm-nodejs`, so `swc-wasm` copies the
# pinned binding back (a no-op where native bindings exist) and
# `next-patch-check` fails loudly if the patch came off (after a Next bump, run
# `./bin/m next:fix-codeframe-99348`).
swc-wasm:
	@if [ "$$(uname -s)" != OpenBSD ]; then \
	  echo "swc-wasm: native bindings on $$(uname -s); nothing to do"; \
	elif [ -d node_modules/@next/swc-wasm-nodejs ]; then \
	  rm -rf node_modules/next/wasm/@next/swc-wasm-nodejs; \
	  mkdir -p node_modules/next/wasm/@next/swc-wasm-nodejs; \
	  cp -R node_modules/@next/swc-wasm-nodejs/. node_modules/next/wasm/@next/swc-wasm-nodejs/; \
	  echo "swc-wasm: binding copied into next/wasm/@next/"; \
	else \
	  echo "swc-wasm: @next/swc-wasm-nodejs is not installed; pin it in package.json"; \
	  exit 1; \
	fi

next-patch-check:
	@grep -q getCodeFrameOptions node_modules/next/dist/build/swc/index.js || { \
	  echo "next-patch-check: the code-frame patch is NOT applied"; \
	  echo "  run: ./bin/m next:fix-codeframe-99348 && pnpm install"; \
	  exit 1; }; \
	echo "next-patch-check: patch applied"

.PHONY: native-sodium
native-sodium:
	sh bin/build-sodium-xchacha

all:
	./bin/m env:check
	pnpm i
	$(MAKE) eng-build
	$(MAKE) swc-wasm next-patch-check
	$(MAKE) native-sodium
	sh -c 'ulimit -d 7340032; ulimit -n 16384 2>/dev/null || ulimit -n 8192 2>/dev/null || true; pnpm build'

type:
	pnpm typecheck

type-check-tests:
	pnpm tsc --noEmit -p tsconfig.test.json

format:
	pnpm format

test: native-sodium
	pnpm test

dev: native-sodium
	./bin/dev

# The WASM SWC build needs a large data segment on OpenBSD. Raise it to 12 GiB
# (the dev server has 16 GiB and already allowed 12.5 GiB) and NEVER lower it: the
# old fixed 7 GiB lowered the server's own limit and V8 died with SIGSEGV
# (exit 139, 2026-11-24). Override with ULIMIT_D=<KB> if a box needs another value.
# Next 16.5.x opens more descriptors than 16.3.x and the build dies with EMFILE at
# "Collecting build traces" when the hard limit is 1024 (`m/doc/updating-next.md`
# §7); `all` and `prod` raise the soft limit (best effort) before building.
ULIMIT_D ?= 12582912

# Despliegue de producción verificado (`bin/prod-restart`, adoptado de la plantilla
# de `m`): `prod-check` mira el puerto ANTES del build (que tarda minutos) y aborta si
# lo ocupa algo que no es este sitio; al final detiene el servidor anterior de ese
# puerto, arranca en su propia sesión y espera a que responda. Antes terminaba en
# `./bin/start ... &`, así que `make` daba el despliegue por bueno aunque el proceso
# muriera con EADDRINUSE y el sitio siguiera sirviendo la compilación vieja.
prod: native-sodium prod-check eng-build swc-wasm next-patch-check
	sh -c 'cur=$$(ulimit -d 2>/dev/null || echo 0); \
	  if [ "$$cur" != unlimited ] && [ "$$cur" -lt $(ULIMIT_D) ]; then \
	    ulimit -d $(ULIMIT_D) 2>/dev/null || true; \
	  fi; \
	  ulimit -n 16384 2>/dev/null || ulimit -n 8192 2>/dev/null || true; \
	  pnpm build'
	./bin/prod-restart

# ¿Quién tiene el puerto de `PORT`? No toca nada; sale 1 si lo ocupa otra cosa.
.PHONY: prod-check prod-stop
prod-check:
	./bin/prod-restart --check

# Detiene sólo el servidor de este puerto (el log queda en prod.log).
prod-stop:
	./bin/prod-restart --stop

# ── Engines (R-#68) ────────────────────────────────────────────────────
# Vendored engines (packages/generated/<motor>) are derived copies — like
# node_modules: regenerate with `eng-sync`, never edit by hand. The copies are taken
# from a **git ref** of `m` (PROVENANCE records kind/origin/ref/path, so the tree is
# reproducible without a local checkout); `packages/generated/*` are workspace
# packages (pnpm-workspace.yaml) so `generated-<motor>` imports resolve.
M_GIT ?= https://gitlab.com/pasosdeJesus/m.git
MSIP_TAG ?= v0.37.2
WALLET_TAG ?= wallet-v0.1.7
SIVEL3_ENGINE_GIT ?= https://gitlab.com/pasosdeJesus/sivel3_engine.git
SIVEL3_ENGINE_TAG ?= sivel3_engine-v0.1.1
# Requiere `bin/m` >= 0.41.1: versiones anteriores inyectan `@types/node` en la
# copia y pnpm crea una segunda instancia de `@pasosdejesus/m` (dos stores de la
# billetera in-app; REQ/75 H4a). Re-ejecutar `eng-sync` tras subir `m`.
ENGINES = msip wallet sivel3_engine
# `sivel3_engine` vive en la raíz de su repositorio; el resto bajo packages/<motor>.
# Opcional: checkout local de `m` para medir drift contra las fuentes.
M_FROM ?=
FROM_ARG = $(if $(M_FROM),--from $(M_FROM),)

eng-sync:
	@for e in $(ENGINES); do \
	  case $$e in \
	    msip) ref=$(MSIP_TAG); repo=$(M_GIT); sub="--path packages/$$e" ;; \
	    wallet) ref=$(WALLET_TAG); repo=$(M_GIT); sub="--path packages/$$e" ;; \
	    sivel3_engine) ref=$(SIVEL3_ENGINE_TAG); repo=$(SIVEL3_ENGINE_GIT); sub="" ;; \
	    *) ref=$(MSIP_TAG); repo=$(M_GIT); sub="--path packages/$$e" ;; \
	  esac; \
	  ./bin/m eng:sync --vendor --prepare \
	    --from-git $$repo#$$ref $$sub \
	    --out packages/generated/$$e || exit 1; \
	done

# Compiles the vendored engines to their `dist/` (what `generated-<motor>/…`
# imports resolve to). `dist/` is ignored by the root `.gitignore`, so it must be
# built after `pnpm install` on a fresh checkout — hence it is part of `all` and `dev`.
eng-build:
	@for e in $(ENGINES); do pnpm exec tsc -b packages/generated/$$e; done

# Guard de las copias (R-#68). Se verifica **motor por motor**: sin argumento
# `eng:verify` también analiza `apps/web` como motor y reporta sus alias `@/*`
# (`UNDECLARED_IMPORT`), que son rutas del tsconfig de la app, no paquetes.
eng-verify:
	@for e in $(ENGINES); do ./bin/m eng:verify $$e; done

# Guard de conformidad (R-#68): drift de las copias, autocontención de tablas y
# carga real (`--runtime`), sin la conformidad de la BD (`--no-db`) porque el
# esquema de sivel3 es el Rails compartido y su drift con la base `msip` no se
# reconcilia a propósito. Ese drift se consulta aparte con `db-check`.
eng-check:
	./bin/m eng:check --runtime --no-db $(FROM_ARG)

# Estipendio mensual de créditos a documentadores (R-#22 P2). Idempotente por mes:
# correrlo dos veces no duplica. Programar en el cron del servidor.
credits-stipend:
	node bin/credits-stipend.mjs

db-check:
	-./bin/m eng:check $(FROM_ARG)

# ── E2E (https://gitlab.com/pasosdeJesus/sivel3/-/issues/66) ───────────
# Targets export IPDES/PUERTOPRU/CHAIN_ID so a bare `bin/m test:e2e` (which
# defaults to production: learn.tg/443/42220) never hits the wrong site with.
E2E_ENV = IPDES=sivel.xyz PUERTOPRU=9001 CHAIN_ID=11142220

test-smoke:
	$(E2E_ENV) ./bin/m test:e2e --smoke

test-e2e:
	$(E2E_ENV) ./bin/m test:e2e

test-e2e-spec:
	$(E2E_ENV) ./bin/m test:e2e "$(SPEC)"

test-e2e-retry:
	$(E2E_ENV) E2E_RETRIES=$${E2E_RETRIES:-2} ./bin/m test:e2e --retry $${E2E_RETRIES:-2}

test-e2e-summary:
	./bin/m test:e2e:summary $(LOGS)

# Warmup: Next compiles routes on demand and the first request is slow (measured
# 2026-11-21: a smoke run timed out on /en and passed on the retry).
# `bin/m test:e2e:warmup` reads e2e/warmup-paths.json (bare `warmup` was renamed
# in m 0.40.0, no alias); a production build needs no warmup.
#   make warmup          # test site
#   make warmup-local    # local sandbox, sequential (a 1-CPU VM cannot compile
#                        # in parallel: the shared runner's second pass is parallel)
warmup:
	SITE_URL=$${SITE_URL:-https://sivel.xyz:9001} ./bin/m test:e2e:warmup

warmup-local:
	SITE_URL=$${SITE_URL:-http://localhost:4000} ./bin/m test:e2e:warmup --sequential

# Wait for a deploy to be visible before the specs (`m >= 0.40.0`). The test site
# uses a self-signed certificate, so `--insecure` is passed only for :9001.
#   make wait-site                     # the site answers (does not prove a deploy)
#   make wait-deploy                   # EXPECT_CHANGE=1: a new build is visible
#   EXPECT_ASSET=/img/credential/1.png make wait-deploy   # a static-only deploy
wait-site:
	@url="$${SITE_URL:-https://sivel.xyz:9001}"; \
	insecure=""; case "$$url" in *:9001*) insecure="--insecure";; esac; \
	./bin/m test:e2e:wait --url "$$url" --path "$${WAIT_PATH:-/en}" $$insecure \
	  $${EXPECT_CHANGE:+--expect-build-change} \
	  $${EXPECT_ASSET:+--expect-asset $$EXPECT_ASSET} \
	  $${TIMEOUT:+--timeout $$TIMEOUT} $${QUIET:+--quiet}

wait-deploy:
	$(MAKE) wait-site EXPECT_CHANGE=1

# Production: strictly read-only smokes (public GETs only: no session, no wallet,
# no funds, no writes, no malformed requests). Keep this list explicit: a smoke
# that starts writing must not leak into a production run.
#   make test-smoke-prod
#   SITE_URL=https://sivel.xyz:9001 make test-smoke-prod
PROD_READONLY_SMOKES = public-site.spec.mjs public-api.spec.mjs \
	no-rails.spec.mjs credentials.spec.mjs credential-metadata.spec.mjs \
	pages-and-i18n.spec.mjs pool-lifecycle.spec.mjs session.spec.mjs

test-smoke-prod:
	@failed=0; for s in $(PROD_READONLY_SMOKES); do \
	  echo "── [smoke-prod] $$s"; \
	  IPDES=sivel.xyz PUERTOPRU=443 CHAIN_ID=42220 \
	  SITE_URL=$${SITE_URL:-https://sivel.xyz} ./bin/m test:e2e "$$s" --smoke || failed=1; \
	done; exit $$failed


