-- M4: serialized matching/lifecycle. No Cron job or UI controls.
alter table private.demo_settings add column demo_enabled boolean not null default false;

-- Supabase's API safe-update guard requires explicit predicates, including in helpers.
-- Evolve the existing generated function without copying its canonical fixture payload.
do $adapt_restorer$
declare definition text;
begin
  definition:=pg_get_functiondef('private.restore_seed_fixtures()'::regprocedure);
  if position('delete from private.donors;' in definition)=0 or position('delete from public.facilities;' in definition)=0 then
    raise exception 'Unexpected fixture restorer version';
  end if;
  definition:=replace(definition,'delete from private.donors;','delete from private.donors where id is not null;');
  definition:=replace(definition,'delete from public.facilities;','delete from public.facilities where id is not null;');
  execute definition;
end $adapt_restorer$;


create function private.distance_m(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
returns integer language sql immutable strict set search_path = '' as $$
  select floor(6371000.0 * 2 * asin(sqrt(least(1.0,greatest(0.0,
    power(sin(radians(lat2-lat1)/2),2) + cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lon2-lon1)/2),2)
  )))) + 0.5)::integer;
$$;

create function private.log_event(p_request uuid, p_event text, p_now timestamptz, p_details jsonb default '{}', p_actor boolean default false)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.audit_events(request_id,actor_user_id,actor_kind,event_type,business_at,details,generation)
  select p_request,case when p_actor then auth.uid() end,
    case when p_actor then (select role from public.profiles where user_id=auth.uid()) else 'system' end,
    p_event,p_now,p_details,generation from private.demo_settings where id=1;
end $$;

create function private.match_candidates(p_request uuid, p_radius integer)
returns table(donor_id uuid, distance_m integer) language sql stable set search_path = '' as $$
  select d.id, private.distance_m(f.lat,f.lon,d.lat,d.lon) as distance_m
  from public.requests r join public.facilities f on f.id=r.facility_id
  cross join private.donors d
  where r.id=p_request and d.opted_in and d.available and not d.restricted
    and d.blood_group=r.blood_group and d.lat is not null and d.lon is not null
    and not exists(select 1 from private.alerts a where a.request_id=r.id and a.donor_id=d.id)
    and not exists(select 1 from private.alerts a where a.donor_id=d.id and a.response='accepted' and a.collected_units=0 and a.screening<>'failed')
    and private.distance_m(f.lat,f.lon,d.lat,d.lon)<=p_radius
  order by distance_m,d.id;
$$;

create function private.dispatch(p_request uuid, p_now timestamptz) returns integer
language plpgsql set search_path = '' as $$
declare r public.requests; w public.waves; candidate record; sent integer:=0; radius integer; new_wave integer;
begin
  select * into strict r from public.requests where id=p_request;
  if r.status<>'searching' or r.expires_at<=p_now then return 0; end if;
  radius := (array[3000,5000,10000])[r.current_wave];
  insert into public.waves(request_id,wave_index,radius_m,sent_at)
    values(r.id,r.current_wave,radius,p_now) on conflict(request_id,wave_index) do nothing;
  get diagnostics new_wave = row_count;
  select * into strict w from public.waves where request_id=r.id and wave_index=r.current_wave;
  for candidate in select * from private.match_candidates(r.id,radius) loop
    insert into private.alerts(request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at)
      values(r.id,w.id,candidate.donor_id,candidate.distance_m,p_now,least(r.expires_at,p_now+make_interval(secs=>r.offer_ttl_seconds)));
    sent:=sent+1;
  end loop;
  -- One summary per scan, including an empty wave; never per donor.
  if new_wave>0 or sent>0 then
    perform private.log_event(r.id,'wave_dispatched',p_now,jsonb_build_object('wave_index',r.current_wave,'radius_m',radius,'count',sent));
  end if;
  return sent;
end $$;

create function private.close_request(p_request uuid, p_status text, p_now timestamptz, p_actor boolean default false)
returns void language plpgsql set search_path = '' as $$
declare old_status text;
begin
  select status into old_status from public.requests where id=p_request;
  if old_status in ('cancelled','expired','fulfilled') then return; end if;
  if p_status not in ('cancelled','expired','fulfilled') then raise exception 'invalid_state'; end if;
  update public.requests set status=p_status,next_wave_at=null,updated_at=p_now where id=p_request;
  update private.alerts set response='closed',closed_reason=p_status where request_id=p_request and response='pending';
  update private.alerts set response=case when p_status='expired' then 'expired' else 'withdrawn' end,closed_reason=p_status
    where request_id=p_request and response='accepted' and collected_units=0 and screening<>'failed';
  perform private.log_event(p_request,'request_status_changed',p_now,jsonb_build_object('status',p_status),p_actor);
end $$;

create function private.recompute(p_request uuid, p_now timestamptz, p_reopen boolean default false)
returns void language plpgsql set search_path = '' as $$
declare r public.requests; active_count integer; collected integer; collected_donors integer; needed integer; pending_count integer; new_status text;
begin
  select * into strict r from public.requests where id=p_request;
  if r.status in ('cancelled','expired','fulfilled') then return; end if;
  if r.expires_at<=p_now then perform private.close_request(r.id,'expired',p_now); return; end if;
  select count(*) filter(where response='accepted' and collected_units=0 and screening<>'failed' and commitment_expires_at>p_now),
    coalesce(sum(collected_units),0), count(*) filter(where collected_units>0)
    into active_count,collected,collected_donors from private.alerts where request_id=r.id;
  if collected>=r.units_required then perform private.close_request(r.id,'fulfilled',p_now); return; end if;
  needed:=greatest(1,r.response_target-collected_donors);
  if active_count>=needed then
    new_status:='paused';
    update public.requests set status=new_status,next_wave_at=null,updated_at=p_now where id=r.id and status<>'paused';
  else
    -- An empty exhausted reopen is a true no-op, including activity/updated_at.
    if r.status='exhausted' and p_reopen and not exists(select 1 from private.match_candidates(r.id,(array[3000,5000,10000])[r.current_wave])) then return; end if;
    -- Only a lost pause or explicit reopen rescans. Ordinary checks retain the deadline.
    if r.status='paused' or (r.status='exhausted' and p_reopen) then
      update public.requests set status='searching',next_wave_at=case when current_wave<3 then p_now+make_interval(secs=>wave_spacing_seconds) end,updated_at=p_now where id=r.id;
      perform private.dispatch(r.id,p_now);
    end if;
    select count(*) into pending_count from private.alerts where request_id=r.id and response='pending' and offer_expires_at>p_now;
    new_status:=case when r.current_wave=3 and pending_count=0 then 'exhausted'
      when r.status='exhausted' and not p_reopen then 'exhausted' else 'searching' end;
    update public.requests set status=new_status,next_wave_at=case when new_status='exhausted' then null else next_wave_at end,
      updated_at=case when status<>new_status then p_now else updated_at end where id=r.id;
  end if;
  if r.status<>new_status then perform private.log_event(r.id,'request_status_changed',p_now,jsonb_build_object('status',new_status)); end if;
end $$;

create function private.process_due(p_now timestamptz) returns void
language plpgsql set search_path = '' as $$
declare r record; a record; reason text;
begin
  -- Expire all reservations before any candidate scan (including other requests).
  for r in select id from public.requests where status not in ('cancelled','expired','fulfilled') and expires_at<=p_now order by id loop
    perform private.close_request(r.id,'expired',p_now);
  end loop;
  for a in select offer.* from private.alerts offer join public.requests req on req.id=offer.request_id
    where req.status not in ('cancelled','expired','fulfilled') and
      ((offer.response='pending' and offer.offer_expires_at<=p_now) or
       (offer.response='accepted' and offer.collected_units=0 and offer.screening<>'failed' and offer.commitment_expires_at<=p_now))
    order by offer.request_id,offer.id loop
    update private.alerts set response='expired',closed_reason='expired' where id=a.id;
    perform private.log_event(a.request_id,'donor_response',p_now,jsonb_build_object('alert_id',a.id,'status','expired'));
  end loop;
  -- Trusted operator restriction changes are enforced at the next mutation/tick.
  for a in select offer.*,donor.restricted,donor.opted_in from private.alerts offer join private.donors donor on donor.id=offer.donor_id
    where (donor.restricted or not donor.opted_in or not donor.available)
      and (offer.response='pending' or (offer.response='accepted' and offer.collected_units=0 and offer.screening<>'failed'))
    order by offer.request_id,offer.id loop
    reason:=case when a.restricted then 'restricted' when not a.opted_in then 'opted_out' else 'donor_unavailable' end;
    update private.alerts set response=case when a.response='pending' then 'closed' else 'withdrawn' end,closed_reason=reason where id=a.id;
    perform private.log_event(a.request_id,case when a.response='pending' then 'donor_response' else 'donor_withdrawn' end,p_now,jsonb_build_object('alert_id',a.id,'reason',reason));
  end loop;
  for r in select id from public.requests where status not in ('cancelled','expired','fulfilled') order by id loop
    perform private.recompute(r.id,p_now);
  end loop;
  -- Live catch-up sends at most one next wave per request, relative to processing time.
  for r in select * from public.requests where status='searching' and current_wave<3 and next_wave_at<=p_now order by id loop
    update public.requests set current_wave=current_wave+1,
      next_wave_at=case when current_wave+1<3 then p_now+make_interval(secs=>wave_spacing_seconds) end,updated_at=p_now where id=r.id;
    perform private.dispatch(r.id,p_now);
    perform private.recompute(r.id,p_now);
  end loop;
end $$;

create function private.begin_mutation(p_role text, p_generation uuid) returns timestamptz
language plpgsql set search_path = '' as $$
declare s private.demo_settings; t timestamptz;
begin
  perform private.acquire_demo_lock();
  if auth.uid() is null or not private.has_role(p_role) then raise exception 'forbidden' using errcode='42501'; end if;
  select * into strict s from private.demo_settings where id=1;
  if p_generation is distinct from s.generation then raise exception 'stale_generation'; end if;
  t:=case when s.mode='manual' then s.logical_now else clock_timestamp() end;
  perform private.process_due(t);
  return t;
end $$;

create function public.create_request(p_facility_id uuid,p_blood_group text,p_units integer,p_response_target integer,p_urgency text,p_create_key uuid,p_generation uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t timestamptz; r public.requests; request_id uuid;
begin
  t:=private.begin_mutation('coordinator',p_generation);
  if p_create_key is null or p_facility_id is null or p_blood_group is null or p_units is null or p_response_target is null or p_urgency is null
    or p_units not between 1 and 10 or p_response_target not between 1 and 10
    or p_blood_group not in ('A+','A-','B+','B-','AB+','AB-','O+','O-') or p_urgency not in ('urgent','standard')
    or not exists(select 1 from public.facilities where id=p_facility_id) then raise exception 'invalid_input' using errcode='22023'; end if;
  select * into r from public.requests where create_key=p_create_key;
  if found then
    if r.created_by<>auth.uid() then raise exception 'forbidden' using errcode='42501'; end if;
    if (r.facility_id,r.blood_group,r.units_required,r.response_target,r.urgency) is distinct from (p_facility_id,p_blood_group,p_units,p_response_target,p_urgency) then raise exception 'conflicting_retry'; end if;
    return r.id;
  end if;
  insert into public.requests(created_by,facility_id,blood_group,units_required,response_target,urgency,status,current_wave,next_wave_at,created_at,expires_at,updated_at,generation,create_key,
    wave_spacing_seconds,offer_ttl_seconds,commitment_ttl_seconds,request_ttl_seconds)
    values(auth.uid(),p_facility_id,p_blood_group,p_units,p_response_target,p_urgency,'searching',1,t+interval '60 seconds',t,t+interval '30 minutes',t,p_generation,p_create_key,60,180,600,1800)
    returning id into request_id;
  perform private.log_event(request_id,'request_created',t,'{}',true);
  perform private.dispatch(request_id,t);
  return request_id;
end $$;

create function public.respond(p_alert_id uuid,p_action text,p_generation uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; a private.alerts; d private.donors; r public.requests; other record; desired text;
begin
  t:=private.begin_mutation('donor',p_generation);
  select * into a from private.alerts where id=p_alert_id;
  if not found or not exists(select 1 from private.donors where id=a.donor_id and user_id=auth.uid()) then raise exception 'forbidden' using errcode='42501'; end if;
  desired:=case p_action when 'accept' then 'accepted' when 'decline' then 'declined' when 'withdraw' then 'withdrawn' end;
  if desired is null then raise exception 'invalid_input' using errcode='22023'; end if;
  if a.response=desired then return a.response; end if;
  select * into strict r from public.requests where id=a.request_id;
  if r.status in ('cancelled','expired','fulfilled') then raise exception 'invalid_state'; end if;
  if p_action='withdraw' then
    if a.response<>'accepted' or a.collected_units<>0 or a.screening='failed' then raise exception 'invalid_state'; end if;
    update private.alerts set response='withdrawn',closed_reason=null where id=a.id;
  else
    if p_action='accept' and a.closed_reason='reserved_elsewhere' then raise exception 'already_committed'; end if;
    if a.response<>'pending' or a.offer_expires_at<=t then raise exception 'expired_or_invalid_state'; end if;
    if p_action='accept' then
      select * into strict d from private.donors where id=a.donor_id;
      if not d.available or not d.opted_in or d.restricted then raise exception 'invalid_state'; end if;
      if exists(select 1 from private.alerts where donor_id=d.id and response='accepted' and collected_units=0 and screening<>'failed') then raise exception 'already_committed'; end if;
      update private.alerts set response='accepted',responded_at=t,commitment_expires_at=least(r.expires_at,t+make_interval(secs=>r.commitment_ttl_seconds)) where id=a.id;
      for other in select distinct request_id from private.alerts where donor_id=d.id and response='pending' and id<>a.id order by request_id loop
        update private.alerts set response='closed',closed_reason='reserved_elsewhere' where donor_id=d.id and request_id=other.request_id and response='pending';
        perform private.recompute(other.request_id,t);
      end loop;
    else
      update private.alerts set response='declined',responded_at=t where id=a.id;
    end if;
  end if;
  perform private.log_event(r.id,case when p_action='withdraw' then 'donor_withdrawn' else 'donor_response' end,t,jsonb_build_object('alert_id',a.id,'status',desired),true);
  perform private.recompute(r.id,t);
  return desired;
end $$;

create function public.set_availability(p_available boolean,p_opted_in boolean,p_generation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; donor uuid;
begin
  t:=private.begin_mutation('donor',p_generation);
  if p_available is null or p_opted_in is null then raise exception 'invalid_input' using errcode='22023'; end if;
  select id into donor from private.donors where user_id=auth.uid();
  if not found then raise exception 'forbidden' using errcode='42501'; end if;
  update private.donors set available=p_available,opted_in=p_opted_in where id=donor;
  perform private.process_due(t);
end $$;

create function public.screen(p_alert_id uuid,p_result text,p_generation uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; a private.alerts; r public.requests;
begin
  t:=private.begin_mutation('coordinator',p_generation);
  select * into a from private.alerts where id=p_alert_id;
  select * into r from public.requests where id=a.request_id and created_by=auth.uid();
  if r.id is null then raise exception 'forbidden' using errcode='42501'; end if;
  if p_result is null or p_result not in ('passed','failed') then raise exception 'invalid_input' using errcode='22023'; end if;
  if a.screening=p_result then return a.screening; end if;
  if r.status in ('cancelled','expired','fulfilled') or a.response<>'accepted' or a.collected_units<>0 or a.screening<>'not_recorded' or a.commitment_expires_at<=t then raise exception 'invalid_state'; end if;
  update private.alerts set screening=p_result where id=a.id;
  perform private.log_event(r.id,'screening_recorded',t,jsonb_build_object('alert_id',a.id,'status',p_result),true);
  perform private.recompute(r.id,t);
  return p_result;
end $$;

create function public.record_collection(p_alert_id uuid,p_units integer,p_generation uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; a private.alerts; r public.requests; collected integer;
begin
  t:=private.begin_mutation('coordinator',p_generation);
  select * into a from private.alerts where id=p_alert_id;
  select * into r from public.requests where id=a.request_id and created_by=auth.uid();
  if r.id is null then raise exception 'forbidden' using errcode='42501'; end if;
  if p_units is null or p_units not between 1 and 10 then raise exception 'invalid_input' using errcode='22023'; end if;
  if a.collected_units>0 then
    if a.collected_units=p_units then return a.collected_units; end if;
    raise exception 'conflicting_retry';
  end if;
  if r.status in ('cancelled','expired','fulfilled') or a.response<>'accepted' or a.screening<>'passed' or a.commitment_expires_at<=t then raise exception 'invalid_state'; end if;
  select coalesce(sum(collected_units),0) into collected from private.alerts where request_id=r.id;
  if collected+p_units>r.units_required then raise exception 'invalid_units'; end if;
  update private.alerts set collected_units=p_units where id=a.id;
  perform private.log_event(r.id,'collection_recorded',t,jsonb_build_object('alert_id',a.id,'units',p_units),true);
  perform private.recompute(r.id,t);
  return p_units;
end $$;

create function public.request_action(p_request_id uuid,p_action text,p_generation uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; r public.requests;
begin
  t:=private.begin_mutation('coordinator',p_generation);
  select * into r from public.requests where id=p_request_id and created_by=auth.uid();
  if not found then raise exception 'forbidden' using errcode='42501'; end if;
  if p_action='cancel' then
    if r.status='cancelled' then return r.status; end if;
    if r.status in ('expired','fulfilled') then raise exception 'invalid_state'; end if;
    perform private.close_request(r.id,'cancelled',t,true);
  elsif p_action='reopen' then
    -- Retrying a successful reopen while searching/paused is harmless.
    if r.status in ('searching','paused') then return r.status; end if;
    if r.status<>'exhausted' then raise exception 'invalid_state'; end if;
    perform private.recompute(r.id,t,true);
  else raise exception 'invalid_input' using errcode='22023';
  end if;
  return (select status from public.requests where id=r.id);
end $$;

create function public.advance_clock(p_expected_now timestamptz,p_generation uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; target timestamptz; boundary timestamptz;
begin
  t:=private.begin_mutation('coordinator',p_generation);
  if (select mode from private.demo_settings where id=1)<>'manual' then raise exception 'invalid_mode'; end if;
  if p_expected_now is distinct from t then raise exception 'stale_clock'; end if;
  target:=t+interval '60 seconds';
  loop
    select min(due) into boundary from (
      select expires_at due from public.requests where status not in ('cancelled','expired','fulfilled')
      union all select next_wave_at from public.requests where status='searching'
      union all select offer_expires_at from private.alerts where response='pending'
      union all select commitment_expires_at from private.alerts where response='accepted' and collected_units=0 and screening<>'failed'
    ) times where due>t and due<=target;
    exit when boundary is null;
    t:=boundary;
    update private.demo_settings set logical_now=t where id=1;
    perform private.process_due(t);
  end loop;
  update private.demo_settings set logical_now=target where id=1;
  perform private.process_due(target);
  return target;
end $$;

create function public.process_due_now(p_generation uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  t:=private.begin_mutation('coordinator',p_generation);
  if (select mode from private.demo_settings where id=1)<>'live' then raise exception 'invalid_mode'; end if;
  return t;
end $$;

create function public.reset_demo(p_expected_generation uuid,p_mode text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s private.demo_settings; new_generation uuid:=gen_random_uuid(); t timestamptz;
begin
  perform private.acquire_demo_lock();
  if auth.uid() is null or not private.has_role('coordinator') then raise exception 'forbidden' using errcode='42501'; end if;
  select * into strict s from private.demo_settings where id=1;
  if not s.demo_enabled then raise exception 'demo_disabled'; end if;
  if s.generation is distinct from p_expected_generation then raise exception 'stale_generation'; end if;
  if p_mode is null or p_mode not in ('manual','live') then raise exception 'invalid_input' using errcode='22023'; end if;
  t:=case when p_mode='manual' then '2026-01-01T00:00:00Z'::timestamptz else clock_timestamp() end;
  -- Clear domain state only; Auth/profiles and fixture user mappings survive.
  delete from public.audit_events where id is not null;
  delete from private.alerts where id is not null;
  delete from public.waves where id is not null;
  delete from public.requests where id is not null;
  perform private.restore_seed_fixtures();
  update private.demo_settings set mode=p_mode,logical_now=t,generation=new_generation,last_successful_execution_at=null where id=1;
  perform private.log_event(null,'demo_reset',t,jsonb_build_object('mode',p_mode),true);
  return new_generation;
end $$;

-- Nothing in the private schema is callable through a browser role.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
  end loop;
end $$;
revoke all on function public.create_request(uuid,text,integer,integer,text,uuid,uuid),public.respond(uuid,text,uuid),
  public.set_availability(boolean,boolean,uuid),public.screen(uuid,text,uuid),public.record_collection(uuid,integer,uuid),
  public.request_action(uuid,text,uuid),public.advance_clock(timestamptz,uuid),public.process_due_now(uuid),public.reset_demo(uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.create_request(uuid,text,integer,integer,text,uuid,uuid),public.respond(uuid,text,uuid),
  public.set_availability(boolean,boolean,uuid),public.screen(uuid,text,uuid),public.record_collection(uuid,integer,uuid),
  public.request_action(uuid,text,uuid),public.advance_clock(timestamptz,uuid),public.process_due_now(uuid),public.reset_demo(uuid,text)
  to authenticated;
