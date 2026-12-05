# JeevaLink — Stage 2: Design

Date: 5 December 2026. Status: Stage 2 reviewed and **conditionally approved**, with the reviewer refinements below incorporated as design proposals; not implemented or tested. Stage 1 remains conditionally approved. Clinical sign-off has not been supplied. Inputs: [requirements](requirements.md), [Stage 1 findings](understand.md), [session evidence](evidence/session-log.md).

All behavior and timings below are design decisions, not observed product behavior. “Uber-style” means visible proximity-based coordination and response tracking; it promises neither transport, arrival times nor blood availability. Stage 2 stops at documentation.

## 1. Minimal architecture and alternatives

```mermaid
flowchart LR
  C[Coordinator browser] --> UI[React + TypeScript + Vite static app]
  D[Donor browser] --> UI
  UI --> AUTH[Supabase Auth]
  UI --> API[Supabase Data API and narrow RPCs]
  API --> DB[(Postgres: state, RLS, transactional functions)]
  CRON[Supabase Cron: once per minute] --> TICK[Private database tick]
  TICK --> DB
  UI --> MAP[Leaflet: facility and radius rings]
  MAP --> OSM[OSM tiles with attribution]
```

One app, one database, one scheduled job. Supabase JS is the only network client needed beyond Leaflet's tiles. Plain React state, CSS and small components suffice; no global state framework, custom API server, queue, Edge Function, microservice, AI or messaging provider. Browser refresh/poll every five seconds while visible; refetch on focus and after writes. Polling only reads. Database functions own matching and state transitions. Simulated notifications are database alert rows shown in the donor inbox.

| Choice | Selected approach and reason | Alternative deferred |
| --- | --- | --- |
| App | Requested React/TypeScript/Vite; static hosting and a small shared component set. | Full-stack framework adds server/deployment work with no required benefit. |
| State/backend | Supabase Auth + Postgres + Data API/RPC. | Browser-only storage is simpler but cannot enforce roles, shared concurrency or unattended progression. |
| Scheduling | One native Cron SQL job calls a private tick every minute. | Browser timers fail when closed; an external worker/Edge Function adds secrets, network calls and another runtime. |
| Updates | Five-second polling of small authorized snapshots. | Realtime is optional later; adds subscription and reconnect behavior without changing correctness. |
| Geography | One SQL Haversine helper scanning 500 rows; no PostGIS dependency. | Spatial indexing/routing is unnecessary at this scale; straight-line distance is explicitly not travel time. |
| Concurrency | One transaction-scoped advisory lock for all demo mutations. | Per-request locks scale better but complicate cross-request donor reservations, availability changes and reset. Global serialization is acceptable for a small shared demo; measure contention. |
| Facilities | Three explicitly fictional Bengaluru-area demo anchors to start. | Optional OSM snapshot later requires provenance/attribution checks; it is not needed for a convincing coordination flow. |

**Verified platform basis:** [Supabase Cron](https://supabase.com/docs/guides/cron) uses pg_cron and can execute database functions; [functions](https://supabase.com/docs/guides/database/functions) can be invoked by RPC. [Postgres advisory transaction locks](https://www.postgresql.org/docs/current/explicit-locking.html) release at transaction end but only protect code paths that use them. Use the Postgres version provisioned by Supabase; no dependency on the current documentation's version number is intended.

**Free-tier limitation:** [Supabase pricing](https://supabase.com/pricing) lists a free plan and inactivity pausing after one week as checked today. Confirm Cron enablement and current quotas on the actual project during setup. This design adds no paid service but guarantees no uptime: Cron cannot progress a paused/unavailable database. Show last successful execution and stalled status, resume before judging, and retain manual mode. Tile outages do not block the workflow.

## 2. Data model and constraints

Entity IDs are UUIDs except singleton settings; all business times are UTC timestamptz. Required fields are NOT NULL unless marked optional. Use text plus CHECK constraints for small enums. No patient, phone, address, free-text diagnosis or real GPS fields. One shared demo workspace with trusted coordinators; no organization/tenant hierarchy.

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : identifies
  PROFILES o|--o| DONORS : optional_owner
  FACILITIES ||--o{ REQUESTS : destination
  PROFILES ||--o{ REQUESTS : creates
  REQUESTS ||--o{ WAVES : expands
  WAVES ||--o{ ALERTS : originates
  DONORS ||--o{ ALERTS : receives
  REQUESTS ||--o{ AUDIT_EVENTS : records
```

| Table | Fields and constraints |
| --- | --- |
| `profiles` | `user_id` PK/FK auth.users; `role` coordinator/donor. Provisioned by operator, never editable by browser. |
| `facilities` | `id` PK, `label`, `lat`, `lon`, `source` fictional/OSM; optional `osm_id`, `retrieved_at`, `source_url` for future OSM imports. Coordinate range checks. UI labels fictional or unverified/non-participating as appropriate. Immutable during a demo run. |
| `donors` (private schema) | `id` PK, `alias` unique (`Demo Donor 001`), optional `user_id` unique/FK profiles, `blood_group`, `lat`, `lon`, `opted_in`, `available`, `restricted` booleans, `synthetic` CHECK true. Blood group limited to A+/A-/B+/B-/AB+/AB-/O+/O-. Nullable coordinates allowed only as deliberate invalid-data fixtures; range-check non-null values and exclude missing pairs. No contact data. |
| `demo_settings` (private singleton) | `id=1`, `mode` live/manual, `logical_now`, `generation` UUID, `last_successful_execution_at` optional (wall time). Mode changes only through reset when no old run survives. |
| `requests` | `id` PK, `created_by` FK profiles, `facility_id` FK, `blood_group`, `component` CHECK red_cells, `units_required` integer 1..10, `response_target` integer 1..10 (independent), `urgency` urgent/standard (display only), `status` searching/paused/exhausted/cancelled/expired/fulfilled, `current_wave` integer 1..3, optional `next_wave_at`, `created_at`, `expires_at`, `updated_at`, `generation`, `create_key` unique. `expires_at > created_at`; next wave only for searching and index <3. Inputs are fixed after creation. |
| `waves` | `id` PK, `request_id` FK, `wave_index` 1..3, `radius_m` constrained to 3000/5000/10000 for its index, `sent_at`; UNIQUE(request_id, wave_index). Creation and initial wave are one transaction. Reopening reuses the current wave. |
| `alerts` | `id` PK, `request_id`, `wave_id`, `donor_id` FKs; UNIQUE(request_id, donor_id). Composite FK `(wave_id,request_id)` references matching unique wave columns to prevent cross-request linkage. `distance_m` integer >=0, `sent_at`, `offer_expires_at`; `response` pending/accepted/declined/expired/withdrawn/closed; optional `responded_at`, `commitment_expires_at`; `screening` not_recorded/passed/failed; `collected_units` integer default 0, >=0. `closed_reason` optional enum for terminal request/donor unavailable. |
| `audit_events` | `id` PK, optional `request_id` FK (null only for reset summary), optional `actor_user_id` FK, `actor_kind` coordinator/donor/system, enum `event_type`, `business_at`, `wall_at`, small allowlisted JSON details (wave/count/status/reason IDs only), `generation`. Append-only through functions. No secrets/coordinates/raw clinical text. |

Indexes: requests(status,next_wave_at), requests(expires_at), alerts(donor_id,response), alerts(request_id), audit_events(request_id,business_at,id). At 500 donors, skip geographic indexes. Use a partial UNIQUE(donor_id) where response=accepted AND collected_units=0 AND screening<>failed: one active uncollected commitment per donor across requests. Availability update and acceptance use the same lock as dispatch. Reset deletes domain rows in FK-safe order; ordinary operations never delete audit history.

Row checks forbid screening results on never-accepted pending/declined/closed offers. Withdrawn/expired offers may retain historical screening. Collected_units>0 requires accepted response, passed screening and a commitment timestamp. Only accepted/uncollected/nonfailed rows have active commitments. Withdrawal/expiry is forbidden after collection. Cross-row limits (sum collected <= units_required), coordinator ownership, time/state checks and transitions are enforced by the RPCs under the lock, not claimed as simple CHECK constraints. Browser table writes are revoked. Treat migrations/privileged SQL as trusted administration; constraints still defend basic integrity.

**Straightforward reservation rule:** one donor can have one accepted, uncollected, nonfailed commitment across requests. The existing partial unique index is the backstop; the shared transaction lock, due-expiry settlement and ownership/state checks handle the operation atomically. Acceptance closes the donor's other pending offers in that transaction; withdrawal, screening failure, expiry or terminal closure releases the commitment. No separate reservation table/service, waiting list, reservation UI or automatic transfer between requests. A rejected conflicting acceptance returns a clear “already committed” result; a released donor is considered only by the normal next scan of a request that has never alerted them.

**Minimal activity timeline:** keep the existing append-only audit table for request creation, wave dispatch (one summary with radius/count, not one event per alerted donor), donor response/withdrawal, screening result, collection and request status change/closure; reset records one run summary. Show the latest 20 entries with time and a short action label on request detail. Retain older rows for verification but add no search, export, actor drill-down, analytics or general event-processing framework. Polls, tick heartbeats and countdown updates do not create activity entries. Failed authorization is a rejected operation, not an audit row containing sensitive input.

Counts are derived from alerts, not duplicated mutable counters. `collected_total=sum(collected_units)`; `active=count(accepted, uncollected, screening not failed, commitment not expired)`; `collected_donors=count(collected_units>0)`. While collected_total < units_required, `needed=max(1,response_target-collected_donors)`. Pause if active >= needed; otherwise search/recover. This avoids calling acceptances “units” and resumes recruitment when every prior volunteer has completed collection but units remain unmet. Accepted extras are shown separately; no automatic screening/collection or inferred yield.

## 3. Clock, scheduling and deterministic matching

Proposed demo defaults: wave spacing 60 seconds; unanswered offer TTL 180 seconds; accepted commitment TTL 10 minutes; request TTL 30 minutes. These are configurable demo parameters in setup, not clinical recommendations; copy their values into the request at creation to avoid mid-run changes. The schema includes those four positive duration fields on requests in addition to the fields listed above. Clamp offer/commitment deadlines to the request deadline.

**Authoritative time:** live mode uses database wall time sampled after acquiring the lock. Manual mode uses persisted logical_now. Both call the same `process_due(now)` helper. Every user mutation also settles due expirations before checking its own action; overdue data cannot be accepted merely because Cron ran late. Never use a client timestamp as an action deadline.

**Scheduler:** one named pg_cron job, every minute, executes private `tick_live()`. It takes the demo lock, skips manual mode, processes all due requests in stable ID order, then records last_successful_execution_at atomically. Duplicate invocations safely find already-created waves. Failure rolls back that tick and is visible in cron.job_run_details; next run retries. Scheduler monitoring is limited to last successful execution and a derived stalled status: in live mode, stalled if no successful execution is recorded or wall time is more than two minutes after the last success; in manual mode, stalled is not applicable because Cron is intentionally skipped. Reset clears the last-success value. Use built-in Cron run details only for operator troubleshooting; add no monitoring tables, charts, alerts or scheduler screen. No background network calls or service key is needed. A request's creation sends the first wave immediately; subsequent live waves may be up to a scheduler interval late.

After downtime, expire overdue offers/commitments/requests first. For each searching request, send **at most one** next wave, setting its next deadline relative to actual processing time; do not burst all missed waves at once. If request deadline already passed, send none. At 10 km, mark exhausted only when no pending unexpired offers and active < needed, preserving accepted volunteers for staff actions. No next-wave timestamp exists at wave three.

**Manual demo clock:** coordinator reset selects manual mode and fixed epoch (2026-01-01T00:00:00Z). “Advance 60 seconds” changes logical_now under the same lock and processes each due event boundary chronologically until the new time (bounded to at most 60 seconds per click). Calls with the same expected logical_now are compare-and-set: only one concurrent click succeeds; a retried call cannot advance twice. Cron ignores manual mode. Show mode/time prominently; no mode switch mid-request. A live “process due now” button may run the same helper without altering time if Cron is delayed; it is a fallback, not the automatic scheduler.

**Matching procedure (design pseudocode, not implementation):**

1. Acquire the single transaction advisory lock; capture authoritative now. Settle expirations and recompute state. Stop for cancelled/expired/fulfilled, or paused with adequate active commitments.
2. For a wave, scan opted-in, available, unrestricted donors with exact requested ABO/Rh equality, valid coordinates and no active commitment elsewhere. Exclude any prior alert for this request, regardless of its response. Recheck all predicates inside this transaction.
3. Calculate Haversine distance with earth radius 6,371,000 m; clamp its intermediate value to [0,1]. Canonical distance is nearest whole metre (half up); inclusion is canonical distance <= radius_m, and sorting is distance_m then donor UUID. This defines a documented <=0.5 m rounding tolerance at ring edges; do not compare differently rounded UI values.
4. Insert one alert per eligible donor in sorted order, with wave linkage and expiration. Notify all eligible donors within the current cumulative radius; no additional wave-size cap. Unique request/donor key makes retry safe. An empty wave still creates a wave record and schedules the next one.
5. On deadline, create the next wave (5 then 10 km), rerun the cumulative-radius scan and deduplicate. Previously unavailable donors can now qualify if never alerted. Already alerted donors are never re-alerted, including declines, expiry and screening failure.
6. Acceptance, withdrawal, expiry, screening and collection recompute active/collected counts in the same transaction. Pausing clears next_wave_at but leaves pending offers valid until their original deadline. A late valid acceptance while paused is allowed as an extra volunteer and never resumes expansion.
7. When a previously adequate commitment count becomes insufficient, rescan the **current** radius immediately for never-alerted candidates; reuse the current wave. If wave <3, resume searching and schedule expansion now+60 seconds. At wave three, stay searching while offers remain pending; otherwise exhausted. A periodic recompute must not reset an existing next_wave_at or repeatedly rescan an unchanged searching request. No automatic rescan loop after exhaustion; coordinator “reopen” can rescan if availability changes. The hard request deadline always wins.

Small shared-demo serialization intentionally trades throughput for straightforward correctness. Every mutation, tick, availability change and reset must acquire the same transaction lock first; use ordinary READ COMMITTED statements after lock acquisition. Set a short lock timeout and return a retryable busy error; never wait indefinitely. Constraint failure rolls back state and audit together. No lock held across a browser/network call.

## 4. Lifecycle and workflows

```mermaid
stateDiagram-v2
  [*] --> searching: create and send 3 km wave
  searching --> paused: enough active commitments
  paused --> searching: lost commitment or more units needed
  searching --> exhausted: 10 km and no pending offers, insufficient commitments
  exhausted --> searching: coordinator reopen before deadline
  exhausted --> paused: sufficient commitments on recompute
  searching --> fulfilled: staff records required collected total
  paused --> fulfilled: staff records required collected total
  exhausted --> fulfilled: staff records required collected total
  searching --> cancelled: coordinator cancels
  paused --> cancelled: coordinator cancels
  exhausted --> cancelled: coordinator cancels
  searching --> expired: request deadline
  paused --> expired: request deadline
  exhausted --> expired: request deadline
```

Terminal states cancelled/expired/fulfilled cannot reopen; create a new request if necessary. Expired/exhausted mean different things: exhausted has no further automatic recruitment radius, but staff can still act on valid accepted volunteers before the deadline. Retain partial collection totals after cancellation/expiry; never relabel them as zero or completed demand. Terminal transitions set pending offers to closed. Active accepted/uncollected commitments become withdrawn for cancellation/fulfillment or expired for request expiry, with the terminal reason recorded; this releases reservations while preserving historical screening. Already failed, collected or otherwise finished participation stays historical. Staff cannot change collection after terminal closure.

| Event | Guard and result |
| --- | --- |
| Accept | Caller owns pending, unexpired offer; request searching/paused/exhausted and not past deadline; donor still available/opted-in/unrestricted; no active commitment elsewhere. Set accepted and commitment deadline; close this donor's other pending offers with reason reserved_elsewhere. Recompute this request and any other affected request. |
| Decline / offer expiry | Pending -> declined by donor or expired by clock. Never becomes accepted later; no repeat alert. May cause final exhaustion. |
| Withdraw | Owner may change accepted/uncollected/nonfailed -> withdrawn before terminal request. Staff-passed screening does not prevent withdrawal; historical screening retained. Recompute and reopen recruitment as needed. |
| Commitment expiry | Accepted/uncollected/nonfailed -> expired at deadline; no silent extension. Release reservation and recompute. Collected rows never expire. |
| Unavailable / opt-out | Donor setting false closes own pending offers and withdraws own active commitment under the lock; recompute affected requests. Setting true does not resurrect closed offers. Restricted flags remain operator-controlled; a restriction similarly releases outstanding participation. |
| Screening | Coordinator for created request records passed or failed on accepted/uncollected/current commitment. A failed result ends participation, releases reservation and triggers recovery; store no diagnosis. Same result repeated is a no-op; changing a final result requires a new request/workflow, not rewriting history in this MVP. |
| Collection | Coordinator, live accepted commitment, passed screening, nonterminal request. Record positive integer units once per donor alert, no more than remaining demand; exact retry is no-op, conflicting retry rejected. If total reaches required units, fulfill and close others. This is explicitly a simulated staff entry, not a clinical blood inventory. |
| Cancel | Coordinator may cancel nonterminal request at any radius. Dispatch/cancel race follows lock order: if cancellation commits first, later dispatch inserts nothing; earlier committed alerts remain historical and close. Repeat cancel is no-op. |
| Reopen | Owner coordinator only, exhausted and before deadline; rescan current radius, recompute, and remain exhausted if no candidates/commitments. Paused -> searching recovery after failed screening/withdrawal/expiry is automatic. |

Screening is a separate attribute; failed accepted records stay historically accepted but are excluded from active counts. Expiry/withdrawal may retain passed/not_recorded screening; they never carry collected units. Repeat identical actions return stored result; conflicting or stale actions return explicit errors. Concurrent acceptances serialize: target two with ten valid offers may produce ten accurate acceptances, pause at two, and display extras; requested units remain unchanged. This deliberately follows Stage 1's “at least target” behavior rather than a reservation cap.

**Coordinator journey:** sign in -> dashboard -> select demo facility/group/units/urgency/independent response target -> create -> inspect radius, countdown, pending/active/screened/collected counts and timeline -> simulate donor responses in a second donor session -> record screening failure to show recovery -> record passed screening and collection -> fulfilled. Alternate actions: cancel, reopen exhausted, advance/reset manual clock. Confirm destructive reset in UI; it replaces the shared demo for every user.

**Donor journey:** sign in as a provisioned fictional donor -> change availability/opt-in -> inbox with group, facility, distance band and deadline -> accept/decline -> see “accepted; staff confirmation required,” screening state and commitment expiry -> withdraw if needed. No donor directory, other donor coordinates or patient information. Operator uses two browser profiles for coordinator/donor accounts; do not expose a client role switch. For the polished walkthrough, one seeded donor account represents one volunteer; three donor accounts cover the two-response scenario and the designated third-ring recovery volunteer. Bulk scripted responses belong to tests/operator SQL only, not a coordinator impersonation API.

## 5. Minimal database API and authorization

Supabase Auth supplies sign-in/sign-out; no custom authentication endpoint. Provision one coordinator and three donor accounts using the dashboard with operator-controlled test credentials, without sending invitations/messages. The other 497 donor fixtures need no Auth users; their simulated responses can be exercised through privileged test setup. Disable public sign-up; credentials and provisioning secrets stay out of Git. Fictional test account emails are identifiers only; collect no real donor contact information.

| RPC / read | Caller and purpose |
| --- | --- |
| `create_request(input, create_key, generation)` | Coordinator; validate input, deduplicate using client-generated key, insert request/wave/alerts/audit atomically. Key reused with different input is rejected. |
| `respond(alert_id, action, generation)` | Donor accept/decline/withdraw, ownership derived from auth.uid(), never supplied donor ID. |
| `set_availability(available, opted_in, generation)` | Donor; only own fixture and affected commitments/offers. Restriction/group/location not donor-editable. |
| `screen(alert_id, result, generation)` | Request owner coordinator; record passed/failed once. |
| `record_collection(alert_id, units, generation)` | Request owner coordinator; exact retry idempotent and aggregate cap checked. |
| `request_action(request_id, action, generation)` | Request owner coordinator; cancel or reopen only. No arbitrary status patch. |
| `advance_clock(expected_now, generation)` / `process_due_now(generation)` | Coordinator; manual fixed step or live recovery respectively. |
| `reset_demo(expected_generation, mode)` | Coordinator in explicitly enabled demo project; compare-and-set generation, delete requests/waves/alerts/audit, restore 500 fixtures/fixed clock. Preserve Auth/profile mappings. New generation rejects stale open tabs and delayed writes. Reset creates an administrative summary in the new audit run; historical data loss is disclosed. |
| `get_coordinator_snapshot(request_id?)` | Coordinator-only sanitized dashboard/detail: counts, request, wave records, aliases/response/screening and timeline; request rows limited to owner. Never returns donor coordinates or restriction flags. |
| `get_my_inbox()` | Donor-only sanitized alert/request/facility/deadline/status fields. Other alerts, aggregate donor IDs and clinical details excluded. |
| Facilities/settings reads | Authenticated facilities and sanitized clock/mode/generation plus last successful execution and stalled status; no raw private settings write. |
| `tick_live()` / `process_due(now)` | Private scheduler/internal helpers, no browser EXECUTE grant. Auth-independent system execution, with actor_kind=system; never accept arbitrary time from public RPC. |

No separate REST implementation: call RPCs through supabase.rpc; ordinary permitted SELECT uses Data API. Mutating RPCs return a small updated summary or typed invalid_state/expired/forbidden/busy/stale_generation error. Retry a timed-out write with the same identifiers. Client disables duplicate submits but correctness does not rely on that.

**RLS/access matrix:**

| Resource | Anonymous | Donor | Coordinator |
| --- | --- | --- | --- |
| profiles | none | SELECT own role | SELECT own role |
| facilities | none | SELECT | SELECT |
| requests/waves/audit | none | no raw access; own-alert inbox RPC only | SELECT only own requests and related waves/events |
| raw donors / alerts / settings | none | no raw access; narrow own-data RPCs | no raw access; sanitized snapshot/settings RPCs |
| all table writes | none | none | none; mutation RPCs only |

Enable RLS on every exposed table, revoke default DML and unnecessary schema/function grants; private donor/alert/settings tables are outside exposed schemas. Use no public view that bypasses RLS. Sensitive read RPCs and mutation RPCs use narrowly scoped SECURITY DEFINER functions with empty search_path and fully qualified names; they explicitly check auth.uid(), database-stored role and ownership because definer functions may bypass RLS. Revoke default EXECUTE from PUBLIC/anon/authenticated and grant only named entry points; helpers and reset internals stay private. Role lookup must not recursively query an RLS policy on profiles: a private owner-controlled boolean role helper may read profiles and returns only the caller's role check. Profiles have no self-insert/update policy. Never trust editable user_metadata for roles.

These controls follow [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) and [function privilege guidance](https://supabase.com/docs/guides/database/functions). RLS does not replace authorization inside a definer function. Only Supabase URL and publishable key enter Vite config; secret/service-role keys bypass RLS and never belong in the browser or public repository. Test APIs directly with anonymous and donor tokens, including guessed IDs.

## 6. Synthetic seed, UI and safety

Exactly 500 fictional donors: fixed seed/version, stable IDs and aliases, assigned fictional coordinates around three demo anchors (including >10 km), rotating all eight groups and fixed opt-in/availability/restriction flags. Use a small seeded PRNG and spherical destination calculation; commit no scraped profiles, real names or contact data. Distribution is a test fixture, not Bengaluru demographics. Validate range, uniqueness and row count in seed checks.

Reserve a documented fixture subset (included within the 500) for wrong group, unavailable/opted-out/restricted, missing coordinates, distance ties, each ring's canonical radius-1/radius/radius+1 metre, and exhausted searches. Boundary/security test scenarios may change fixture eligibility only in isolated tests, not in the default demonstration. Store expected matches alongside seed metadata.

### Deterministic demonstration fixture and script

Use fictional facility F1 (the default anchor), O-negative red cells, two requested units, response target two, manual mode, and no pre-existing requests/commitments. Exactly three donors qualify within 10 km of F1:

| Fixed fixture | Canonical distance from F1 | Seeded state and role |
| --- | --- | --- |
| Demo Donor 001 / A | 3,800 m (second ring) | O-negative, opted-in, available, unrestricted, valid coordinates; provisioned donor account. Initial volunteer who later fails screening or withdraws. |
| Demo Donor 002 / B | 4,400 m (second ring) | Same qualifying flags; provisioned donor account. Remains accepted during recovery. |
| Demo Donor 003 / C | 7,500 m (third ring) | Same qualifying flags; provisioned donor account. Recovery volunteer. |

The other **497** donors cannot qualify for this scenario: assign another group, or for any additional O-negative fixture place it beyond 10 km or set an explicit opt-out/unavailable/restricted flag. This includes boundary fixtures. There are zero eligible O-negative donors within 3 km and no additional eligible candidates within 5 or 10 km. Keep all eight groups and other facilities represented. These are seed properties checked with the real matching predicate, not a hardcoded allowlist or a special matching bypass. No automatic donor acceptance or background responder is enabled. Do not manually alter other donors or create competing requests during the scripted demonstration.

| Step (logical time after creation) | Operator action | Required visible result (planned, not tested) |
| --- | --- | --- |
| T+0 | Create the F1/O-negative preset request. | 3 km wave with zero alerts/acceptances; searching; next expansion due in 60 seconds. |
| T+60 s | Advance once. | 5 km wave alerts exactly A and B; C receives none. |
| T+60 s | Sign in as A and B in donor sessions; each accepts. | Two active volunteers; status paused; next_wave_at cleared; collected total remains zero. |
| T+120 s | Advance once while paused. | Still at 5 km; no third wave and no C alert. This proves the pause in logical time. |
| T+120 s | Coordinator records A screening failed (or in a separate reset run A withdraws). | A no longer active; B remains active; searching resumes at current radius, no repeat alerts; 10 km expansion scheduled for T+180 s. |
| T+180 s | Advance once. | 10 km wave alerts exactly C; A and B receive no duplicate alert. |
| T+180 s | C accepts through C's donor account. | B and C active; paused; collection still zero. Staff may then record passed screening and one simulated unit each for B/C to fulfill the two-unit request. |

A/B offers expire at T+240 s and commitments at T+660 s under existing defaults, so this sequence does not depend on racing expiry. Those are logical times in manual mode; wall time spent switching accounts does not advance them. Manual donor sessions use a separate browser profile from the coordinator; sign out/in among A, B and C as needed. Credentials are supplied privately, never displayed or committed. Live mode uses identical fixtures/rules with Cron scheduling and variable wall-time latency; manual mode is the reproducibility path.

Reset restores the same 500 IDs, coordinates, groups, flags, A/B/C account mappings, fixed manual epoch and default F1 preset; removes requests/alerts/waves/collections and old run activity; clears last successful execution; and rotates only the generation token to reject stale tabs. The preset simply pre-fills the ordinary validated create form. Reset never creates acceptances or collections and never recreates account credentials. Ten resets must produce the same eligible donor IDs and scenario outcomes; generation IDs are intentionally different.

Screens: (1) login with simulation notice; (2) map-first coordinator dashboard/create form; (3) request detail with radius/time strip, separate counts, response table, staff controls and minimal activity timeline; (4) mobile-friendly donor inbox/detail and availability control. Manual clock/reset sits in a compact coordinator demo panel. No additional admin console.

Reusable components: AppShell/SafetyBanner, StatusBadge, RequestForm, RequestSummary, RadiusMap, ResponseTable, DonorAlertCard, AuditTimeline, DemoClockPanel, loading/error/empty states. Use shared typed status labels and basic form fields; avoid a large design-system dependency. Facility marker and rings appear on the map; show aggregate per-ring donor counts and a text list rather than raw donor pins. Straight-line distance bands only for donors. Screens work by keyboard and on a narrow viewport; status uses words/icons alongside color. Preserve the list when map tiles fail, use visible attribution and the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) if OSM tiles are used.

### UI direction

Aim for a modern healthcare startup: calm surfaces, clear type, restrained cards and generous whitespace. Use a system sans-serif stack, consistent spacing and one primary action per section; no font service or UI framework is required.

| Token | Proposed color | Use |
| --- | --- | --- |
| Primary | #B91C1C | Primary CTA, selected ring and focus/active accents. |
| Accent | #FFF1F2 | Soft request highlights and secondary surfaces. |
| Background | #F8FAFC | App canvas; white cards/panels provide separation. |
| Text | #0F172A | Headings, body text and readable status labels. |
| Success | #16A34A | Positive status icon/dot/border; pair with dark text rather than relying on white text on green. |

Coordinator desktop: give the map most of the main workspace; place a compact request/create panel beside it and the response/activity section below. Lead with facility, request status and current radius/next action. Show only active volunteers versus target and collected units versus requested units as primary counts; pending/screening details stay in the response list instead of separate statistic tiles. Keep the safety notice and map attribution visible. Do not add donor pins, route/ETA claims or private location payloads.

On narrow screens, stack the map and compact request panel with a usable map height. Donor screens use a single-column alert card with facility, group, distance band, deadline and clear accept/decline actions; availability is a simple control. Accepted state prominently explains screening is still required, with a separate withdrawal action. Use text/icon status indicators in addition to color, visible keyboard focus, labelled inputs and touch targets of at least 44 CSS px. Validate color contrast and responsive layouts during implementation; the proposed palette is not itself proof of accessibility. Success on a response means volunteer acceptance, never medically cleared blood or fulfilled collection.

Persistent copy: “Simulation — synthetic donors, simulated notifications and collection; not an emergency service.” Label acceptance “Volunteer accepted; staff screening required.” Exact-group recruitment does not establish medical compatibility. Staff must confirm eligibility, compatibility and actual collection in any real setting; no patient records or clinical claims. Test data and screenshots expose no credentials. No GPS permission or external contact action. Demo reset is the retention mechanism; logs contain only allowlisted fictional operational events.

## 7. Testing, deployment and acceptance

Planned checks only; none ran in Stage 2. Implement in a later authorized stage using small meaningful tests, without installing anything now.

| Layer | Required evidence |
| --- | --- |
| Seed/matching | Exactly 500 unique fictional donors; Haversine canonical boundary tests at 2999/3000/3001, 4999/5000/5001, 9999/10000/10001 m; tie order; missing coordinates; filters; repeated reset produces same results. Test canonical rounding explicitly. |
| Database integration | Against isolated disposable Supabase/local DB: duplicate create/wave/response retries; ten concurrent acceptances; donor reservation across two requests; availability/dispatch race; cancellation/tick race; deadlines at exact equality (expired when now>=deadline); collection cap/duplicate write. Assert rows AND audit/state, not just HTTP success. |
| Clock/lifecycle | Close all tabs in live mode and verify 3->5->10 km scheduled progression; check last successful execution/stalled status. Manual clock uses identical matching outcomes; double-click CAS advances once; downtime expires first and dispatches no catch-up burst. Test pending/commitment/request expiry, decline, withdrawal, failed screening, exhausted reopen with/without candidates, partial collection then expiry/cancel, and reset versus stale requests. |
| Authorization | Direct API attempts: anon reads/writes, donor reading another donor/alert, donor collecting, coordinator accessing another owner's request, public helper execution, self-role elevation. All denied; raw coordinates absent from browser payloads. Verify schema/function grants as well as RLS. |
| UI/end-to-end | Two browser profiles, three designated donor accounts, the scripted manual-clock walkthrough (target under five minutes); acceptance leaves collection zero; staff screening/collection completes request; failed request writes show errors. Keyboard/narrow layout and tile/network failure paths. |
| Performance | Stage 1 target: p95 <=2 seconds over 20 wave operations with 500 donors, documented machine/network and lock contention. Ten resets preserve ordering and reproduce the exact 0 -> A/B -> paused -> recovery -> C sequence; assert the other 497 donors receive no alerts for the preset request. These are prototype targets, not current measurements or an SLA. |

Deployment plan: pin licensed package versions and retain notices; later add schema migrations, seed/provisioning instructions and environment example without secrets. Use free Supabase and a free static host (e.g. GitHub Pages if SPA deployment is suitable); a single-path app/query selection avoids hosting rewrite configuration. Run typecheck, relevant tests and production build; apply migrations/seed in a test project before the demo project, enable the one Cron job and validate function permissions. Verify actual free plan/host conditions at setup, not as an assumption of perpetual service. Publish only with explicit authorization; no deployment occurs in Stage 2. Resume paused Supabase and verify last successful execution/stalled status before presentation; keep a runnable local/manual-clock demonstration documented.

Stage 2 acceptance: architecture and ER/lifecycle diagrams, bounded schema/constraints, both workflows, deterministic waves, all requested lifecycle events, unattended/manual timing, minimal RPCs, auth/RLS, 500-donor fixtures, UI and test/deployment plan documented. Stage 2 was conditionally approved; these targeted reviewer revisions still need acceptance before Stage 3. Remaining risks: platform setup/Cron availability and the scripted demo are untested; no clinical validation; single shared demo/reset contention; selected dependency licenses and facility sourcing checked at implementation. No expansion to a later stage is authorized here.
