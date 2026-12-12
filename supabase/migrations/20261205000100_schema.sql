-- M2: integrity and fail-closed storage only. Public RPCs arrive in later milestones.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;
revoke create on schema public from public, anon, authenticated, service_role;
-- EXECUTE defaults must be revoked globally (schema revokes alone cannot undo them).
alter default privileges revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges in schema public, private revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema public, private revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema public, private revoke execute on functions from public, anon, authenticated, service_role;

create table public.profiles (
  user_id uuid primary key references auth.users(id),
  role text not null check (role in ('coordinator', 'donor'))
);
create table public.facilities (
  id uuid primary key,
  label text not null check (length(label) between 1 and 100),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  source text not null check (source in ('fictional', 'OSM')),
  osm_id text,
  retrieved_at timestamptz,
  source_url text,
  check (source <> 'fictional' or (osm_id is null and retrieved_at is null and source_url is null))
);
create table private.donors (
  id uuid primary key,
  alias text not null unique check (alias ~ '^Demo Donor [0-9]{3}$'),
  user_id uuid unique references public.profiles(user_id),
  blood_group text not null check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  opted_in boolean not null,
  available boolean not null,
  restricted boolean not null,
  synthetic boolean not null default true check (synthetic)
);
create table private.demo_settings (
  id integer primary key check (id = 1),
  mode text not null check (mode in ('live', 'manual')),
  logical_now timestamptz not null check (isfinite(logical_now)),
  generation uuid not null,
  last_successful_execution_at timestamptz check (isfinite(last_successful_execution_at))
);
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(user_id),
  facility_id uuid not null references public.facilities(id),
  blood_group text not null check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  component text not null default 'red_cells' check (component = 'red_cells'),
  units_required integer not null check (units_required between 1 and 10),
  response_target integer not null check (response_target between 1 and 10),
  urgency text not null check (urgency in ('urgent', 'standard')),
  status text not null check (status in ('searching', 'paused', 'exhausted', 'cancelled', 'expired', 'fulfilled')),
  current_wave integer not null check (current_wave between 1 and 3),
  next_wave_at timestamptz,
  created_at timestamptz not null check (isfinite(created_at)),
  expires_at timestamptz not null check (isfinite(expires_at)),
  updated_at timestamptz not null check (isfinite(updated_at)),
  generation uuid not null,
  create_key uuid not null unique,
  wave_spacing_seconds integer not null default 60 check (wave_spacing_seconds > 0),
  offer_ttl_seconds integer not null default 180 check (offer_ttl_seconds > 0),
  commitment_ttl_seconds integer not null default 600 check (commitment_ttl_seconds > 0),
  request_ttl_seconds integer not null default 1800 check (request_ttl_seconds > 0),
  check (expires_at > created_at and updated_at >= created_at),
  check (next_wave_at is null or (status = 'searching' and current_wave < 3 and isfinite(next_wave_at) and next_wave_at >= created_at))
);
create index requests_due_idx on public.requests(status, next_wave_at);
create index requests_expiry_idx on public.requests(expires_at);
create index requests_owner_idx on public.requests(created_by);
create table public.waves (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id),
  wave_index integer not null check (wave_index between 1 and 3),
  radius_m integer not null,
  sent_at timestamptz not null check (isfinite(sent_at)),
  unique (request_id, wave_index),
  unique (id, request_id),
  check ((wave_index = 1 and radius_m = 3000) or (wave_index = 2 and radius_m = 5000) or (wave_index = 3 and radius_m = 10000))
);
create table private.alerts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id),
  wave_id uuid not null,
  donor_id uuid not null references private.donors(id),
  distance_m integer not null check (distance_m >= 0),
  sent_at timestamptz not null check (isfinite(sent_at)),
  offer_expires_at timestamptz not null check (isfinite(offer_expires_at)),
  response text not null default 'pending' check (response in ('pending', 'accepted', 'declined', 'expired', 'withdrawn', 'closed')),
  responded_at timestamptz check (isfinite(responded_at)),
  commitment_expires_at timestamptz check (isfinite(commitment_expires_at)),
  screening text not null default 'not_recorded' check (screening in ('not_recorded', 'passed', 'failed')),
  collected_units integer not null default 0 check (collected_units >= 0),
  closed_reason text check (closed_reason in ('cancelled', 'expired', 'fulfilled', 'donor_unavailable', 'opted_out', 'restricted', 'reserved_elsewhere')),
  unique (request_id, donor_id),
  foreign key (wave_id, request_id) references public.waves(id, request_id),
  check (offer_expires_at > sent_at),
  check (responded_at is null or responded_at >= sent_at),
  check (commitment_expires_at is null or (responded_at is not null and commitment_expires_at > responded_at)),
  check (response not in ('accepted', 'declined', 'withdrawn') or responded_at is not null),
  check (response not in ('accepted', 'withdrawn') or commitment_expires_at is not null),
  check (response not in ('pending', 'declined', 'closed') or (screening = 'not_recorded' and commitment_expires_at is null)),
  check (screening = 'not_recorded' or commitment_expires_at is not null),
  check (response <> 'pending' or (responded_at is null and closed_reason is null)),
  check (response <> 'closed' or closed_reason is not null),
  check (closed_reason is null or response in ('closed', 'withdrawn', 'expired')),
  check (collected_units = 0 or (response = 'accepted' and screening = 'passed' and commitment_expires_at is not null))
);
create index alerts_donor_response_idx on private.alerts(donor_id, response);
-- UNIQUE(request_id, donor_id) also indexes request_id lookups.
create unique index alerts_one_active_commitment_idx on private.alerts(donor_id)
  where response = 'accepted' and collected_units = 0 and screening <> 'failed';
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.requests(id),
  actor_user_id uuid references public.profiles(user_id),
  actor_kind text not null check (actor_kind in ('coordinator', 'donor', 'system')),
  event_type text not null check (event_type in ('request_created', 'wave_dispatched', 'donor_response', 'donor_withdrawn', 'screening_recorded', 'collection_recorded', 'request_status_changed', 'demo_reset')),
  business_at timestamptz not null check (isfinite(business_at)),
  wall_at timestamptz not null default clock_timestamp() check (isfinite(wall_at)),
  details jsonb not null default '{}'::jsonb,
  generation uuid not null,
  check ((request_id is null) = (event_type = 'demo_reset')),
  check ((actor_kind = 'system' and actor_user_id is null) or (actor_kind <> 'system' and actor_user_id is not null)),
  check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 1024),
  check (details = jsonb_strip_nulls(details)),
  check (details - array['wave_index','radius_m','count','status','reason','alert_id','donor_id','units','mode'] = '{}'::jsonb),
  check (not details ? 'wave_index' or details->>'wave_index' in ('1','2','3')),
  check (not details ? 'radius_m' or details->>'radius_m' in ('3000','5000','10000')),
  check (not details ? 'count' or (details->>'count' ~ '^[0-9]{1,3}$' and (details->>'count')::integer <= 500)),
  check (not details ? 'units' or details->>'units' ~ '^(0|[1-9]|10)$'),
  check (not details ? 'mode' or details->>'mode' in ('live','manual')),
  check (not details ? 'status' or details->>'status' in ('searching','paused','exhausted','cancelled','expired','fulfilled','pending','accepted','declined','withdrawn','closed','not_recorded','passed','failed')),
  check (not details ? 'reason' or details->>'reason' in ('cancelled','expired','fulfilled','donor_unavailable','opted_out','restricted','reserved_elsewhere','screening_failed','withdrawn','insufficient_commitments','target_reached','no_candidates')),
  check (not details ? 'alert_id' or details->>'alert_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  check (not details ? 'donor_id' or details->>'donor_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
);
create index audit_request_time_idx on public.audit_events(request_id, business_at, id);

-- Stable two-int key shared by all future mutation functions. No browser grant.
create function private.acquire_demo_lock() returns void
language plpgsql security invoker set search_path = '' as $$
declare previous_timeout text;
begin
  previous_timeout := pg_catalog.current_setting('lock_timeout');
  perform pg_catalog.set_config('lock_timeout', '3s', true);
  perform pg_catalog.pg_advisory_xact_lock(1246055499, 1);
  perform pg_catalog.set_config('lock_timeout', previous_timeout, true);
end;
$$;

-- RLS with no permissive policy is deliberately default-deny in M2.
-- M3 adds only reviewed role/ownership SELECT policies; no browser write grants.
do $$
declare item record;
begin
  for item in select schemaname, tablename from pg_catalog.pg_tables
    where (schemaname = 'public' and tablename in ('profiles','facilities','requests','waves','audit_events'))
       or (schemaname = 'private' and tablename in ('donors','alerts','demo_settings'))
  loop
    execute format('alter table %I.%I enable row level security', item.schemaname, item.tablename);
    execute format('revoke all on table %I.%I from public, anon, authenticated, service_role', item.schemaname, item.tablename);
  end loop;
end;
$$;
revoke all on function private.acquire_demo_lock() from public, anon, authenticated, service_role;
