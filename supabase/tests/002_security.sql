\set ON_ERROR_STOP on
begin;
-- Seed one row in every table so zero-row RLS assertions are meaningful.
insert into auth.users(id) values ('90000000-0000-4000-8000-000000000001');
insert into public.profiles values ('90000000-0000-4000-8000-000000000001','coordinator');
insert into public.requests(id,created_by,facility_id,blood_group,units_required,response_target,urgency,status,current_wave,created_at,expires_at,updated_at,generation,create_key)
select '30000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','O-',2,2,'urgent','searching',1,logical_now,logical_now+interval '30 minutes',logical_now,generation,gen_random_uuid() from private.demo_settings;
insert into public.waves(id,request_id,wave_index,radius_m,sent_at) values ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',1,3000,'2026-01-01');
insert into private.alerts(request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at) values ('30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',3800,'2026-01-01','2026-01-01T00:03:00Z');
insert into public.audit_events(request_id,actor_kind,event_type,business_at,generation) select id,'system','wave_dispatched',created_at,generation from public.requests;

-- Test default privileges on future objects too; all probes roll back.
create table public.m2_default_probe(id integer);
create function public.m2_default_probe() returns integer language sql as 'select 1';
do $$
declare r text; t record; p text; denied boolean; row_count integer;
begin
  foreach r in array array['anon','authenticated'] loop
    if has_schema_privilege(r,'private','USAGE') or has_schema_privilege(r,'public','CREATE') then raise exception 'FAIL: schema privilege leak for %',r; end if;
    if has_function_privilege(r,'private.acquire_demo_lock()','EXECUTE') or has_function_privilege(r,'private.restore_seed_fixtures()','EXECUTE') or has_function_privilege(r,'public.m2_default_probe()','EXECUTE') then raise exception 'FAIL: function EXECUTE leak for %',r; end if;
    if has_table_privilege(r,'public.m2_default_probe','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'FAIL: future table default grants for %',r; end if;
    for t in select n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where c.relkind='r' and ((n.nspname='public' and c.relname in ('profiles','facilities','requests','waves','audit_events')) or n.nspname='private')
    loop
      if not t.relrowsecurity then raise exception 'FAIL: RLS not enabled on %',t.relname; end if;
      foreach p in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
        if has_table_privilege(r,format('%I.%I',t.nspname,t.relname),p) then raise exception 'FAIL: % has % on %',r,p,t.relname; end if;
      end loop;
      execute format('set local role %I',r);
      denied := false;
      begin execute format('select count(*) from %I.%I',t.nspname,t.relname) into row_count; exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'FAIL: raw read permitted'; end if;
      denied := false;
      begin execute format('delete from %I.%I',t.nspname,t.relname); exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'FAIL: raw delete permitted'; end if;
      denied := false;
      begin execute format('truncate %I.%I',t.nspname,t.relname); exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'FAIL: truncate permitted'; end if;
      execute 'reset role';
    end loop;
    execute format('set local role %I',r);
    denied:=false;
    begin perform private.restore_seed_fixtures(); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'FAIL: restoration callable'; end if;
    denied:=false;
    begin perform private.acquire_demo_lock(); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'FAIL: lock callable'; end if;
    execute 'reset role';
    raise notice 'PASS: % actual raw read/delete/truncate/helper calls and catalog grants deny access',r;
  end loop;
end $$;
-- Test RLS independently from ACLs: deliberately grant DML inside this rolled-back test.
grant usage on schema private to anon, authenticated;
grant select,insert,update,delete on public.profiles,public.facilities,public.requests,public.waves,public.audit_events,private.donors,private.alerts,private.demo_settings to anon,authenticated;
do $$
declare r text; t record; total integer; denied boolean;
begin
  foreach r in array array['anon','authenticated'] loop
    for t in select n.nspname,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where c.relkind='r' and ((n.nspname='public' and c.relname in ('profiles','facilities','requests','waves','audit_events')) or n.nspname='private')
    loop
      execute format('set local role %I',r);
      execute format('select count(*) from %I.%I',t.nspname,t.relname) into total;
      if total<>0 then raise exception 'FAIL: RLS exposes %',t.relname; end if;
      execute format('delete from %I.%I',t.nspname,t.relname);
      get diagnostics total = row_count;
      if total<>0 then raise exception 'FAIL: RLS permits delete on %',t.relname; end if;
      execute 'reset role';
    end loop;
    execute format('set local role %I',r);
    denied:=false;
    begin insert into public.facilities(id,label,lat,lon,source) values (gen_random_uuid(),'Forbidden',0,0,'fictional'); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'FAIL: RLS permits insert'; end if;
    update public.profiles set role='coordinator';
    get diagnostics total = row_count;
    if total<>0 then raise exception 'FAIL: RLS permits self-role elevation'; end if;
    execute 'reset role';
    raise notice 'PASS: % RLS fails closed even with temporary DML grants',r;
  end loop;
end $$;
rollback;
\echo PASS: M2 ACL/default-privilege/RLS tests; no grants or identities retained.
