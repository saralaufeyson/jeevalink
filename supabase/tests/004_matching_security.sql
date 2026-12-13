\set ON_ERROR_STOP on
begin;
create function pg_temp.assert_m4(ok boolean,label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label; end if; raise notice 'PASS: %',label; end $$;
do $$
declare f record; total integer:=0;
begin
  for f in select p.* from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('create_request','respond','set_availability','screen','record_collection','request_action','advance_clock','process_due_now','reset_demo') loop
    total:=total+1;
    if not f.prosecdef or not ('search_path=""'=any(f.proconfig)) or has_function_privilege('anon',f.oid,'EXECUTE')
      or not has_function_privilege('authenticated',f.oid,'EXECUTE') then raise exception 'Unsafe mutation grant/definer'; end if;
  end loop;
  if total<>9 then raise exception 'Missing M4 RPC'; end if;
  if (select demo_enabled from private.demo_settings where id=1) is not true then raise exception 'Test workspace not explicitly enabled'; end if;
end $$;
insert into public.requests(id,created_by,facility_id,blood_group,units_required,response_target,urgency,status,current_wave,created_at,expires_at,updated_at,generation,create_key)
select '91000000-0000-4000-8000-000000000001',user_id,'10000000-0000-4000-8000-000000000001','O-',2,2,'urgent','searching',1,s.logical_now,s.logical_now+interval '30 minutes',s.logical_now,s.generation,gen_random_uuid()
from public.profiles cross join private.demo_settings s where role='coordinator' order by user_id limit 1;
select pg_temp.assert_m4((select count(*)=0 from private.match_candidates('91000000-0000-4000-8000-000000000001',3000)), 'production matcher: empty 3 km');
select pg_temp.assert_m4((select array_agg(distance_m)=array[3800,4400] from private.match_candidates('91000000-0000-4000-8000-000000000001',5000)), 'production matcher: 5 km A/B');
select pg_temp.assert_m4((select array_agg(distance_m)=array[3800,4400,7500] from private.match_candidates('91000000-0000-4000-8000-000000000001',10000)), 'production matcher: 10 km A/B/C');
select pg_temp.assert_m4(private.distance_m(0,0,0,0)=0 and private.distance_m(0,0,0,180)=20015087 and private.distance_m(null,0,0,0) is null,'coincident, antipodal and missing coordinates');
select pg_temp.assert_m4(private.distance_m(0,0,0,degrees(3000.49/6371000.0))=3000 and private.distance_m(0,0,0,degrees(3000.51/6371000.0))=3001,'canonical rounding around half metre');
savepoint fixtures;
update private.donors set available=false;
update private.donors set available=true,blood_group='O-' where alias between 'Demo Donor 004' and 'Demo Donor 012';
select pg_temp.assert_m4((select array_agg(distance_m)=array[2999,3000] from private.match_candidates('91000000-0000-4000-8000-000000000001',3000)),'production inclusive 3 km');
select pg_temp.assert_m4((select array_agg(distance_m)=array[2999,3000,3001,4999,5000] from private.match_candidates('91000000-0000-4000-8000-000000000001',5000)),'production inclusive 5 km');
select pg_temp.assert_m4((select array_agg(distance_m)=array[2999,3000,3001,4999,5000,5001,9999,10000] from private.match_candidates('91000000-0000-4000-8000-000000000001',10000)),'production inclusive 10 km');
update private.donors set available=false;
update private.donors set available=true,blood_group='O-' where alias in ('Demo Donor 013','Demo Donor 014');
select pg_temp.assert_m4((select array_agg(donor_id)=array['20000000-0000-4000-8000-000000000013','20000000-0000-4000-8000-000000000014']::uuid[] from private.match_candidates('91000000-0000-4000-8000-000000000001',5000)),'production stable UUID tie order');
rollback to fixtures;
-- These near-centre fixtures each fail a different ordinary predicate.
select pg_temp.assert_m4(not exists(select 1 from private.match_candidates('91000000-0000-4000-8000-000000000001',10000) c join private.donors d on d.id=c.donor_id where d.alias between 'Demo Donor 015' and 'Demo Donor 021'),'production group/availability/opt-in/restriction/missing/outside exclusions');
rollback;
\echo PASS: M4 production distance, matching predicates and mutation grants.
