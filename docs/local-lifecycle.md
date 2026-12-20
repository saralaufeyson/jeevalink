# M4 lifecycle and local verification

This page documents the approved lifecycle RPC contract and dedicated local demo setup. The current frontend uses these mutations. All notifications, screening and collection are simulations. See the [README](../README.md) for current end-to-end setup.

## Run the checks

With the existing Node/npm/Docker tooling:

```powershell
npm.cmd run test:lifecycle -- --confirm-disposable
npm run seed:check
```

The first command creates its own disposable local Supabase Auth/API stack, applies all migrations, generates public types, builds/typechecks, runs M2 integrity and M3 real-session authorization regression, then M4 matching/lifecycle checks. It deletes only that stack. No hosted URL/project override is accepted; keys and tokens are never printed. M3 browser checks are not repeated for unchanged screens.

## Local operator setup

Follow [account provisioning](local-auth.md). After applying migrations to a dedicated local synthetic demo, explicitly enable reset through trusted operator SQL:

```sql
update private.demo_settings set demo_enabled = true where id = 1;
```

The new flag defaults false; migrations do not enable destructive reset. The disposable test enables it only inside its own fresh stack. Browser roles cannot change it. Reset deletes all shared request/run activity, restores the canonical fixtures and rotates generation; it preserves Auth users, profile roles and donor mappings. Hosted setup remains unauthorized.

## Mutation contract

Call the typed wrappers in src/lib/mutations.ts. Every ordinary mutation requires the current generation from get_demo_settings; reset takes expected generation instead. Keep identifiers unchanged when retrying an uncertain network result.

| RPC | Inputs beyond generation | Result |
| --- | --- | --- |
| create_request | facility, exact blood group, units, independent response target, urgency, stable create key | Request UUID; identical key/input reuses it, changed input rejects. |
| respond | own alert ID; accept/decline/withdraw | Stored response; no screening or collection implied. |
| set_availability | own available/opted-in booleans | No payload; unavailable/opt-out closes pending offers and withdraws active commitments. |
| screen | owned request alert; passed/failed | Immutable recorded screening result. |
| record_collection | owned request alert; positive units | Once-only units; identical retry succeeds, changed units rejects. |
| request_action | owned request ID; cancel/reopen | Current request status. |
| advance_clock | expected logical timestamp | Exactly +60 seconds; stale/concurrent duplicate rejects. |
| process_due_now | no additional inputs | Live authoritative processing time; manual mode rejects. M5 scheduler setup is separate. |
| reset_demo | expected generation; manual/live mode | New generation. Retry with the previous generation rejects without resetting again. |

Role/ownership, generation, state and deadline checks run in the database under the shared transaction lock. Public table writes and private helper execution remain denied. Wrong IDs/owners receive generic forbidden errors. Errors distinguish stale generation/clock, conflicting retry, invalid state/input/units, already committed, wrong mode, disabled demo and retryable lock contention. Due settlement and requested action commit together; a rejected transaction rolls both back, but cannot accept an overdue offer.

Ordinary same-result retries do not repeat responses, screening or collection. Reopen acts on exhausted requests; repeating a successful reopen while searching/paused does not rescan. Availability assignments do not resurrect closed offers. No historical command queue or extra idempotency table is introduced.

## Engine rules retained

- Haversine: 6,371,000 m sphere, clamped intermediate, nearest metre half-up, inclusive radius, distance then UUID order. Exact group equality, valid coordinates, opt-in, availability, no restriction/prior alert/active reservation. No donor ID allowlist.
- Defaults copied into each request: 60-second waves, 180-second offers, 600-second commitments and 1,800-second request lifetime. These SQL demo defaults are not medical recommendations. Expiry is inclusive; offer/commitment deadlines are capped by the request deadline.
- All expirations/reservation releases settle before scans. A pause clears expansion time. Loss of sufficient commitments rescans the current wave once and schedules the next ring. Unchanged searching checks retain the deadline. Exhaustion has no automatic rescan loop.
- Active volunteers, collected donors and units are separate. Only screened, live accepted commitments permit staff-recorded simulated collection; totals cannot exceed demand. Terminal closure preserves collected units and releases remaining commitments.
- Manual advancement walks intermediate due boundaries chronologically. Live manual recovery sends at most one next wave per request per call and schedules relative to processing time. Cron is M5.
- Activity consists of request/status, wave summaries, donor response/withdrawal, screening, collection and reset records. No per-candidate log, countdown or heartbeat events.

## Manual scenario

Reset to manual mode; create F1/O-negative, two units/target two. At T+0 the 3 km wave is empty. Advance to T+60: only A/B receive offers. Both accept; expansion pauses with zero collection. Advance to T+120: still 5 km. Fail A's screening (or withdraw A in a separate reset run); recruitment resumes. Advance to T+180: only C is newly alerted. C accepts; staff passes B/C and records one unit each to fulfil. Reset repeats the fixtures with new generation and preserved mappings.

Tests use actual independent local Auth sessions. Additional isolated test-only fixture/deadline changes exercise boundary/tie/exclusion cases, exhausted reopen, restriction changes and chronological sub-minute events; they never alter the canonical seed. Results and corrections belong in [session evidence](evidence/session-log.md), not inferred from this runbook.
