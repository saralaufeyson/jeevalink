# JeevaLink — release-readiness review

**Current assessment: R1–R4 corrected; focused local verification passed (2026-12-20).** Human accepted R1–R4 and closed Review. R7 packaging/documentation is addressed in Document; R5 and R6 remain Ship gates. Hosted release is not yet verified or authorized. The original review found three Medium defects and one Low defect, with no Critical/High defect confirmed. M7/Test approval and its historical results are preserved.

Reviewed baseline: `0eb8f3f17a404320d4fbba71a5b784444ea29c45` (`test: verify JeevaLink workflows and reproducible demonstration`). Review started 2026-12-13 and resumed/completed 2026-12-20. Working tree was clean before documentation changes. Feature scope remains frozen.

## Scope and method

Read AGENTS, approved design, relevant implementation-plan sections, test report and latest evidence. Inspected actual React hooks/screens/components, typed APIs, configuration, all migration/function definitions, constraints/RLS/grants, scheduler setup, seed restoration/generator, account mapping and disposable test tooling. Inspected relevant existing authorization/lifecycle/race/browser assertions instead of rerunning M7.

Used the code-review skill's checklist, primary-agent source inspection and two completed independent reviews: backend/security and frontend. Three initial reviewer attempts were interrupted; their incomplete work is not counted as completed independent coverage. The frontend reviewer used the Playwright skill with repository-owned Playwright/Chromium for narrowly scoped API fixtures. No dedicated automated security scanner or built-in `/review` command was used.

Severity expresses impact; blocking status separately reflects the approved prototype requirements. Findings are source-confirmed unless an additional fixture reproduction is stated.

## Findings at the reviewed baseline

The descriptions and blocking statuses below record the original findings. All four are now corrected as detailed in the correction record at the end.

### R1 — Medium: raw activity reads reveal a private restriction reason

**Location:** `supabase/migrations/20261212000100_authorized_reads.sql:9` and `:19`; producer at `supabase/migrations/20261212000200_lifecycle.sql:138`.

Authenticated coordinators can SELECT every column of their own request's `audit_events`. If an operator restricts an already-alerted donor, processing writes `details.reason = restricted` and its `alert_id`. The owner can directly read `audit_events?select=details` and associate that alert with the alias returned by the sanitized snapshot. Omitting details from the snapshot does not protect the separately readable table. Coordinates remain private, but the explicit restriction-privacy boundary is breached.

**Minimal correction, subject to approval:** add a migration revoking raw audit-table SELECT, or grant only safe columns; retain the existing sanitized snapshot. Update direct-read regressions to verify that restriction values cannot be obtained. Do not rewrite applied migrations. Existing `tests/auth.test.mjs:76` reads only audit IDs and misses this path.

**Evidence:** independently verified grant, RLS and producer data flow; no new database execution. **Release blocking: yes**, approved privacy contract.

### R2 — Medium: refresh failure discards an ambiguous creation retry key

**Location:** `src/components/RequestForm.tsx:13`, `src/hooks/useSnapshot.ts:25`, `src/App.tsx:20`.

The pending creation payload/key exists only in a form ref. After a lost write confirmation, a failed follow-up read clears the snapshot and unmounts that form. Recovery mounts a fresh form and produces a new key. If the first write committed, retrying the intended request can create another request: the database correctly deduplicates only the original key (`supabase/migrations/20261212000200_lifecycle.sql:176`). The existing lost-confirmation browser test assumes subsequent reads succeed.

**Minimal correction, subject to approval:** retain the pending payload/key outside the subtree discarded on transient read errors, scoped to user and generation; clear it on confirmed completion, logout or reset. Keep protected actions unavailable during unresolved reads. Add a lost-confirmation plus failed-refresh regression.

**Evidence:** isolated Chromium fixture observed different `p_create_key` values before/after recovery. No actual database commit was simulated as a real integration result; duplicate creation is the consequence of the inspected SQL contract. **Release blocking: yes**, retry correctness.

### R3 — Medium: consecutive availability changes can undo opt-out

**Location:** `src/screens/Donor.tsx:9`, `src/hooks/useActions.ts:21`.

Each checkbox submits both flags, copying the other flag from the last snapshot. Controls unlock after the write response, before the authoritative refresh completes. Starting at `(available=true, opted_in=true)`, opt out, then turn availability off during a delayed refresh. The submitted pairs are `(true,false)` followed by `(false,true)`: the second action silently reverses opt-out. A later availability change can make the donor matchable again.

**Minimal correction, subject to approval:** keep these controls disabled until the successful write is reconciled with a fresh inbox, or carry forward the confirmed submitted pair while awaiting that read. Preserve confirmed-state rendering and the existing RPC contract. Add a consecutive-toggle test with a delayed inbox response.

**Evidence:** isolated Chromium fixture reproduced the two payloads with a 1,500 ms delayed read. No new real-session/database result claimed. **Release blocking: yes**, explicit opt-out must survive unrelated changes.

### R4 — Low: unchanged polling destroys map interaction state

**Location:** `src/components/RadiusMap.tsx:26` and `:42`.

Every coordinator poll supplies a new facilities array. The effect clears and recreates every marker even when facility values are unchanged. A normal five-second poll closes an open popup and removes keyboard focus from its marker. This also does unnecessary layer work.

**Minimal correction, subject to approval:** preserve existing layers for unchanged facility values; update only when relevant facility data, selection or wave changes. Verify popup and marker focus survive an unchanged poll.

**Evidence:** isolated Chromium fixture observed both popup closure and focus loss. **Release blocking: no**; recommended targeted accessibility/usability correction.

## Potential risks and pending release gates

These are separate from the four confirmed defects and do not justify expanding the architecture.

| ID / severity | Reference | Impact and minimal action | Release-blocking status |
| --- | --- | --- | --- |
| R5 / Medium, conditional risk | `supabase/migrations/20261212000200_lifecycle.sql:338`; `src/components/DemoClockPanel.tsx:20` | Every provisioned coordinator can reset the entire enabled shared demo. This is the approved trusted-workspace design, not an ownership bypass. Publishing coordinator credentials would let visitors erase/interfere with other runs; UI confirmation is not an API permission boundary. Keep coordinator access privately operator/judge-controlled and use only a dedicated synthetic project. | Blocks unrestricted public coordinator access; does not block the approved supervised demo. |
| R6 / Informational, unverified hosting gate | `supabase/config.jsonc:7` and `:34`; `supabase/scheduler.sql:10` | Local-only schema exposure/signup settings and observed local Cron success do not verify a hosted project. During an authorized release stage, verify hosted signup/anonymous access disabled, only intended schemas exposed, migration owner/grants, public browser key, separate named Cron setup, heartbeat and actual browser-closed progression. Free-project availability remains a limitation. | Hosted release pending these checks; no confirmed hosted incompatibility. No hosted action authorized or performed here. |
| R7 / Informational, pending packaging task | `vite.config.ts:4`; `scripts/generate-notices.mjs:23`; `README.md:58` | Root third-party notices exist, but inspected `dist/` contains assets, favicon and HTML only. Package notices with the eventual distributed release. Refresh stale M1 notice-generator introductory text and M6 external-harness instructions when the Document/release work is authorized; repository-owned M7 commands are already available. | Notice inclusion is a distribution gate; documentation cleanup is nonblocking for local review. This is planned release work, not a new feature. |

Platform references checked on 2026-12-20: Supabase documents explicit definer ownership checks, empty search paths and narrow grants in its [function guidance](https://supabase.com/docs/guides/database/functions); named jobs and SQL function scheduling in [Cron quickstart](https://supabase.com/docs/guides/cron/quickstart); signup controls in [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration). Its [production checklist](https://supabase.com/docs/guides/deployment/going-into-prod) notes that low-activity Free projects may pause. These support the setup gates, not a claim of verified hosted behavior.

## Controls observed and verification performed

- **Security:** database profile roles rather than editable user metadata; own-row RLS; no browser table writes; explicit RPC role/ownership/generation checks; empty definer search paths and schema-qualified domain relations; private helper EXECUTE revoked. R1 is the identified exception to the sanitized read boundary.
- **Privacy/medical safety:** fictional aliases/fixtures and facilities, no patient/contact collection; donor coordinates stay in private tables and maps receive facility coordinates only. Acceptance, screening and collection use separate fields and guarded operations. Persistent simulation notices and revised status wording remain present.
- **Backend:** shared transaction lock, canonical integer Haversine and stable matching order, ordinary eligibility predicates, unique alert/reservation constraints, expiry settlement, idempotent key/result handling, aggregate collection limits, one-next-wave live processing, manual-mode Cron isolation and generation-rotating mapping-preserving reset. No additional defect was confirmed in these inspected paths.
- **Frontend:** polling/listener/request cleanup and immediate protected-subtree removal on logout; no client matching engine; loading/empty/error paths, labelled controls, textual statuses, responsive CSS and bounded focusable timeline. R2–R4 identify gaps beyond existing passing UI assertions.
- **Current dependency audit:** `npm.cmd audit --json` exited 0; zero known advisories across all reported severities. No dependency changed. This is registry advisory coverage, not proof that dependencies are vulnerability-free.
- **License inventory:** read-only Node comparison of installed manifests, lockfile and notice headings found 41 installed packages, no version mismatch and no missing notice headings. Declared licenses: MIT 30, Apache-2.0 5, BSD-2-Clause 1, MPL-2.0 2, ISC 1, BSD-3-Clause 1, 0BSD 1. This checks inventory, not a legal certification.
- **Credential/public-repository check:** read-only `git rev-list --objects --all` / `git cat-file` scan covered 10 reachable commits, 163 text blobs and seven existing build text assets. No high-signal private-key, secret-key, GitHub-token, JWT or credential-URL matches; no tracked environment/credential filenames beyond the empty template. Five literal-assignment matches were inspected and were deliberately invalid passwords or nonfunctional presentation tokens. Visually inspected all 17 current PNG evidence files; no visible credentials found. Ignored operator secrets were not printed.
- **Focused browser verification:** inline Node/Playwright harness, loopback Vite `5198`, intercepted fictional API `59998`, tile requests blocked; captured exit 0 confirming R2–R4. Browser/server closed in cleanup. Fixture tests do not replace M7's separately recorded real-session results. One earlier attempt had no captured completion result and is not credited.

## Initial review limits and decision

No full M7 rerun, new database/auth/concurrency execution, hosted configuration, deployment, container-image vulnerability scan, formal accessibility audit or cross-browser certification was performed. Credential scanning was heuristic and limited to reachable text history/current build plus current screenshots; it does not certify unreferenced objects, previous binary versions or external release assets. Existing [M7 results](test-report.md) retain their original environment and scope.

Approve minimal corrections for R1–R3 before release acceptance; decide whether to include R4 at the same time. Reverify the affected direct-read and frontend failure paths after approved fixes. Preserve M7's successful broader evidence; do not claim complete security or release readiness from it alone. Review report complete; fixes and later lifecycle stages await human authorization.


## Approved correction record — 2026-12-20

Human approved minimal R1–R4 fixes; no unrelated refactor, dependency or feature was introduced. Implementation started from `faa209ba61110d5da6a75b8cf39377e1daf3b30e` (the committed Review report). Existing migrations were preserved.

| Finding | Correction | Focused regression and actual result |
| --- | --- | --- |
| R1 — resolved locally | New `supabase/migrations/20261220000100_private_audit.sql` revokes direct audit SELECT. Existing owner-authorized sanitized RPC remains unchanged. | `003_read_security.sql` checks audit/table-column grants. `tests/auth.test.mjs` creates a real restriction event through the processor, asserts it exists in the database, denies raw reads for coordinator/donor/other/unprovisioned/anonymous sessions and verifies safe owner activity still returns. **Passed.** |
| R2 — resolved locally | Pending creation payload/key moved to the authenticated Workspace ref, above transient read-error unmounts; form values restore from it. Confirmed completion clears it; logout removes Workspace; new generation clears old attempts. | `tests/browser.cjs` lets a real create commit, drops its confirmation and fails the following settings read, then recovers/retries. Exact payload/key equality and exactly one actual request asserted. **Passed.** |
| R3 — resolved locally | `useActions` retains the mutation lock until `useSnapshot` finishes authoritative reconciliation. If focus replaces the read, its promise waits for the replacement. Visible five-second polling and unmount cleanup remain; explicit post-write reads can complete while hidden. | Browser holds the real post-opt-out inbox read, replaces it with focus refresh and checks controls stay disabled. After release, changing availability submits `(false,false)`, preserving opt-out; actual rendered values agree. **Passed.** |
| R4 — resolved locally | Map layers compare facility/selection/wave values before clearing/recreating markers; unchanged polls retain DOM and popup/focus state. | Browser observes a real facilities poll, checks the original marker remains connected, focused and its popup remains visible. **Passed.** |

**Executed commands:** `node --check tests/browser.cjs`, `node --check tests/auth.test.mjs`, `npm.cmd run typecheck`, `npm.cmd run test:ui -- --confirm-disposable`, then `npm.cmd run build` (includes strict app/node typecheck). All exited **0**. `git diff --check` also passed.

The UI command used isolated project `jeevalink_m6_test_18b0536fdc63`, pinned CLI 3.5.0 and existing local Docker/Playwright tooling. It replayed current migrations/seed and passed schema/fixture constraints, least-privilege SQL checks, independent real Auth/API authorization, the new regressions and the existing complete browser fulfilment/reset flow, failed writes, decline/withdrawal, stale generation, polling/logout cleanup, desktop/mobile controls and map failure checks. These are **real local sessions**, with deliberate network interception for failure cases. No fixture-only result substitutes for these checks. No assertion failure or mandatory skip occurred in this correction run.

Final build: **83 modules**, entry **461.47 kB / 132.60 kB gzip**, no build warning. The runner removed its own stack; subsequent inspection found no matching containers and no `m6-browser-input.local.json`. Existing screenshots were regenerated only under ignored `test-results/screenshots/integration/`; historical evidence images were not replaced.

**Remaining limits:** pending request data is in-memory within the authenticated workspace, not a durable draft across full page reload/browser closure. Verification remains local Chromium; no new exhaustive M7, unattended-Cron/race benchmark, hosted, clinical or formal accessibility certification is claimed. SQL lifecycle/scheduler business logic is unchanged. R5–R7 remain pending exactly as above. No deployment or later lifecycle stage started. Human acceptance of these corrections is the next decision.

## Document-stage R7 resolution (2026-12-20)

The operator approved the R1–R4 corrections and closed Review. The build now copies the versioned third-party notice inventory to dist/THIRD_PARTY_NOTICES.md after Vite succeeds; the generator's M1-only wording and the README's historical external-harness instructions were removed. The local setup pages now point to the current acceptance path while retaining milestone history. See the Document session record for actual build, notice-integrity and link-check results. This resolves R7 for a local release artifact; distribution of the notices on a future hosted site remains a Ship checklist item. R5 shared-reset access and R6 hosted configuration/behavior remain unverified release gates.

## Ship-stage hosted evidence (in progress, 2026-12-20)

The dedicated synthetic Supabase project accepted all six reviewed migrations and the deterministic seed. A minimal hosted config push restricted Data API exposure to public and disabled signup; a subsequent config diff showed no declared drift. Hosted SQL observed 500 donors, three facilities, six migration rows, eight RLS-enabled tables, no authenticated private-schema/audit/tick grants, and the expected 0/A+B/A+B+C distance rings. The named Cron job is active and logged successful runs, but the project remains in Manual mode pending accounts, so unattended **wave progression** is still unverified. Operator-created demo accounts, hosted Auth/API role tests, Vercel deployment, browser workflow/reset and notice URL checks remain required. The R5 shared-reset access restriction still applies. No hosted release approval is claimed. The API-key listing was rejected by automatic approval review because it might expose credentials in output; no key was retrieved or logged.

Vercel CLI authentication and a separate Hobby-plan JeevaLink project are now confirmed, with Vite build settings and the public backend URL configured. The Production publishable key and demo Auth accounts are still absent; no Vercel deployment, hosted browser verification or R6 closure is claimed. The Vercel-generated local configuration and environment file are Git-ignored.

## Ship verification update (20 December 2026)

R7 distribution is now verified: the Vercel production URL served `THIRD_PARTY_NOTICES.md` with HTTP 200 and byte-identical content to the deployed notice file. R6's principal hosted gates were exercised in the dedicated synthetic Supabase Free project: six migrations and seed applied; public-only API exposure, signup disabled, narrow grants/RLS and a hosted Auth site URL were inspected; four real private Auth sessions signed in; the manual O-negative two-unit workflow fulfilled and reset; one named Cron job advanced a separate Live request from 3 to 5 to 10 km after the browser closed. The frontend is live at https://jeevalink-eight.vercel.app on Vercel Hobby. The [deployment checklist](deployment-checklist.md) and [Ship screenshots](evidence/ship/README.md) contain exact evidence.

R5 remains a controlled access risk: any provisioned coordinator can reset the shared synthetic demo, so credentials must stay private and use should be supervised. R6 is sufficiently verified for this supervised hackathon demo, but direct hosted negative API calls for public signup/anonymous sign-in and independent user-token guessed-ID/unauthorized mutation attempts were not performed. SQL grants/RLS and separate route sessions were inspected; they do not substitute for those probes. No clinical readiness, full security audit, cross-browser coverage or formal accessibility certification is claimed. The earlier paragraphs in this report are chronological Review/early Ship evidence and are superseded by this update where they describe pending hosted work.
