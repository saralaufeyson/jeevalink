# M5 — Local scheduling and race verification

Run with Docker available:

```powershell
npm.cmd run test:scheduler -- --confirm-disposable
```

The existing runner creates an isolated local Supabase project, applies migrations, runs M2 SQL/seed and M3 real-auth security regressions, generates public types, builds/typechecks, runs M4 lifecycle checks, then M5. It removes only its generated stack. No hosted target override, browser, new package or external service is needed. Allow several minutes: the final checks wait for real minute-based Cron runs.

## Operator setup

On an explicitly authorized, dedicated synthetic database, apply migrations and execute [supabase/scheduler.sql](../supabase/scheduler.sql) as `postgres`. Migration creation and job enablement are separate, so applying migrations alone does not start background work. The setup enables pg_cron and schedules exactly one `jeevalink-live-tick` job with `* * * * *`; rerunning updates/reactivates the same named job. It rejects a different owner and denies browser/service-role access to the Cron schema/functions. Keep only `public` exposed through the Data API.

This session configures only disposable local databases. Hosted extension/job setup and hosted verification still require authorization. Existing [account/reset provisioning](local-lifecycle.md) applies. Choose live/manual mode through reset; there is no mid-request mode switch.

## Behavior and troubleshooting

`private.tick_live()` acquires the existing transaction lock, skips manual mode, samples database wall time, calls the unchanged M4 processor and records the last successful execution in the same transaction. It has invoker privileges and no browser execution grants. Failure rolls back all work; the next scheduled run retries. Reset rotates generation under that same lock, so no scheduler work can cross reset with a stale snapshot.

The processor expires overdue requests/offers/commitments before matching. A delayed tick advances at most one next wave per request and sets the next deadline relative to processing time. It does not catch up missed waves in a burst. Cron has minute granularity: waves can be approximately one scheduler interval late, with longer delays possible under contention or service downtime.

The existing authorized `get_demo_settings()` read returns last success and stalled: live is stalled if no success exists or the last success is more than two minutes old; manual returns null. A skipped manual run does not update last success. No monitoring table, per-tick activity or UI is added.

For operator troubleshooting, use built-in job details:

```sql
select jobid, jobname, schedule, active
from cron.job where jobname = 'jeevalink-live-tick';
select runid, status, start_time, end_time, return_message
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'jeevalink-live-tick')
order by runid desc limit 10;
```

The three-second shared-lock timeout can fail a busy tick; it does not bypass serialization. Last success remains unchanged on failure. Runtime log retention follows the database's pg_cron configuration; no extra cleanup job is installed.

## Verification boundaries

- Real independent Auth tokens submit ten simultaneous acceptances. A test-only database transaction holds the production advisory lock until all ten HTTP transactions are observed waiting; pairwise races use the same barrier.
- SQL assertions cover counts, reservations, audit events, cancellation/dispatch, availability/dispatch and reset/stale-generation outcomes. Either valid serialized ordering is accepted.
- Controlled delayed ticks, expired commitments, an injected heartbeat failure/rollback and health boundaries are tested with Cron temporarily disabled. These are distinct from unattended proof.
- Actual scheduled execution is observed first in manual mode (domain/clock/heartbeat unchanged), then live. After live setup, only read operations run until the request reaches 3 → 5 → 10 km. Each expansion timestamp must fall within a successful Cron run. Cancelled, expired and fulfilled examples cannot acquire new waves/alerts.
- Extra Auth users and altered fixture eligibility exist only in the disposable database. Reset restores all 500 canonical profiles and preserves mappings. Production matching has no test donor allowlist.
- No hosted reliability, load capacity, clinical performance or final M6 UI claim follows from these local tests. Acceptance remains separate from simulated screening and collection.

Primary references checked for setup: [Supabase Cron quickstart](https://supabase.com/docs/guides/cron/quickstart), [pg_cron named-job scheduling](https://github.com/citusdata/pg_cron). Actual results and any corrections are in [session evidence](evidence/session-log.md).
