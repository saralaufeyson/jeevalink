# M7 — Integration acceptance and reproducible verification

**Result: M7 local acceptance passed on 2026-12-13; no mandatory test remains blocked.** Build/M6 is approved and closed. Feature scope is frozen; no hosted configuration, deployment or official Review work is included.

## Environment and reproduction

Observed: Windows 11 Home 10.0.26300; Intel Core i5-10210U (8 logical processors), approximately 7.84 GiB RAM; Node 22.14.0, npm 9.4.2, Docker Engine 29.0.1 (Docker Desktop Linux containers), Supabase CLI 3.5.0, PostgreSQL 17.12, Playwright 1.66.0 / Chromium 160.0.8195.19.

Prerequisites: Node/npm, running local Docker with Linux containers, and first-use network access for pinned npm/CLI packages, Supabase images and Chromium. No hosted Supabase account, project keys, agent skills or externally provisioned test users are needed. A global Supabase CLI or host psql installation is unnecessary: the runner invokes the pinned CLI through npm and psql inside its container. OSM tiles use the network; unavailable tiles have a tested fallback. Linux machines may also need the browser OS libraries described in [Playwright's installation instructions](https://playwright.dev/docs/intro).

```sh
npm ci
npm run test:browser:install
npm run test:acceptance -- --confirm-disposable
```

The combined command runs seed checks, starts a fresh isolated stack and replays all migrations/seed, checks SQL constraints/security, builds/typechecks, provisions synthetic Auth users, and runs existing Auth/lifecycle/browser/scheduler/race suites plus ten full reset scenarios and presentation fixtures. Browser tests are headless by default; set `JEEVALINK_HEADED=1` for visible debugging. Presentation tests reserve loopback port 5186; leave it free.

Focused commands: `npm run seed:check`; `npm run test:lifecycle -- --confirm-disposable`; `npm run test:scheduler -- --confirm-disposable`; `npm run test:ui -- --confirm-disposable`; `npm run test:presentation`. Use these after a relevant failure rather than repeating unrelated suites. `npm run build` includes strict typecheck. `npm run licenses:generate` verifies installed license notices.

Safety: the runner rejects missing confirmation/unknown target arguments and nonlocal Docker endpoints, generates a random project ID and unused API/database ports, and accepts no hosted URL override. All destructive resets target only that project. Its finally blocks remove browser credential inputs, stop its Vite child and stop the generated Supabase stack without backups. Existing unrelated projects are preserved. If externally interrupted, use the printed exact project ID to inspect/clean only that run; never use a global Docker prune or stop-all command. Ignored source/config workspaces and screenshots remain in `test-results/`.

## Traceability and results

Executed from a clean source snapshot at `test-results/clean-m7/`, copied from the current work without ignored environment files, dependencies, prior test outputs or agent skills. `npm ci` installed 41 packages from the lockfile; browser installation succeeded. `npm run test:acceptance -- --confirm-disposable` exited **0** on project `jeevalink_m7_test_9b92eb677159`. All coverage rows below passed in this run. Seven seed subtests passed; the SQL/API/browser suites use assertion groups rather than a fabricated aggregate test count. **Failed: 0; mandatory skipped: 0.**

Additional executed checks: test-script syntax, `npm run licenses:generate` (12 direct / 41 installed package notices), missing-confirmation/external-target argument rejection, and `git diff --check` passed. `npm ci`/install audit reported zero vulnerabilities at execution. Application source, migrations, fixtures and database functions were unchanged.

Actual selected output: [results](evidence/m7/results.txt), [tested source hashes](evidence/m7/tested-files.sha256), [real-session fulfilled screenshot](evidence/m7/fulfilled-request.png), [real-session donor inbox](evidence/m7/donor-inbox.png). Full output and all screenshots remain ignored under the clean snapshot. Browser script hashes refer to the tested snapshot; the working copies only remove trailing blank lines.

| Approved requirement | Repository coverage |
| --- | --- |
| 500 fictional donors, eligibility, canonical Haversine boundaries and stable ordering | `tests/seed.test.mjs`, `supabase/tests/001_schema_seed.sql`, `004_matching_security.sql` |
| Fresh migrations, constraints, grants/RLS and private helper denial | disposable runner; `001_schema_seed.sql`, `003_read_security.sql`, `004_matching_security.sql` |
| Real-session authentication, ownership/inbox isolation, anonymous/guessed-ID/role escalation denial | `tests/auth.test.mjs`, `tests/lifecycle.test.mjs` |
| Both recovery variants, retries, expiry, decline/withdrawal, cancellation, reservation, exhaustion/reopen, screening separate from collection | `tests/lifecycle.test.mjs` |
| Actual Cron 3 → 5 → 10 km, manual isolation, idempotent setup, terminal requests, delayed tick, rollback and health | `tests/scheduler.test.mjs` |
| Ten actual concurrent acceptances; cross-request, cancellation/dispatch, availability/dispatch and reset/stale races | `tests/scheduler.test.mjs`: concurrent independent HTTP requests with overlapping lock waiters and SQL assertions |
| Coordinator/A/B/C browser walkthrough, failed writes/retries, generation reset, polling/logout, privacy, mobile/keyboard/tile failure | `tests/browser.cjs`, actual local sessions with explicit network-failure injection |
| Revised collected/failed/pending statuses, history, selected facility, clock placement, bounded keyboard-scroll timeline | `tests/presentation.cjs`, isolated sanitized-response fixtures; real browser test also checks final failed/collected badges |
| Ten deterministic resets, preserved mappings, stable A/B/C, other 497 never alerted; 20 wave timings | `tests/acceptance.test.mjs`, actual local API/SQL |

## Measurements

Browser walkthrough: 14.950 seconds; reset: 4.182 seconds; combined 19.132 seconds against the under-300-second target. This is automated browser action time including the walkthrough's retry/error checks, excluding stack setup, authentication setup and unrelated polling/tile tests; it is not a human usability timing study.

| Measurement | Observed | Approved target |
| --- | --- | --- |
| Twenty 5/10 km wave operations across ten complete runs | p95 **77.63 ms**; range **18.34–81.76 ms** | p95 ≤2,000 ms — passed |
| Ten API resets | **37.59–178.46 ms** | Deterministic full replay — passed |
| Browser walkthrough plus reset | **19.132 s** | <300 s — passed |
| Ten consecutive scenarios | Five screening-failure and five withdrawal recoveries; each 0 → A/B → paused → C → fulfilled; mappings/500 profiles restored; other 497 unalerted | Identical fixture ordering/outcomes — passed |

Timing uses local HTTP with 500 donors and no deliberately contending transactions: each wave measurement includes `get_demo_settings` plus `advance_clock`. p95 is nearest-rank sample 19 of 20, not an interpolated estimate. Existing unrelated local M5 containers remained running; this is a prototype measurement, not a capacity benchmark. [Raw wave/reset samples](evidence/m7/acceptance-metrics.json) and [browser timings](evidence/m7/browser-metrics.json).

Actual unattended Cron evidence: 3 km at **13:02:01.694966 UTC**, 5 km at **13:04:00.062285 UTC**, 10 km at **13:05:00.073600 UTC** on 2026-12-13. Successful run records bracket both expansions; heartbeat matches the last successful execution. Browser tests had already closed. No manual processing call drove these waves. The first expansion waited almost 119 seconds because its deadline narrowly missed the previous minute tick; this is the approved minute-granularity behavior, not a two-second live-dispatch claim. [Cron records](evidence/m7/cron.json).

## Defects and limitations

No application defect or test assertion failure was discovered in the completed acceptance run. The mandatory M6 harness limitation was addressed by repository-owned tests and the pinned dependency; legacy skill hooks were removed. All product/backend source remains unchanged.

Current limitations: local Windows/Chromium only; no hosted, cross-browser, clinical or formal accessibility certification. Sequential wave timings do not measure throughput under deliberate lock contention; separate race checks verify correctness. There are 500 donor profiles, not 500 provisioned Auth accounts. Browser presentation fixtures are explicitly separate from real integration evidence. Hosted configuration/deployment and official Review were intentionally not executed. No mandatory local acceptance blocker remains. Cleanup was verified: no M7 containers or browser credential inputs remained; only the pre-existing M5 containers remained. Normal cleanup stops the owned Vite process; abrupt process termination may require exact-project cleanup as described above.

The M6 portability task is complete: commands run from the clean source snapshot using its local pinned dependencies. Existing browser binaries, npm and Docker image caches were reused; this does not claim testing on a completely blank machine or another operating system. Browser fixtures remain isolated presentation checks and do not stand in for the separately passed real-session integration tests.
