-- M3: authorized reads only. No dispatch/lifecycle mutation endpoints.
create function private.has_role(expected_role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.user_id = auth.uid() and p.role = expected_role);
$$;
revoke all on function private.has_role(text) from public, anon, authenticated, service_role;

grant usage on schema public to authenticated;
grant select on public.profiles, public.facilities, public.requests, public.waves, public.audit_events to authenticated;
create policy profiles_read_self on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
-- Profiles' own-row policy is nonrecursive; policy subqueries need no helper EXECUTE grant.
create policy facilities_read_provisioned on public.facilities for select to authenticated
  using (exists(select 1 from public.profiles p where p.user_id = (select auth.uid())));
create policy requests_read_owner on public.requests for select to authenticated
  using (created_by = (select auth.uid()) and exists(select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.role = 'coordinator'));
create policy waves_read_owner on public.waves for select to authenticated
  using (exists(select 1 from public.requests r where r.id = request_id and r.created_by = (select auth.uid())));
create policy audit_read_owner on public.audit_events for select to authenticated
  using (exists(select 1 from public.requests r where r.id = request_id and r.created_by = (select auth.uid())));

create function public.get_demo_settings()
returns table(mode text, business_now timestamptz, generation uuid, last_successful_execution_at timestamptz, stalled boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not (private.has_role('coordinator') or private.has_role('donor')) then
    raise exception 'Workspace access not provisioned' using errcode='42501';
  end if;
  return query select s.mode, case when s.mode='manual' then s.logical_now else statement_timestamp() end,
    s.generation, s.last_successful_execution_at,
    case when s.mode='manual' then null else s.last_successful_execution_at is null or statement_timestamp() > s.last_successful_execution_at + interval '2 minutes' end
    from private.demo_settings s where s.id=1;
end $$;

create function public.get_coordinator_snapshot(p_request_id uuid default null)
returns table(id uuid, facility_id uuid, facility_label text, blood_group text, units_required integer,
 response_target integer, urgency text, status text, current_wave integer, next_wave_at timestamptz,
 created_at timestamptz, expires_at timestamptz, active_volunteers bigint, pending_offers bigint,
 screened_passed bigint, collected_total bigint, responses jsonb, waves jsonb, activity jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare effective_now timestamptz;
begin
  if auth.uid() is null or not private.has_role('coordinator') then raise exception 'Coordinator access required' using errcode='42501'; end if;
  if p_request_id is not null and not exists(select 1 from public.requests r where r.id=p_request_id and r.created_by=auth.uid()) then
    raise exception 'Request not available' using errcode='42501';
  end if;
  select case when s.mode='manual' then s.logical_now else statement_timestamp() end into effective_now from private.demo_settings s where s.id=1;
  return query select r.id,r.facility_id,f.label,r.blood_group,r.units_required,r.response_target,r.urgency,r.status,r.current_wave,r.next_wave_at,r.created_at,r.expires_at,
    (select count(*) from private.alerts a where a.request_id=r.id and a.response='accepted' and a.collected_units=0 and a.screening<>'failed' and a.commitment_expires_at>effective_now),
    (select count(*) from private.alerts a where a.request_id=r.id and a.response='pending' and a.offer_expires_at>effective_now),
    (select count(*) from private.alerts a where a.request_id=r.id and a.screening='passed'),
    (select coalesce(sum(a.collected_units),0) from private.alerts a where a.request_id=r.id),
    case when p_request_id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
      'alert_id',a.id,'alias',d.alias,'response',a.response,'screening',a.screening,'collected_units',a.collected_units,
      'offer_expires_at',a.offer_expires_at,'commitment_expires_at',a.commitment_expires_at) order by a.sent_at,a.id)
      from private.alerts a join private.donors d on d.id=a.donor_id where a.request_id=r.id),'[]'::jsonb) end,
    case when p_request_id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('wave_index',w.wave_index,'radius_m',w.radius_m,'sent_at',w.sent_at) order by w.wave_index)
      from public.waves w where w.request_id=r.id),'[]'::jsonb) end,
    case when p_request_id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'event_type',e.event_type,'business_at',e.business_at,'actor_kind',e.actor_kind) order by e.business_at desc,e.id desc)
      from (select a.id,a.event_type,a.business_at,a.actor_kind from public.audit_events a where a.request_id=r.id order by a.business_at desc,a.id desc limit 20) e),'[]'::jsonb) end
  from public.requests r join public.facilities f on f.id=r.facility_id
  where r.created_by=auth.uid() and (p_request_id is null or r.id=p_request_id)
  order by r.created_at desc,r.id;
end $$;

create function public.get_my_inbox()
returns table(alias text, blood_group text, available boolean, opted_in boolean, alerts jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.has_role('donor') then raise exception 'Donor access required' using errcode='42501'; end if;
  if not exists(select 1 from private.donors d where d.user_id=auth.uid()) then raise exception 'Donor account is not mapped' using errcode='42501'; end if;
  return query select d.alias,d.blood_group,d.available,d.opted_in,
    coalesce((select jsonb_agg(jsonb_build_object('alert_id',a.id,'request_id',r.id,'facility_label',f.label,
      'blood_group',r.blood_group,'component',r.component,'urgency',r.urgency,'request_status',r.status,
      'distance_band',case when a.distance_m<=3000 then 'Within 3 km' when a.distance_m<=5000 then '3–5 km' else '5–10 km' end,
      'sent_at',a.sent_at,'offer_expires_at',a.offer_expires_at,'commitment_expires_at',a.commitment_expires_at,
      'response',a.response,'screening',a.screening,'collected_units',a.collected_units) order by a.sent_at desc,a.id)
      from private.alerts a join public.requests r on r.id=a.request_id join public.facilities f on f.id=r.facility_id
      where a.donor_id=d.id),'[]'::jsonb)
    from private.donors d where d.user_id=auth.uid();
end $$;
revoke all on function public.get_demo_settings(), public.get_coordinator_snapshot(uuid), public.get_my_inbox() from public, anon, authenticated, service_role;
grant execute on function public.get_demo_settings(), public.get_coordinator_snapshot(uuid), public.get_my_inbox() to authenticated;
