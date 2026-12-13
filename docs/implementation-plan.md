# JeevaLink — Stage 3: Implementation plan

Date: 5 December 2026. Status: planning document; implementation has not begun. The operator has accepted the Stage 2 revisions and closed Stage 2 at the documentation level. [The revised design](design.md) is the approved architectural baseline; this plan sequences it without changing architecture or adding features. [Requirements](requirements.md), [Stage 1 research](understand.md) and [session evidence](evidence/session-log.md) retain their original context. Approval of documentation is not proof of clinical validity or running software.

## 1. Finalized MVP scope and non-goals

Deliver one polished synthetic coordination demo: coordinator and donor authentication; three fictional facility anchors; exactly 500 fictional donors; validated red-cell request creation; exact ABO/Rh recruitment; deterministic 3/5/10 km alert waves; donor availability/accept/decline/withdraw; separate staff screening and simulated collected units; pause/recovery, expiry, cancellation, exhaustion and fulfillment; minimal activity; and repeatable reset/manual clock. Database Cron progresses live requests with no browser open; five-second polling only refreshes UI. Preserve every guard, state rule and RPC contract in design.md rather than redefining them here.

The default F1/O-negative/two-unit/target-two scenario must reach only A/B at 5 km and C at 10 km after recovery. The remaining 497 fixtures do not interfere. Auth includes one coordinator and three designated donor accounts; tests can use extra disposable accounts in an isolated environment.

Non-goals: real donor/patient/contact records, clinical clearance, real collection/inventory, transport/ETA, real emergencies, external messaging, payments, ML/LLMs, native apps, OSM facility imports in this MVP, multi-tenant administration, analytics, extra monitoring, queues, microservices, custom API servers, PostGIS and Realtime. OSM tiles may supply the basemap with attribution/policy compliance; facilities remain fictional. Acceptance, preliminary screening and collection never collapse into one status or counter.

## 2. Planned project folder structure

The paths below are future deliverables, not files generated during Stage 3. Start small; add each file with its milestone, not as empty abstractions. Use one root Vite application and npm lockfile.

```text
AGENTS.md
README.md
package.json / package-lock.json
.env.example                    # public names/placeholders; no credentials
.gitignore
index.html / vite.config.ts / tsconfig*.json
src/
  main.tsx / App.tsx / styles.css
  lib/
    supabase.ts                 # public client only
    api.ts                      # typed RPC calls, errors; no matching logic
    database.types.ts           # generated public-schema types
  hooks/useSnapshot.ts          # five-second polling, focus refresh, cleanup
  screens/                     # Login, Coordinator, RequestDetail, Donor
  components/                  # approved shared UI; no component framework
supabase/
  config.toml
  migrations/                  # ordered, versioned schema/functions/security SQL
  seed.sql                     # deterministic fixture loader
  tests/                       # SQL assertions; run only on disposable database
scripts/
  generate-seed.mjs            # fixed fixture generator, built-in Node APIs
  check-seed.mjs               # verifies regeneration/fixture expectations
  bind-demo-users.sql          # parameterized operator-local account mapping
  configure-cron.sql          # one named job; explicit operator setup step
  test-db.mjs                  # drives SQL checks via psql; refuses unsafe target
  demo-expected.json           # fictional IDs/rings and seed version only
tests/
  seed.test.mjs
  api.test.mjs                 # Node runner, authenticated API/concurrency checks
  e2e/demo.spec.ts             # Playwright, real isolated backend
.github/workflows/checks.yml   # local isolated checks, no live deployment credentials
docs/                        # existing docs plus later setup/demo/release instructions
```

SQL remains authoritative. Keep frontend request logic in a few typed calls, with components handling presentation. No repository/service/domain framework, duplicated browser matcher or generalized event engine. Keep test credentials, local tokens, browser storage-state files, database dumps and generated secret-bearing reports ignored.

## 3. Dependencies and prerequisites

Versions are deliberately not fabricated here: inspect available Node/npm tooling, select mutually compatible supported versions during M1, pin the selected versions in the lockfile and record actual license notices. No package is installed in Stage 3.

| Dependency/tool | Purpose and installation point |
| --- | --- |
| `react`, `react-dom` | App rendering; M1 runtime dependencies. |
| `@supabase/supabase-js` | Auth, permitted reads and typed RPC calls; M1 runtime dependency. |
| `leaflet` | Facility/radius map; M1 runtime dependency. Integrate directly through a React ref/effect, clean up on unmount; no React-Leaflet wrapper needed. |
| `typescript`, `vite`, `@vitejs/plugin-react` | Type checking, local dev and static production build; M1 dev dependencies. |
| `@types/react`, `@types/react-dom`, `@types/leaflet`, `@types/node` | Declaration packages for the app and Node-based Vite configuration; M1 dev dependencies. |
| Supabase CLI | Local stack, migration replay and generated database types; pin a supported CLI version during M2. Development tooling only. |
| Node built-in test/assert modules | Seed and API/concurrency tests; no extra unit-test package. Keep tooling/tests in .mjs to avoid a second TypeScript execution tool. |
| `@playwright/test` and Chromium | One focused browser walkthrough, role isolation and failure paths; M6 dev dependency/browser download, not application runtime. |
| Docker-compatible local runtime and `psql` | Disposable Supabase stack and SQL assertions; confirm availability in H1. Not browser dependencies or a production microservice. |
| GitHub Actions / static hosting | Later checks/release workflow; no runtime npm dependency. Check permissions/terms in H2. |

Reuse baseline license research in understand.md, then verify notices for actual selected releases/transitive dependencies in M1. Supabase Cron is a database extension enabled in setup, not a new frontend package. Use system fonts and plain CSS; no routing/global state/UI/notification framework. Node's [built-in runner](https://nodejs.org/api/test.html), [Vite setup guide](https://vite.dev/guide/), [Supabase local migration/CLI guidance](https://supabase.com/docs/guides/local-development/database-migrations), [CLI prerequisites](https://supabase.com/docs/guides/local-development/cli/getting-started) and [Playwright installation guide](https://playwright.dev/docs/intro) support these tooling choices; exact versions/platform prerequisites must be verified at implementation.

## 4. Sequential milestones and definitions of done

Execute M1 -> M2 -> M3 -> M4 -> M5 -> M6 -> M7 -> M8 only after a later instruction authorizes implementation. These are implementation milestones, not newly invented official challenge-stage labels. Each includes relevant evidence/log updates; suggested commit messages are proposals, not recorded commits. A milestone is done only when its listed checks actually pass or an explicit limitation is accepted by the human reviewer. Do not advance through an unresolved security/correctness failure.

### M1 — Runnable foundation and visual shell

- **Tasks and dependencies:** depends on implementation authorization and known local Node/npm. Scaffold React/TypeScript/Vite into the existing documentation repository without overwriting docs. Add only core dependencies above, strict TypeScript, npm scripts, secret-safe .env.example/.gitignore and license notices. Build AppShell/SafetyBanner and approved CSS tokens/system type; no fabricated backend success states. Define single-path/query navigation and public environment validation.
- **Deliverables:** runnable shell, package/lock/config files, safety notice, CSS tokens, placeholder screen structure and clear missing-configuration state. Planned commands: `npm run dev`, `npm run typecheck`, `npm run build`.
- **Verification / definition of done:** clean dependency install and production build work on the recorded toolchain; keyboard focus/notice visible; no secrets in tracked files or bundle; selected dependency licenses recorded. Missing Supabase config explains setup rather than claiming dispatch works.
- **Suggested commit:** `chore: scaffold JeevaLink frontend and visual foundation`.
- **Human intervention:** none for code; H1 only if runtime installation/permissions are missing. Codex can complete the local shell independently.

### M2 — Schema, constraints and reproducible fixtures

- **Tasks and dependencies:** M1; H1 local database prerequisites. Create versioned migrations for the approved public/private tables, foreign keys, checks/indexes, duration fields, global transaction lock helper and deny-by-default grants/RLS. Initial migrations expose no writable browser endpoint. Generate fixed SQL for three fictional anchors and 500 donors, with the A/B/C distances/eligibility and ring boundary fixtures in design.md. Generate one private seed-restoration helper from the same payload used by seed.sql so reset does not diverge from initial seeding; it preserves user_id mappings. No extra seed tables or service. Seed restore is unavailable to browser callers.
- **Deliverables:** schema migrations; generator and deterministic SQL/helper; expected fixture metadata; plain SQL constraint assertions; seed tests. No hosted project application yet.
- **Verification / definition of done:** fresh disposable database rebuild/reseed succeeds; exactly 500 unique synthetic donors, eight groups and three fictional anchors; F1 qualifying sets are empty at 3 km, A/B at 5 km, A/B/C at 10 km. Re-running generator produces identical payload; invalid enums/units/coordinates and duplicate alert/wave/active-reservation inserts fail. RLS/grants fail closed before RPCs exist.
- **Suggested commit:** `feat: add constrained database schema and deterministic fixtures`.
- **Human intervention:** H1 runtime setup only; Codex writes/replays migrations and generates fixtures independently once available.

### M3 — Auth, roles and sanitized read boundary

- **Tasks and dependencies:** M2; local test Auth available. Implement Auth session handling/sign-in/sign-out, operator-provisioned profile roles and donor UUID mappings, private role helper, least-privilege grants/RLS and sanitized coordinator/inbox/settings reads. Generate public database types. Prepare a parameterized mapping SQL file/runbook with placeholders; never check in passwords or actual service keys. Use disposable local identities for security tests; hosted dashboard accounts are H1 work when deployment setup is authorized.
- **Deliverables:** protected routes/screens, public client configuration, typed read calls, mapping instructions and direct-token authorization tests. No client role switch, public signup or impersonation API.
- **Verification / definition of done:** coordinator sees own requests; donor sees own alerts only; anon/guessed IDs/role elevation/helper invocation/raw table access fail. Raw donor coordinates/restrictions never appear in payloads. Logout clears snapshots and polling. Secret keys absent from frontend environment/bundle. Role grants/function privileges checked directly, not only via UI.
- **Suggested commit:** `feat: enforce demo authentication and authorized data access`.
- **Human intervention:** no new approval for local test identities; H1 for external accounts/configuration. Codex completes code and local security checks independently.

### M4 — Transactional matching, lifecycle and manual clock

- **Tasks and dependencies:** M3. Implement approved SQL Haversine helper/canonical integer distance and stable UUID ordering. Implement create_request, respond, set_availability, screen, record_collection, request_action, reset_demo, advance_clock and process_due_now over shared private process_due helpers. Every mutation takes the same transaction lock before capturing time, settles expiry, checks ownership/generation/state and commits minimal audit with state. Preserve independent collected/active counts, unique reservation, create/retry keys and compare-and-set clock/reset. Implement all approved terminal/recovery behavior; no timer-based browser matching.
- **Deliverables:** ordered function/security migrations, typed API wrappers, manual fixture scenario and lifecycle/constraint tests. Reset reuses M2 seed helper and preserves all four account mappings.
- **Verification / definition of done:** SQL/API tests prove ring boundaries/ties/filters, no duplicate alert after retry/reopen, pause at two acceptances with zero collection, failed screening and withdrawal recovery, decline/offer expiry/commitment expiry/request expiry at equality, maximum-radius exhaustion, cancellation/terminal guards and partial collection retention. Manual double-click advances once; stale generation rejected. Full default logical-time sequence yields only A/B then C. No staff action succeeds with donor/anonymous token.
- **Suggested commit:** `feat: implement deterministic dispatch and request lifecycle`.
- **Human intervention:** none after local DB prerequisites; Codex implements and tests without external services or medical decisions.

### M5 — Unattended scheduling and race checks

- **Tasks and dependencies:** M4. Add private tick_live and idempotent setup SQL for exactly one named every-minute Cron job. Tick ignores manual mode, expires overdue records first, sends at most one next wave per late request and records only last successful execution. Return derived stalled status through approved read interface. Add real concurrent API tests and SQL state/audit assertions, with isolated temporary donor accounts/fixtures for cases not present in the default script.
- **Deliverables:** scheduler migration/setup SQL, monitoring fields/read result, regression tests for scheduler/manual interaction and conflicts. No external worker or monitoring system.
- **Verification / definition of done:** with all browsers closed, live request progresses 3->5->10 km in an active database; repeated job setup creates no duplicate jobs. Job retries/downtime do not burst missed waves or alert expired/cancelled requests. Ten concurrent acceptances produce accurate rows/counts and no collection; cancellation/dispatch, cross-request reservation, availability and reset races preserve invariants. Manual mode is unaffected by live ticks; last execution/stalled UI semantics match design.
- **Suggested commit:** `feat: add database-driven wave scheduling and concurrency checks`.
- **Human intervention:** none for local configuration when supported; H1 for hosted extension/job enablement and permissions. Hosted behavior must be verified before release, even if local checks pass.

### M6 — End-to-end coordinator and donor interface

- **Tasks and dependencies:** M5; M1 visual shell and M3 session/read boundary. Finish map-first coordinator dashboard/create/detail and single-column donor inbox/detail. Connect actual RPCs and five-second visible-tab polling with focus refresh/cleanup, safe write errors and stale-generation recovery. Render only facilities/rings/aggregate counts; add availability, response/staff controls, manual clock/reset confirmation, last execution/stalled strip and latest-20 activity. Apply approved palette, mobile spacing, accessible labels/status/focus and map/list failure handling.
- **Deliverables:** four functional screens and approved shared components; no extra admin/analytics screens. Add Playwright with one isolated-backend walkthrough plus targeted failure/role cases.
- **Verification / definition of done:** two browser contexts can sign in as coordinator and A/B/C in turn; complete logical-time scenario and separate simulated screening/collection. No third wave while paused; C reached on recovery; reset starts identical sequence. Check desktop/narrow viewport, keyboard, status contrast, 44 px touch targets, tile failure and failed writes. API/network data contains no private donor coordinates. Build/typecheck and focused browser checks pass.
- **Suggested commit:** `feat: complete map-first coordination and mobile donor workflows`.
- **Human intervention:** no routine UI decisions needed; reviewer checks the finished demo in H2. Hosted credentials are supplied privately through H1 if exercising hosted data.

### M7 — Integration acceptance and reproducibility evidence

- **Mandatory reproducibility task (M6 reviewer follow-up):** replace the machine-local Playwright skill/temporary harness dependency with a repository-owned, documented clean-checkout browser test setup. Preserve the real-session walkthrough and focused presentation checks; verify them without operator-specific paths or preinstalled skill packages. This is deferred work for M7, not started during M6 corrections.

- **Tasks and dependencies:** M6. Replay migrations/seed from scratch in an isolated database; execute the design.md test matrix and both screening-failure/withdrawal recovery variants. Run ten resets and 20 wave timings; verify local artifacts/notices and credential handling. Write concise setup/demo/test-result instructions and capture redacted evidence with commands, outputs and limitations.
- **Deliverables:** regression results, performance measurements and manual demo script; reproducible environment instructions; release checklist and screenshots/transcript references if actually captured.
- **Verification / definition of done:** all correctness/security gates pass, including SQL row/audit inspection and real API race tests. Ten resets keep donor ordering and outcomes; all 497 nonparticipants remain unalerted. Document p95 over 20 wave operations (target <=2 seconds, including conditions) and walkthrough/reset time (target <5 minutes); report failures honestly rather than adjusting results. No false implication that 500 accounts were provisioned or acceptance supplied blood. Fresh setup succeeds using only documented steps.
- **Suggested commit:** `test: verify JeevaLink workflows and reproducible demonstration`.
- **Human intervention:** H2 reviews actual results and visual/demo quality; Codex produces reviewable local artifacts first. External setup may remain blocked by H1, but local work continues without repeated questions.

### M8 — Release preparation, checks automation and authorized deployment

- **Tasks and dependencies:** M7 plus H1/H2 for hosted work. Prepare one GitHub Actions checks workflow: lockfile install, typecheck/build, Node fixture tests, disposable local Supabase SQL/API tests and focused Chromium walkthrough. Use local test keys only; no hosted migration/reset on push. Prepare static-host configuration and deployment instructions for a free host (GitHub Pages default if suitable), correct Vite base path and single-path navigation. Promote migrations deliberately to the designated synthetic demo project only after test replay; provision/maps accounts and enable Cron per runbook, then smoke-test hosted Auth/RLS/scheduler. Prepare a manual release action or documented upload; no automatic publishing until explicitly authorized.
- **Deliverables:** checks workflow, release configuration/runbook, runnable local release/build and environment template; live URL only if subsequently authorized and actually published. Package license notices and evidence references included.
- **Verification / definition of done:** clean-checkout CI/local checks pass with no logged secrets. Human confirms target project/repository/free-tier conditions and authorizes publication. When authorized, hosted static assets/Auth/roles/reset/default script and browser-closed Cron smoke checks pass; record real URL and commit. If publication is withheld, mark deployment pending rather than calling the hosted-release milestone complete; the local package can still be reviewed.
- **Suggested commit:** `chore: add reproducible checks and JeevaLink release instructions`.
- **Human intervention:** H2 external permissions, final approval/publish action and review. Codex prepares all configuration and validation possible before that approval; no domain purchase or paid plan is required.

## 5. Supabase migration, seed and integration sequence

M2 creates a deny-by-default schema, then immutable versioned migrations evolve it through M3 security/reads, M4 engine and M5 scheduler. Use monotonic timestamp filenames and small cohesive SQL transactions; do not rewrite a migration already applied to a shared project. Keep generated fixture SQL source/version traceable. Replay locally with the documented CLI reset/seed flow before applying the same migrations to a disposable hosted test target and then the synthetic demo target. A failure is fixed by a new migration; resetting shared hosted data is never a repair shortcut.

Initial seed can run without Auth users because donor user_id is nullable. H1 creates the four hosted users without invitations; the prepared mapping script binds their actual IDs to coordinator/A/B/C profiles after seeding. Do not generate fake auth.users rows by direct insert. Reset restores domain fixture fields without destroying these mappings/Auth records, removes prior request run state and changes generation. Test any bulk responses with isolated fixture mutations, restore afterward, and never alter the baseline seed to make a test pass.

Keep SQL boundary/invariant assertions in supabase/tests and independent-token API/race tests in tests/api.test.mjs. Direct SQL tests use psql with error-on-failure and roll back test mutations where possible; persistent/concurrency cases run only in a disposable local database. The test driver must require an explicit local/test target marker and reject the demo/release target. No application-only JWT mock can replace direct RLS/function privilege tests. Generated types and API contract changes travel with the migration that introduces them.

## 6. Planned verification and automation commands

These commands are intended future scripts, not checks executed in Stage 3. M1/M2 define their exact implementations and record real tool versions. Node/SQL checks cover business invariants; avoid adding tests that merely mirror CSS or component internals.

| Future command/check | Gate |
| --- | --- |
| `npm ci`, `npm run typecheck`, `npm run build` | M1 onward; fresh lockfile/toolchain and frontend production sanity. |
| `npm run seed:check`, `node --test tests/seed.test.mjs` | M2 onward; deterministic generation and eligibility metadata. |
| Supabase local migration reset/replay + `npm run test:db` | M2 onward; actual SQL invariants/grants, using psql and isolated fixtures. |
| `node --test tests/api.test.mjs` | M3 onward; direct Auth/RLS/RPC tests, expanded at M4/M5 for races. |
| `npx playwright test` | M6 onward; actual two-role/default-scenario and narrow-layout/failure flows. |
| Browser-closed live Cron check, ten resets, 20 timings | M5/M7; inspect database outputs, not just timer labels. |
| `git diff --check` and credential/artifact review | Every milestone; record only actual changes/commands/results and real commit hashes. |

CI uses disposable local services and controlled fixture setup, never the public demo. Scheduled database dispatch is the one runtime automation; no recurring external review/notification or hidden background responder is added. Keep manual-clock tests deterministic and live scheduler smoke checks separate from them. Screenshots/browser state/log uploads are redacted or excluded if they could reveal credentials; publish evidence only after review.

## 7. Grouped human actions and independent work

Do not interrupt for each package/component/RPC. Codex proceeds through authorized local work, prepares exact scripts/configuration/checklists, and collects a single list of missing external prerequisites. These future actions are not requested or performed during Stage 3.

| Batch | Human actions | Codex preparation and work that can continue |
| --- | --- | --- |
| **H1 — Setup once** | Confirm/enable local Node, Docker and psql availability if missing. For hosted validation, create/resume free Supabase project(s), identify test/demo targets, verify current free quotas/Cron support, disable signup, set Auth site URL, create coordinator/A/B/C without email and store credentials privately. Provide project URL/publishable key; authorize migration/job/account-mapping operations on named synthetic targets when ready. Enable Cron through dashboard if account privileges require it. | Scaffold app, write/replay local migrations, seed and tests, prepare .env.example/mapping/Cron SQL and a complete setup runbook. Do not ask for service-role keys in chat; use ignored local secret configuration/host UI. If Docker cannot run, prepare all artifacts then request one disposable hosted test environment; do not substitute browser-only storage or redesign. |
| **H2 — Review and release once** | Review actual demo/test evidence, approve implementation, confirm repository/host permissions and the intended release target, set deployment environment/Auth URL as needed, authorize push/publication and exercise the presentation. Confirm any organizer-specific submission rules and lifecycle labels. | Produce reviewable build, screenshots if captured, test results, notices, CI/static-host config and release checklist first. After explicit authorization, apply/publish only the prepared changes and verify the real hosted result. No automatic paid upgrade or purchase. |

The operator may delegate configuration later; once authorized, Codex can execute supported setup steps without asking again. Preserve credentials/private account details outside documentation. Human review and deployment authorization are distinct from permission for local reversible implementation.

## 8. Stage 3 completion and remaining concerns

Stage 3 is complete when this plan covers scope, structure, dependencies, ordered milestones/DoD, migration/seed/security/workflow/UI work, checks, automation and grouped human actions; AGENTS.md points to the approved baseline and states development conventions; and the evidence log records approval, operator-confirmed settings and actual Git status. This does not authorize M1 or a later lifecycle stage.

Remaining implementation risks are already in the approved design: actual runtime/Cron/free-tier setup is unverified; shared demo reset/global serialization needs measured checks; precise accessibility and performance need a running app; and no clinical validation is implied. Organizer stage/reuse/submission rules require human confirmation before submission, not a new application feature. Do not drop essential correctness/security checks to compensate for setup time; defer publication or report a limitation if those gates cannot pass.
