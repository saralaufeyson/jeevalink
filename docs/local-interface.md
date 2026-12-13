# Build — M6 interface

JeevaLink uses only synthetic donors and simulated notifications, screening and collection. Volunteer acceptance is not medical eligibility or collected blood.

## Start locally

Follow [local authentication setup](local-auth.md) and [database/reset setup](local-lifecycle.md). Use a dedicated synthetic local database, provision coordinator/A/B/C accounts, and supply only the public URL/publishable key through ignored `.env.local`. Enable the existing private demo reset flag through operator SQL. For live operation, apply [scheduler setup](local-scheduler.md). No hosted setup is implied.

```powershell
npm run dev
```

Open the printed loopback URL. Sign in with provisioned credentials. Accounts use database-assigned roles; there is no role selector or public signup. Open a separate browser profile/private window for the donor session.

## Deterministic walkthrough

1. Coordinator: **Reset demo**, choose **Manual**, acknowledge that all shared requests/responses/collections will be removed, then **Confirm reset**.
2. Create the default F1, O-negative, two-unit request with volunteer target two. The detail map shows 3 km, no responses and zero collected units.
3. **Advance 60 seconds**. The 5 km wave alerts A and B.
4. In the donor window, sign in as A and accept; sign out, then sign in as B and accept. Coordinator shows two active volunteers and paused expansion, with zero collected units.
5. Advance once while paused; radius remains 5 km. Record A's **Screening failed** result to resume recruitment.
6. Advance once to 10 km. Sign in as C and accept.
7. Record **Screening passed** and one **simulated unit** collected for B, then C. The request becomes fulfilled only after both recorded collections.
8. Reset again to restore the same empty initial scenario and retain account mappings.

Availability/opt-in, decline and withdrawal are donor actions. Coordinators can cancel nonterminal requests, reopen exhausted searches, or use live **Process due now** as a fallback. These controls never impersonate a donor or set request status directly.

## Interaction and safety

- Counts, statuses, deadline timestamps and scheduler health come from authorized database reads. Five-second visible-tab polling and focus refresh keep them current. No client countdown drives matching.
- A single in-flight guard disables duplicate writes. After an uncertain create/collection response, retry the same payload; forms retain the original key/units. Confirmed validation errors allow corrections. Database constraints remain authoritative.
- A reset rotates generation and clears old shared activity. Stale writes are rejected; refresh retrieves the new run. Missing/failed reads remove actionable stale data. Logout immediately removes protected screens and aborts their reads/polling.
- Leaflet shows fictional facility markers and cumulative 3/5/10 km rings, never donor locations. OSM attribution stays visible; failed tiles leave the vector overlay and textual request information usable. No routes, ETAs or inventory claims.
- The clock panel displays live/manual mode and last-success/stalled health. In manual mode scheduler health is not applicable. Live behavior retains M5's minute-level timing limitations.
- Screen layout, keyboard focus, native reset-dialog semantics, labelled controls and text-plus-color statuses support the demo; this is not a formal accessibility certification.

## Browser verification

The M6 verification reuses the installed Playwright skill and an external temporary script, with no new npm dependency. On the implementation machine:

```powershell
$env:JEEVALINK_PLAYWRIGHT_RUNNER = 'C:\Users\LAYASREE\.agents\skills\playwright\run.js'
$env:JEEVALINK_M6_BROWSER_SCRIPT = Join-Path $env:TEMP 'playwright-test-jeevalink-m6.js'
npm.cmd run test:ui -- --confirm-disposable
```

The runner requires both paths, creates its own local Supabase stack in ignored `test-results/disposable/` storage, runs schema/security/authentication checks, builds/typechecks, enables the existing scheduler, resets to manual mode, and starts a temporary loopback Vite server. It passes ephemeral credentials through a temporary file, then removes that file, server and stack. The browser script is machine-local per the skill's instructions; it is not a bundled portable test dependency.

Screenshots and actual outcomes belong in [session evidence](evidence/session-log.md). No hosted configuration, deployment or M7 acceptance/performance work is included.
