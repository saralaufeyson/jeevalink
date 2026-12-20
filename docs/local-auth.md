# Local authentication and account mapping (M3)

This page explains operator-provisioned local Auth accounts and role mapping. The current application includes the approved coordinator/donor mutation workflows. Use fictional accounts only; never invite/email real donors. For the current end-to-end procedure, start with the [README](../README.md) and [interface walkthrough](local-interface.md).

## Local setup

1. Start Docker. From the repository, use pinned CLI `npm.cmd exec --yes --package=supabase@3.5.0 -- supabase start` for a local workspace. This is separate from the disposable test runner. Do not link a hosted project or reset an existing workspace without checking its data.
2. The committed local configuration sets `auth.enable_signup=false` and `auth.enable_anonymous_sign_ins=false`, while `auth.email.enabled=true` permits password sign-in. No signup UI exists. CLI 3's deprecated `auth.email.enable_signup` controls the provider, so do not set it false as a substitute for the global signup setting.
3. Provision one coordinator and three donor Auth accounts with privately stored test credentials. Use the local administrative interface to create confirmed accounts directly, without invitations. Copy their UUIDs into the operator mapping invocation below. The script creates database roles and binds donor A/B/C; it rejects missing accounts, duplicate UUIDs, role changes and conflicting mappings. It is safe to repeat the same mapping.
4. Copy `.env.example` to ignored `.env.local`; set only the local project URL and `sb_publishable_...` key. Restart `npm run dev`. Do not use the secret/service-role key in Vite configuration. Use independent browser profiles for coordinator and donor sessions.

Run `scripts/bind-demo-users.sql` with a trusted local database connection and four `psql` variables:

```text
psql <local-operator-connection> -X -v ON_ERROR_STOP=1 \
  -v coordinator_id=<existing-auth-uuid> \
  -v donor_a_id=<existing-auth-uuid> \
  -v donor_b_id=<existing-auth-uuid> \
  -v donor_c_id=<existing-auth-uuid> \
  -f scripts/bind-demo-users.sql
```

On Windows, use a single line or PowerShell continuations instead of `\`. Host psql is optional: pipe the script to the local database container's `psql` with the same `-v` arguments. Keep database connection credentials in local operator tooling, never in Git or this document. Profile mappings are retained by the fixture restoration helper. Provisioning is trusted administration, not a browser endpoint. Future hosted setup requires separate authorization.

## Read/security boundary

- Client session events trigger a database profile lookup; user metadata and navigation cannot select roles. Invalid/unprovisioned sessions show access errors. Sign-out removes the protected subtree immediately, cancels requests/timers and clears local session data; a failed server sign-out is reported explicitly. Already issued JWTs may remain usable until expiry—local logout is not instantaneous global JWT revocation.
- `profiles`: own row only. Fictional facilities: provisioned users. Requests/waves/audit: coordinator-owned request rows only. All raw writes remain revoked; donors/alerts/settings stay private and unexposed.
- `get_coordinator_snapshot(p_request_id?)`: owner-only summaries and optional response/wave/latest-20-activity detail. Foreign and unknown request IDs both fail with permission denial.
- `get_my_inbox()`: mapped caller only; own alias, availability/opt-in and sanitized alerts. Distance bands only; no raw coordinates/restrictions or other donor IDs.
- `get_demo_settings()`: provisioned users only; clock/mode/generation/last-success/stalled. Manual mode returns null stalled status. This read does not create or run a scheduler.
- Read definers have empty search paths and explicit role/ownership checks. The private role helper has no browser EXECUTE/schema grant. RLS uses the nonrecursive own-profile policy. Generated public types come from the actual disposable database via CLI `gen types typescript --local --schema public`; wrapper types explicitly account for nullable function outputs.

## Verification

```powershell
npm run build
npm.cmd run test:auth -- --confirm-disposable
npm run seed:check
```

Build first so the test can scan the production bundle for its actual local credentials without printing them. `test:auth` starts its own random local Auth/API stack, applies all migrations, runs M2 integrity/restoration regression and M3 privilege checks, generates public types, creates seven disposable confirmed accounts with random credentials, binds A/B/C and checks real independent access tokens. It tests owner/inbox isolation, guessed IDs, anonymous/unprovisioned denial, raw private access, role/metadata escalation, helper denial, disabled signup, invalid credentials, refresh and local sign-out. Test-only requests/alerts are inserted by privileged SQL; no dispatch or simulated response is implemented. The stack is removed in cleanup. Secret keys/tokens are kept in process memory and never printed. Optional installed-Playwright browser verification uses a temporary credential file that is deleted after execution; no screenshots or auth state are exported.

The historical `test:db` command verifies the M2 migration prefix and its original deny-all baseline. Use `test:auth` for the current M3 schema. Do not run either against hosted/existing demo data. The frontend configuration banner remains visible; M6 heading/map/banner/intro-copy review changes are still deferred.

References checked: [Auth state events](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [local configuration](https://supabase.com/docs/guides/local-development/cli/config), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
