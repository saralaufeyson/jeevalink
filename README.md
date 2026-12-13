# JeevaLink

Emergency blood donor coordination — hackathon prototype using synthetic donors and simulated dispatch. Not for clinical or emergency use.

## Current status — Test, M7

Build through M6 is approved and closed; feature scope is frozen. M7 verification is recorded in [the test report](docs/test-report.md). M6 connects coordinator request creation, Leaflet facility/radius maps, donor participation, separate simulated staff screening/collection, clock and confirmed reset to the existing authorized database APIs. All 500 donors remain fictional; acceptance never implies medical eligibility or collection. Actual verification outcomes are recorded in the session log.

## Run locally

Verified with Node **22.14.0** and npm **9.4.2** on Windows. Use Node 22.14+ compatible with the pinned dependencies.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173/**. The development server binds to the loopback interface. Screens use `?view=coordinator`, `?view=donor`, `?view=request` and `?view=access`; access is restricted by the database role assigned to the signed-in account. An unknown view returns the authorized home screen.

Without configuration, the app shows a clear setup state and disables sign-in. Follow [local Auth setup](docs/local-auth.md) to provision fictional accounts and set the two public variables in ignored `.env.local`. Never put a secret/service-role key in a `VITE_` variable. Configuration alone does not grant a role; profiles and donor mappings are provisioned by the operator.

```sh
npm run typecheck
npm run build
npm run preview
npm run licenses:generate
```

`build` includes typechecking and generates ignored `dist/`; `preview` serves that build at **http://127.0.0.1:4173/**. `licenses:generate` reads installed package manifests/license texts and regenerates [third-party notices](THIRD_PARTY_NOTICES.md), without another dependency. Runtime and dev dependencies are pinned in package.json/package-lock.json. Supabase JS supports authentication and authorized reads. Leaflet displays public fictional facility anchors and search rings using attributed OpenStreetMap tiles. Donor coordinates are never exposed. Coordinator screens are loaded separately from the donor interface.

Local verification and screenshot references are recorded in [the session log](docs/evidence/session-log.md). M3 verification uses disposable local Supabase; no hosted setup has been performed.
## Original starter guidance (historical)
Open this folder in your editor with Codex. Read AGENTS.md and docs/requirements.md. Run the Stage 1 prompt below. Do not implement the app yet.

## Stage 1 prompt
Read AGENTS.md and docs/requirements.md. Work only on Understand. Critically review the problem, proposed MVP, assumptions, privacy and safety boundaries, and acceptance scenarios. If browsing is available, find credible public sources about emergency blood availability and existing donor coordination in India; cite source URLs and distinguish verified facts from assumptions. If browsing is unavailable, list research gaps instead of fabricating sources. Produce docs/understand.md with a concise problem statement, user journeys, validated or unvalidated assumptions, scope, measurable prototype success criteria and unresolved decisions. Do not write application code or install dependencies. Report the files changed and recommend the next stage. Use docs/evidence/README.md to prepare a truthful session record; ask me to fill in any model or reasoning settings you cannot verify.

## Original starter status (historical)
Planning only. No application, database, deployment, tests or actual Codex sessions exist yet.

## M2 database foundation

Versioned schema migrations and deterministic synthetic fixtures are under [supabase](supabase/README.md). Run `npm run seed:check`; for isolated local SQL verification on Windows, run `npm.cmd run test:db -- --confirm-disposable` with Docker running. The test runner creates its own temporary Supabase project and never accepts a hosted database target. This milestone adds no working backend UI or authentication.

## M3 local authentication

See [local Auth setup and security verification](docs/local-auth.md) for provisioned account mapping and `npm.cmd run test:auth -- --confirm-disposable`. The app supports real sign-in/sign-out and authorized reads; request and donor response actions remain disabled. Hosted setup requires separate authorization.

## M4 transactional lifecycle

See [local lifecycle setup and verification](docs/local-lifecycle.md). Run `npm.cmd run test:lifecycle -- --confirm-disposable` for production matching, manual-clock scenarios and real-session security checks; it includes generated types, build/typecheck and earlier SQL/Auth regression. Reset requires explicit private operator opt-in in a dedicated synthetic demo. No Cron, hosted setup or final UI controls are included.
## M5 unattended scheduling

See [local scheduler setup and verification](docs/local-scheduler.md). Run `npm.cmd run test:scheduler -- --confirm-disposable` for M2–M4 regressions, concurrent real-token races and observed minute-based Cron progression. Job setup is a separate operator-only SQL script; applying the migration alone does not enable a job. No hosted setup or M6 UI is included. Actual verification results are recorded in the session log.

## M6 end-to-end interface

See [the local interface walkthrough](docs/local-interface.md) for the two-session deterministic demo and focused browser verification. Start with `npm run dev` after local Auth/database setup. The M6 runner uses the installed Playwright skill and its external temporary browser script; no new project dependency is required. No hosted setup, deployment or M7 acceptance work is included.

## Reproducible acceptance tests

Requires Node 22.14+, npm, Docker with Linux containers and network access for first-time images/browser downloads.

```sh
npm ci
npm run test:browser:install
npm run test:acceptance -- --confirm-disposable
```

The command creates and removes only its own local Supabase test project; no hosted credentials or service configuration are needed. See [commands, results and limits](docs/test-report.md).
