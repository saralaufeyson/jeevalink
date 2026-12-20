# Local database foundation (M2)

This page documents the historical M2 database foundation. Later versioned migrations add Auth/read policies, matching/lifecycle functions, private audit protection and Cron. For current setup and acceptance testing, use the [README](../README.md) and [test report](../docs/test-report.md). Acceptance, screening and simulated collection remain separate fields.

## Tooling and verification

Use Node 22.14+ and a running local Docker engine. Supabase CLI **3.5.0** is invoked through npm's tool cache, without adding an application dependency. CLI 3 generates `config.jsonc`, so this replaces the plan's proposed `config.toml` filename; architecture is unchanged. The local database major version is 17. `psql` runs inside the Supabase Postgres container; a host installation is unnecessary.

From the repository:

```powershell
npm run seed:check
npm.cmd run test:db -- --confirm-disposable
npm run build
```

Use `npm.cmd` in Windows PowerShell for the database command so arguments are preserved. On other platforms use `npm run test:db -- --confirm-disposable`.

The database runner accepts no URL, existing project or container argument. It checks for a local Docker endpoint, generates a unique temporary project and free ports, then uses pinned CLI `db start` and **two local `db reset` rebuilds**. It runs SQL through that project's container `psql`, repeats seeding, and stops/removes only its generated stack without a backup. Temporary source/config copies remain in the printed OS-temp path for diagnosis; no credentials are written by the runner. Initial image downloads require network access. Never substitute a hosted URL or run these tests against an existing demo database. If the runner is interrupted, inspect its printed project ID and clean up only that project.

## Migration and fixture contract

- `20261205000100_schema.sql`: public profiles/facilities/requests/waves/audit; private donors/alerts/settings; FKs/checks/indexes; shared transaction lock; revoked browser grants and RLS on all eight tables.
- `20261205000200_seed_restoration.sql`: generated private, invoker-only fixture restorer. It acquires the same lock, refuses a populated request run, restores all donors/facilities and preserves donor `user_id` mappings. It leaves profiles/Auth, clock and generation unchanged. A later authorized reset RPC must clear the run, rotate generation/time and record reset activity.
- `seed.sql`: calls that same helper and inserts the initial manual-clock singleton if absent. No automatic responses, profiles or Auth accounts.
- `scripts/generate-seed.mjs`: the single versioned fixture source; built-in Node APIs only. `npm run seed:generate` reproduces its SQL and `scripts/demo-expected.json`. Never edit generated payloads manually or rewrite migrations after shared application; evolve fixtures with a new migration/version.
- `tests/seed.test.mjs` and `supabase/tests/`: generation, normal recruitment predicates, ring boundaries, constraints, mapping-preserving restoration and actual role/grant/RLS checks. SQL tests roll back their own mutations. Test-only identities/Haversine calculations are not an Auth implementation or the production M4 matcher.

F1/F2/F3 are invented Bengaluru-area anchors. All 500 profiles are fictional, include all eight blood groups and use stable UUIDs/aliases. A/B/C are donors 001/002/003 at canonical distances 3,800/4,400/7,500 m. Donors 004–012 provide the nine ±1 m ring boundaries with another blood group; 013/014 tie; 015–021 cover wrong group, flags, missing coordinates and just outside 10 km. Background O-negative donors are unavailable. No donor allowlist participates in matching. Default F1/O-negative sets are empty at 3 km, A/B at 5 km and A/B/C at 10 km. Metadata records the exact IDs and payload SHA256.

## Security and scope

M2 deliberately has **no permissive RLS policies**: PostgreSQL's enabled-RLS default denies every row, and ACLs deny raw operations first. This is the initial deny-by-default policy, not the role-based read boundary planned for M3. No frontend roles can execute the lock/restoration helpers. Future migrations must grant only named entry points and reviewed SELECT policies. The shared two-integer advisory key is `(1246055499, 1)` with a three-second acquisition timeout; callers must use it before sampling authoritative time. Counts, ownership, legal transitions and aggregate collection limits require the later locked RPCs; row constraints do not claim to enforce those cross-row rules.

Tooling references checked during M2: [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), [PostgreSQL privileges](https://www.postgresql.org/docs/current/ddl-priv.html), [default-deny RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). CLI package metadata declares MIT; it is cached development tooling, not shipped in the frontend. No hosted project is linked/configured by M2.

## Later migration verification

M3 adds authorized reads; M4 adds locked lifecycle RPCs. The M2 instructions above describe the historical deny-all baseline. Use [M4 lifecycle verification](../docs/local-lifecycle.md) and `npm.cmd run test:lifecycle -- --confirm-disposable` for all current migrations and real-token checks. M4 adapts the existing fixture restorer with explicit deletion predicates for the API safe-update guard; its canonical payload/source and mapping preservation remain unchanged. Reset is disabled until the operator enables the private demo flag on a dedicated synthetic database.

## M5 scheduler

`20261213000100_scheduler.sql` adds only the private invoker `tick_live()`, with existing locking/time/processing and an atomic success timestamp. `scheduler.sql` separately enables pg_cron and idempotently sets the single operator-owned minute job. Existing authorized health reads are unchanged. See [M5 local verification](../docs/local-scheduler.md) for `npm.cmd run test:scheduler -- --confirm-disposable`, real concurrency barriers, actual Cron evidence and operator troubleshooting. No hosted configuration or final UI is performed.
