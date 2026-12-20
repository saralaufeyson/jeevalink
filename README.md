# JeevaLink

**Live synthetic demo:** https://jeevalink-eight.vercel.app · [Source](https://github.com/saralaufeyson/jeevalink). Coordinator and donor credentials are privately provisioned; public signup is disabled.

JeevaLink is a hackathon prototype for coordinating emergency blood donor volunteers. A coordinator creates a request at a fictional facility; the system expands its search in timed 3 → 5 → 10 km waves, while donors can respond from a mobile-friendly inbox. All donors, facilities, alerts, screening and collections are **synthetic simulations**. This is not a clinical service and must not be used for real emergencies.

## The problem and the prototype

Urgent requests need a clear way to find nearby *potential* volunteers and track their responses without exposing donor locations. JeevaLink demonstrates that workflow end to end: deterministic matching, automatic recovery if a volunteer cannot proceed, staff-recorded screening, and a distinct simulated collection step. A donor's acceptance never establishes medical eligibility, compatibility or collected blood.

The prototype has coordinator-owned requests, donor availability/opt-in, accept/decline/withdraw actions, a map-first facility/radius view, a minimal activity timeline, five-second read polling, minute-based unattended scheduling, and a manual demo clock. It uses exactly 500 fictional donor profiles and three fictional facilities. No external messages are sent.

## Architecture

React, TypeScript and Vite provide one static client. Supabase Auth, Postgres, RLS and narrow transactional RPCs enforce roles, ownership, matching and lifecycle rules. Supabase Cron calls the existing private processor once per minute in live mode. Leaflet displays fictional facilities and search rings on attributed OpenStreetMap tiles; donor coordinates remain private.

```mermaid
flowchart LR
  C[Coordinator browser] --> UI[React + TypeScript + Vite]
  D[Donor browser] --> UI
  UI --> AUTH[Supabase Auth]
  UI --> READ[Sanitized read RPCs]
  UI --> MUT[Authorized mutation RPCs]
  READ --> DB[(Postgres: public + private schemas)]
  MUT --> DB
  CRON[Supabase Cron: minute tick] --> ENG[Private lifecycle processor]
  ENG --> DB
  UI --> MAP[Leaflet + OSM tiles]
```

The database is authoritative for time, distance, status, reservations, idempotency and counts. Browser polling refreshes the display; it does not advance live dispatch. Roles are provisioned by an operator, with no public signup or client-selected role. See the approved [design](docs/design.md) and [implementation plan](docs/implementation-plan.md).

## Dispatch and deterministic demo

For the default F1/O-negative two-unit request, ordinary eligibility predicates yield zero qualifying donors at 3 km, designated donors A and B at 5 km, and A/B/C at 10 km. The other 497 synthetic donors cannot interfere with this scenario. Reset restores the same fixtures and preserves provisioned account mappings.

1. In a dedicated synthetic demo, reset into **Manual** mode and create the F1/O-negative request with volunteer target two.
2. The initial 3 km search finds no eligible donor. Advance the demo clock 60 seconds: the 5 km wave alerts A and B.
3. A and B accept. Recruitment pauses at two volunteers; advancing time while paused does not send a 10 km wave.
4. Record A's simulated screening failure (or have A withdraw). Recruitment resumes. Advance 60 seconds: the 10 km wave alerts C without duplicate A/B alerts.
5. C accepts. Staff record B and C screening passes, then record one simulated collected unit from each. The request becomes fulfilled only after two units are recorded separately from acceptance.
6. Reset to reproduce the initial scenario.

Live mode follows the same database lifecycle but Cron ticks once per minute; delayed execution processes at most one next wave per request. There is no real donor contact or transport dispatch. See the [2–3 minute walkthrough](docs/demo-script.md).

## Screenshots

The [hosted captures](docs/evidence/ship/README.md) show [active search](docs/evidence/ship/active-search.png), a [paused request](docs/evidence/ship/paused-request.png), the [mobile donor inbox](docs/evidence/ship/donor-inbox.png) and a [fulfilled request](docs/evidence/ship/fulfilled-request.png) from real private sessions. Earlier [local M7](docs/evidence/m7/README.md) and [M6](docs/evidence/screenshots/m6/README.md) evidence remains distinct.

![Hosted coordinator fulfilled request](docs/evidence/ship/fulfilled-request.png)

![Hosted mobile donor inbox](docs/evidence/ship/donor-inbox.png)

## Run and test locally

Prerequisites: Node 22.14+ and npm; Docker Desktop with Linux containers for local Supabase/integration tests. First-time dependency, CLI image and Chromium downloads require network access. A host psql installation and hosted Supabase project are unnecessary for disposable acceptance tests.

    npm ci
    npm run test:browser:install
    npm run test:acceptance -- --confirm-disposable

The acceptance runner creates a randomly named disposable local stack, replays migrations/seed, provisions fictional accounts, runs database/Auth/lifecycle/Cron/concurrency/browser checks and removes only its own stack. It refuses a hosted target. See the [test report](docs/test-report.md) for executed results, prerequisites and focused commands. The recorded M7 run passed with zero mandatory skips; that is local evidence, not hosted validation.

For an interactive local demo, follow [account provisioning](docs/local-auth.md), [demo reset setup](docs/local-lifecycle.md) and optionally [live scheduler setup](docs/local-scheduler.md) on a **dedicated synthetic local project**. Copy [.env.example](.env.example) to ignored .env.local and set only the local Supabase URL and public publishable key. Provision one coordinator and donor A/B/C Auth accounts and bind their mappings with the operator script. Enable private demo reset only in that project. Then run:

    npm run dev

Open http://127.0.0.1:5173/ in independent coordinator and donor browser sessions. Without public configuration, the app displays a setup state; it does not fabricate backend data. [Interface instructions](docs/local-interface.md) cover the full walkthrough. Never put a secret/service-role key in Vite variables, screenshots, logs or Git.

The lightweight [GitHub Actions CI workflow](.github/workflows/ci.yml) runs on pushes, pull requests and manual dispatch. It installs locked dependencies, runs strict typecheck and the production build, verifies deterministic fixtures, and checks local documentation links. It uses no Supabase credentials or database. Run the same checks locally with `npm ci`, `npm run build`, `npm run seed:check` and `node scripts/check-doc-links.mjs`. The Docker-backed full acceptance suite above remains an intentional manual command.

For a production artifact:

    npm run build
    npm run preview

The build includes strict TypeScript checks and copies [third-party notices](THIRD_PARTY_NOTICES.md) into dist/THIRD_PARTY_NOTICES.md. Regenerate notices from installed lockfile packages with npm run licenses:generate when dependencies change. The preview is local only.

## Privacy, safety and limits

Private donor coordinates and restriction flags are excluded from coordinator snapshots, donor inboxes and map data. Database RLS, grants and RPC ownership checks restrict access; an audit table is not directly readable by browser roles. Acceptance, screening and collection remain separate guarded states. A persistent simulation notice remains visible.

This is synthetic-only, not clinically validated, and provides no blood-bank inventory, compatibility decision, real notifications, route/ETA or emergency response service. M7 used local Chromium and local Supabase; Ship additionally verified the dedicated hosted synthetic workflow, browser-closed Cron waves, four private Auth sessions and reset in Chromium. Formal accessibility, clinical suitability and cross-browser certification remain unverified. Direct hosted negative API tests for signup/anonymous sign-in and guessed-ID mutation attempts were not run; hosted configuration and grants were inspected instead. OpenStreetMap tiles need network access and attribution; vector rings and textual status remain usable when tiles fail. A provisioned coordinator can reset the **whole shared demo**, so coordinator credentials must remain privately controlled in a dedicated synthetic project. See the [review report](docs/review-report.md) and [hosted deployment checklist](docs/deployment-checklist.md) for remaining release gates.

## Evidence and license

The [Codex usage summary](docs/evidence/codex-summary.md), [chronological session log](docs/evidence/session-log.md), [test report](docs/test-report.md) and [review report](docs/review-report.md) distinguish observed results from assumptions. [Third-party notices](THIRD_PARTY_NOTICES.md) accompany the production artifact. The repository's Git history records each approved implementation milestone. The [hosted synthetic demo](https://jeevalink-eight.vercel.app) uses a dedicated Supabase Free project (plan confirmed by the operator) and Vercel Hobby. The [deployment checklist](docs/deployment-checklist.md) records exact Ship verification and remaining limits. The [final submission checklist](docs/submission-checklist.md) identifies operator-only credential sharing and submission steps.
