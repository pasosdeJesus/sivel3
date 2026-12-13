# sivel3

Political Violence Information System (SIVeL)

## Quick Start

### Prerequisites

- Node.js
- pnpm
- PostgreSQL (running service)
- make

### Installation

1.  Install the project dependencies:

    ```bash
    pnpm install
    ```

2.  Review the newly created `.env` file. It contains the initial configuration for your development environment:

    ```env
    # Development database credentials
    PGUSER=sivel3
    PGPASSWORD=changeme
    PGDATABASE=sivel3_dev

    # PostgreSQL superuser credentials (for local administrative tasks)
    PG_SUPERUSER=postgres
    PG_SUPERUSER_PASSWORD=
    
    # -- Web3 Configuration --

    # Application Name (displayed in wallet providers)
    NEXT_PUBLIC_APPNAME="SIVeL 3"

    # Celo Network Selection
    # Determines the blockchain network for the application.
    # Use 'celo' for the production environment.
    # Use 'celoSepolia' for the test site (testnet); 'celo' for the production site.
    NEXT_PUBLIC_NETWORK=celoSepolia

    # -- learn.tg Integration --
    # Public address that identifies sivel.xyz (must match learn.tg's SIVEL_ADDRESS)
    # and be the address of the partner key below.
    LEARNTG_ADDRESS=0x9F636E5653b649b44c9375E6E103600AE55aF979
    # Dedicated key that signs the partner verification query (GET /api/verify).
    # LEARNTG_ADDRESS decides which key signs: an existing deployment keeps its key
    # until both values are switched together. Falling back (in this order):
    # LEARNTG_AUTHPARTNER_PRIVATE_KEY, PRIVATE_KEY, SIVEL3_MESSAGES_PRIVATE_KEY.
    # In production use its own key.
    LEARNTG_AUTHPARTNER_PRIVATE_KEY=
    ```

    **Important!** This database configuration is a starting point. You **must** verify that these values match your local system's setup. For example, the `PG_SUPERUSER` might be different (e.g., `postgres`, `user`, etc.) depending on your PostgreSQL installation. Adjust these variables as needed before proceeding.

## Available Commands

This project uses a `Makefile` for common development tasks.

- **`make type`**: Type-checks the TypeScript code using `tsc --noEmit`. This is the recommended way to verify that all type definitions are correct after making changes.
- **`make type-check-tests`**: Type-checks test files using `tsc --noEmit -p tsconfig.test.json`.
- **`make test`**: Runs the test suite with `vitest`.
- **`make format`**: Formats code with `prettier`.
- **`make dev`**: Starts the development server via `./bin/dev`.
- **`make prod`**: Verified production deploy: `prod-check` (who holds `PORT`) before the
  build, then build and `bin/prod-restart`, which stops the previous server of that port,
  starts the new one detached and waits until it answers. Log: `prod.log`; PID: `tmp/prod.pid`.
- **`make prod-check`**: Only reports who is listening on `PORT` (from `apps/.env`); touches nothing.
- **`make prod-stop`**: Stops only this site's server (same port), leaving the log in `prod.log`.
- **`make swc-wasm` / `make next-patch-check`**: OpenBSD/adJ only — copies the pinned `@next/swc-wasm-nodejs` into `node_modules/next/wasm` (a `pnpm install` wipes it) and fails when the Next code-frame patch (`patches/next@<ver>-pr100607.patch`, regenerated after each Next bump) came off. `bin/dev`, `make all` and `make prod` run both; `./bin/m next:check-codeframe-99348` must report 8/8.
- **`make test-smoke` / `make test-e2e`**: HTTP and browser E2E against `https://sivel.xyz:9001`; `make test-smoke-prod` is the read-only subset for `https://sivel.xyz`.
- **`make warmup` / `make warmup-local`**: Compiles the routes of `e2e/warmup-paths.json` (test site / local server) before a cold E2E run.
- **`make wait-site` / `make wait-deploy`**: Waits until the site answers / until a new build is visible (`test:e2e:wait`), before testing a fresh deploy.


## CLI Usage

This project is managed through a Command Line Interface (CLI) named `m`, inspired by the modularity and power of Ruby on Rails.

### `db:super:createuser`

Creates a new role and database using the variables from `.env`.

- **Authentication:** Connects using `PG_SUPERUSER` and `PG_SUPERUSER_PASSWORD`.
- **Creation:** Creates the user (`PGUSER`), password (`PGPASSWORD`), and database (`PGDATABASE`).

**Usage:**

```bash
./bin/m db:super:createuser
```

## Project Structure

The application uses the Next.js **App Router**:

- `app/`: Pages and API routes (`[locale]/`, `api/`)
- `components/`: React components (maps, UI, layout)
- `hooks/`: Custom React hooks (`useTranslation`, `usePreAlerts`)
- `lib/`: Logic modules (donations, SLEARN cashback, credentials, errors, i18n)
- `providers/`: Global providers (`AppProvider`: React Query + `WalletContext`)
- `contexts/`: React contexts (`WalletContext`: in-app wallet first, external EIP-6963)
- `db/`: Database schema, migrations, types (Kysely)
- `tests/`: Test suite (Vitest)
- `bin/m`: The CLI executable.
- `.env`: Environment configuration file.
- `package.json`: Project dependencies and scripts.
- `tsconfig.json`: TypeScript configuration.

## Reference Documentation

- **[CONTRIBUTING.md](CONTRIBUTING.md)** — Documentation and testing policies
- **[ARCHITECTURE.md](ARCHITECTURE.md)** — Application architecture and data flow
- **[doc/environments.md](../../doc/environments.md)** - Production site and test site, chains, wallets, local run modes, and deploy constraints
- **[doc/e2e-testing.md](doc/e2e-testing.md)** - E2E specs, fixtures, and test targets
- **[doc/donation-flow.md](doc/donation-flow.md)** — Complete donation flow documentation
- **[doc/mobile-debug-console.md](doc/mobile-debug-console.md)** — Debug console for testing in embedded browsers
- **[doc/I18N.md](doc/I18N.md)** — Internationalization strategy and patterns
