# JeevaLink

Emergency blood donor coordination — hackathon prototype using synthetic donors and simulated dispatch. Not for clinical or emergency use.

## Current status — Stage 4, M1

Stage 3 is approved and closed. M1 provides a runnable visual foundation only: coordinator, donor, request-detail and access previews, persistent safety notice and clear missing/invalid configuration states. No authentication, database, dispatch, donor responses or collection functionality is implemented. Approved planning documents remain in docs/.

## Run locally

Verified with Node **22.14.0** and npm **9.4.2** on Windows. Use Node 22.14+ compatible with the pinned dependencies.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173/**. The development server binds to the loopback interface. Screens use `?view=coordinator`, `?view=donor`, `?view=request` and `?view=access`; these are UI previews, not role changes or authenticated sessions. An unknown view returns the coordinator preview.

No environment file or Supabase service is needed to explore M1. Missing configuration is expected. `.env.example` documents the public variables for future work; optional local values belong in ignored `.env.local`. Never put a secret/service-role key in a `VITE_` variable. Even correctly formatted public configuration only reports “connection unverified” in M1; it does not connect or enable actions.

```sh
npm run typecheck
npm run build
npm run preview
npm run licenses:generate
```

`build` includes typechecking and generates ignored `dist/`; `preview` serves that build at **http://127.0.0.1:4173/**. `licenses:generate` reads installed package manifests/license texts and regenerates [third-party notices](THIRD_PARTY_NOTICES.md), without another dependency. Runtime and dev dependencies are pinned in package.json/package-lock.json. Supabase JS and Leaflet are installed as approved but are not initialized in M1. The map-like visual is an original labelled SVG illustration, not a real map, location source or active search; no tiles or backend requests are sent.

Local verification and screenshot references are recorded in [the session log](docs/evidence/session-log.md). Database migrations/seed, hosted setup and M2 have not started.
## Original starter guidance (historical)
Open this folder in your editor with Codex. Read AGENTS.md and docs/requirements.md. Run the Stage 1 prompt below. Do not implement the app yet.

## Stage 1 prompt
Read AGENTS.md and docs/requirements.md. Work only on Understand. Critically review the problem, proposed MVP, assumptions, privacy and safety boundaries, and acceptance scenarios. If browsing is available, find credible public sources about emergency blood availability and existing donor coordination in India; cite source URLs and distinguish verified facts from assumptions. If browsing is unavailable, list research gaps instead of fabricating sources. Produce docs/understand.md with a concise problem statement, user journeys, validated or unvalidated assumptions, scope, measurable prototype success criteria and unresolved decisions. Do not write application code or install dependencies. Report the files changed and recommend the next stage. Use docs/evidence/README.md to prepare a truthful session record; ask me to fill in any model or reasoning settings you cannot verify.

## Original starter status (historical)
Planning only. No application, database, deployment, tests or actual Codex sessions exist yet.

## M2 database foundation

Versioned schema migrations and deterministic synthetic fixtures are under [supabase](supabase/README.md). Run `npm run seed:check`; for isolated local SQL verification on Windows, run `npm.cmd run test:db -- --confirm-disposable` with Docker running. The test runner creates its own temporary Supabase project and never accepts a hosted database target. This milestone adds no working backend UI or authentication.
