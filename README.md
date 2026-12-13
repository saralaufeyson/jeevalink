# JeevaLink

Emergency blood donor coordination — hackathon prototype using synthetic donors and simulated dispatch. Not for clinical or emergency use.

## Current status — Stage 4, M5

M4 is approved. M5 adds private database scheduling and real concurrent-request checks, reusing the transactional lifecycle engine. The frontend remains the approved M3 read-only interface; final controls are M6. The constrained schema, 500 fictional donors and medical safety boundaries are preserved. Approved planning documents remain in docs/.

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

`build` includes typechecking and generates ignored `dist/`; `preview` serves that build at **http://127.0.0.1:4173/**. `licenses:generate` reads installed package manifests/license texts and regenerates [third-party notices](THIRD_PARTY_NOTICES.md), without another dependency. Runtime and dev dependencies are pinned in package.json/package-lock.json. Supabase JS supports authentication and authorized reads. Leaflet integration remains M6 work; the current map-like visual is a labelled SVG placeholder and sends no tile requests.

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
