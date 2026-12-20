-- Review R1: activity is readable only through the sanitized coordinator snapshot.
-- RLS remains enabled; no direct audit columns or private details are browser-readable.
revoke select on public.audit_events from public, anon, authenticated, service_role;
