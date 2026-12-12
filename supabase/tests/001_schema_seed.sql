\set ON_ERROR_STOP on
begin;
create function pg_temp.assert_true(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;
create function pg_temp.expect_error(statement text, expected_state text, label text) returns void language plpgsql as $$
declare actual_state text;
begin
  begin execute statement;
  exception when others then get stacked diagnostics actual_state = returned_sqlstate;
  end;
  if actual_state is distinct from expected_state then
    raise exception 'FAIL: %; expected SQLSTATE %, got %', label, expected_state, coalesce(actual_state, 'success');
  end if;
  raise notice 'PASS: %', label;
end $$;
-- A test-only Haversine calculation verifies stored coordinates; no application matcher yet.
create function pg_temp.distance_m(a_lat double precision, a_lon double precision, b_lat double precision, b_lon double precision)
returns integer language sql immutable strict as $$
  select floor(2 * 6371000 * asin(sqrt(least(1.0, greatest(0.0,
    power(sin(radians(b_lat-a_lat)/2),2) + cos(radians(a_lat))*cos(radians(b_lat))*power(sin(radians(b_lon-a_lon)/2),2)
  )))) + 0.5)::integer;
$$;
create temporary view candidates as
select d.*, pg_temp.distance_m(f.lat, f.lon, d.lat, d.lon) as distance_m
from private.donors d cross join public.facilities f
where f.id = '10000000-0000-4000-8000-000000000001'
  and d.blood_group = 'O-' and d.opted_in and d.available and not d.restricted
  and d.lat is not null and d.lon is not null
  and not exists (select 1 from private.alerts a where a.donor_id = d.id
    and a.response = 'accepted' and a.collected_units = 0 and a.screening <> 'failed');
select pg_temp.assert_true((select count(*) = 500 and count(distinct id) = 500 and count(distinct alias) = 500 and bool_and(synthetic) from private.donors), '500 unique synthetic donors');
select pg_temp.assert_true((select count(distinct blood_group) = 8 from private.donors), 'all eight blood groups');
select pg_temp.assert_true((select count(*) = 3 and bool_and(source = 'fictional') from public.facilities), 'three fictional anchors');
select pg_temp.assert_true((select count(*) = 0 from candidates where distance_m <= 3000), '3 km: zero qualifying donors');
select pg_temp.assert_true((select array_agg(alias order by distance_m,id) = array['Demo Donor 001','Demo Donor 002'] from candidates where distance_m <= 5000), '5 km: A and B only');
select pg_temp.assert_true((select array_agg(alias order by distance_m,id) = array['Demo Donor 001','Demo Donor 002','Demo Donor 003'] from candidates where distance_m <= 10000), '10 km: A, B and C only');
select pg_temp.assert_true((select array_agg(distance_m order by id) = array[3800,4400,7500] from candidates where distance_m <= 10000), 'A/B/C canonical distances');
select pg_temp.assert_true((select array_agg(pg_temp.distance_m(f.lat,f.lon,d.lat,d.lon) order by d.id) = array[2999,3000,3001,4999,5000,5001,9999,10000,10001]
 from private.donors d cross join public.facilities f where d.alias between 'Demo Donor 004' and 'Demo Donor 012' and f.id = '10000000-0000-4000-8000-000000000001'), 'all nine canonical ring boundary fixtures');
select pg_temp.assert_true((select count(*) = 1 and bool_and(mode = 'manual' and logical_now = '2026-01-01T00:00:00Z' and last_successful_execution_at is null) from private.demo_settings), 'initial manual clock');


-- Change eligibility only within a rolled-back isolated scenario, never the default seed.
savepoint boundary_scenario;
update private.donors set available=false;
update private.donors set available=true,blood_group='O-' where alias between 'Demo Donor 004' and 'Demo Donor 012';
select pg_temp.assert_true((select array_agg(distance_m order by distance_m,id) = array[2999,3000] from candidates where distance_m <= 3000), 'inclusive SQL 3 km boundary');
select pg_temp.assert_true((select array_agg(distance_m order by distance_m,id) = array[2999,3000,3001,4999,5000] from candidates where distance_m <= 5000), 'inclusive SQL 5 km boundary');
select pg_temp.assert_true((select array_agg(distance_m order by distance_m,id) = array[2999,3000,3001,4999,5000,5001,9999,10000] from candidates where distance_m <= 10000), 'inclusive SQL 10 km boundary');
update private.donors set available=false;
update private.donors set available=true,blood_group='O-' where alias in ('Demo Donor 013','Demo Donor 014');
select pg_temp.assert_true((select array_agg(alias order by distance_m,id) = array['Demo Donor 013','Demo Donor 014'] from candidates where distance_m <= 5000), 'SQL tie ordering by stable donor UUID');
rollback to boundary_scenario;

-- Temporary identities test FKs/mapping preservation only, not Auth implementation.
insert into auth.users(id) values ('90000000-0000-4000-8000-000000000001'),('90000000-0000-4000-8000-000000000002'),('90000000-0000-4000-8000-000000000003'),('90000000-0000-4000-8000-000000000004');
insert into public.profiles(user_id,role) values ('90000000-0000-4000-8000-000000000001','coordinator'),('90000000-0000-4000-8000-000000000002','donor'),('90000000-0000-4000-8000-000000000003','donor'),('90000000-0000-4000-8000-000000000004','donor');
update private.donors set user_id = ('90000000-0000-4000-8000-' || lpad((right(id::text,12)::integer + 1)::text,12,'0'))::uuid where alias in ('Demo Donor 001','Demo Donor 002','Demo Donor 003');
create temporary table original_donors as select * from private.donors;
create temporary table original_facilities as select * from public.facilities;
create temporary table original_settings as select * from private.demo_settings;
do $$
begin
  for i in 1..10 loop
    update private.donors set available = false, lat = 0 where alias = 'Demo Donor 001';
    update public.facilities set label = 'Changed fixture label';
    perform private.restore_seed_fixtures();
    perform pg_temp.assert_true(not exists ((select * from private.donors except select * from original_donors) union all (select * from original_donors except select * from private.donors)), 'restoration ' || i || ': all donor fields and A/B/C mappings identical');
    perform pg_temp.assert_true(not exists ((select * from public.facilities except select * from original_facilities) union all (select * from original_facilities except select * from public.facilities)), 'restoration ' || i || ': facilities identical');
    perform pg_temp.assert_true((select array_agg(alias order by distance_m,id) = array['Demo Donor 001','Demo Donor 002','Demo Donor 003'] from candidates where distance_m <= 10000), 'restoration ' || i || ': eligibility identical');
  end loop;
end $$;
select pg_temp.assert_true((select count(*) = 4 from public.profiles), 'restoration preserves coordinator and donor profiles');
select pg_temp.assert_true(not exists (select * from private.demo_settings except select * from original_settings), 'fixture helper does not impersonate reset/time/generation lifecycle');
select pg_temp.expect_error($q$update public.profiles set role='admin'$q$, '23514', 'invalid role rejected');
select pg_temp.expect_error($q$update private.donors set blood_group='X'$q$, '23514', 'invalid blood group rejected');
select pg_temp.expect_error($q$update private.donors set synthetic=false$q$, '23514', 'real donor flag rejected');
select pg_temp.expect_error($q$update private.donors set lat=91$q$, '23514', 'latitude out of range rejected');
select pg_temp.expect_error($q$update private.donors set lon=-181$q$, '23514', 'longitude out of range rejected');
select pg_temp.expect_error($q$update private.donors set lat='NaN'::float8$q$, '23514', 'NaN coordinates rejected');
select pg_temp.expect_error($q$update public.facilities set lon='Infinity'::float8$q$, '23514', 'infinite facility coordinate rejected');
select pg_temp.expect_error($q$update private.donors set user_id='90000000-0000-4000-8000-000000000002' where alias='Demo Donor 004'$q$, '23505', 'one donor per user mapping');
select pg_temp.expect_error($q$update private.donors set user_id='99999999-0000-4000-8000-000000000001' where alias='Demo Donor 004'$q$, '23503', 'unknown profile mapping rejected');
select pg_temp.expect_error($q$update private.demo_settings set id=2$q$, '23514', 'settings singleton enforced');
select pg_temp.expect_error($q$update private.demo_settings set mode='fast'$q$, '23514', 'invalid clock mode rejected');

insert into public.requests(id,created_by,facility_id,blood_group,units_required,response_target,urgency,status,current_wave,next_wave_at,created_at,expires_at,updated_at,generation,create_key)
select ('30000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,'90000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','O-',2,2,'urgent','searching',1,'2026-01-01T00:01:00Z','2026-01-01T00:00:00Z','2026-01-01T00:30:00Z','2026-01-01T00:00:00Z',generation,gen_random_uuid()
from private.demo_settings cross join generate_series(1,2) n;
insert into public.waves(id,request_id,wave_index,radius_m,sent_at)
select ('40000000-0000-4000-8000-' || right(id::text,12))::uuid,id,1,3000,created_at from public.requests;
select pg_temp.expect_error($q$select private.restore_seed_fixtures()$q$, '55000', 'restore refuses an existing request run');
select pg_temp.expect_error($q$update public.requests set units_required=0$q$, '23514', 'zero units rejected');
select pg_temp.expect_error($q$update public.requests set units_required=11$q$, '23514', 'over-limit units rejected');
select pg_temp.expect_error($q$update public.requests set response_target=0$q$, '23514', 'invalid response target rejected');
select pg_temp.expect_error($q$update public.requests set component='platelets'$q$, '23514', 'other components rejected');
select pg_temp.expect_error($q$update public.requests set status='done'$q$, '23514', 'invalid request state rejected');
select pg_temp.expect_error($q$update public.requests set status='paused'$q$, '23514', 'paused request cannot retain expansion deadline');
select pg_temp.expect_error($q$update public.requests set current_wave=3$q$, '23514', 'third wave cannot retain expansion deadline');
select pg_temp.expect_error($q$update public.requests set expires_at=created_at$q$, '23514', 'invalid request deadline rejected');
select pg_temp.expect_error($q$update public.requests set offer_ttl_seconds=0$q$, '23514', 'nonpositive duration rejected');
select pg_temp.expect_error($q$update public.requests set create_key='70000000-0000-4000-8000-000000000001'$q$, '23505', 'duplicate creation key rejected');
select pg_temp.expect_error($q$insert into public.waves(request_id,wave_index,radius_m,sent_at) select request_id,wave_index,radius_m,sent_at from public.waves limit 1$q$, '23505', 'duplicate wave rejected');
select pg_temp.expect_error($q$update public.waves set radius_m=5000$q$, '23514', 'wave/radius mismatch rejected');

insert into private.alerts(id,request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at)
select '50000000-0000-4000-8000-000000000001',request_id,id,'20000000-0000-4000-8000-000000000001',3800,sent_at,sent_at+interval '180 seconds' from public.waves where id='40000000-0000-4000-8000-000000000001';
select pg_temp.expect_error($q$insert into private.alerts(request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at) select request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at from private.alerts$q$, '23505', 'duplicate request/donor alert rejected');
select pg_temp.expect_error($q$update private.alerts set wave_id='40000000-0000-4000-8000-000000000002'$q$, '23503', 'cross-request wave linkage rejected');
select pg_temp.expect_error($q$update private.alerts set response='yes'$q$, '23514', 'invalid response rejected');
select pg_temp.expect_error($q$update private.alerts set distance_m=-1$q$, '23514', 'negative distance rejected');
select pg_temp.expect_error($q$update private.alerts set offer_expires_at=sent_at$q$, '23514', 'empty offer lifetime rejected');
select pg_temp.expect_error($q$update private.alerts set screening='passed'$q$, '23514', 'pending offer cannot be screened');
select pg_temp.expect_error($q$update private.alerts set collected_units=1$q$, '23514', 'acceptance/screening required for collection');
select pg_temp.expect_error($q$update private.alerts set response='accepted'$q$, '23514', 'acceptance requires response and commitment times');
update private.alerts set response='accepted',responded_at=sent_at+interval '1 second',commitment_expires_at=sent_at+interval '600 seconds';
select pg_temp.assert_true((select sum(collected_units)=0 from private.alerts), 'acceptance never implies collection');
select pg_temp.expect_error($q$insert into private.alerts(request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at,response,responded_at,commitment_expires_at) select '30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',donor_id,distance_m,sent_at,offer_expires_at,response,responded_at,commitment_expires_at from private.alerts$q$, '23505', 'cross-request active reservation rejected');
update private.alerts set screening='failed';
insert into private.alerts(id,request_id,wave_id,donor_id,distance_m,sent_at,offer_expires_at,response,responded_at,commitment_expires_at)
select '50000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',donor_id,distance_m,sent_at,offer_expires_at,response,responded_at,commitment_expires_at from private.alerts;
select pg_temp.assert_true((select count(*)=2 from private.alerts), 'failed screening releases unique reservation');
select pg_temp.expect_error($q$update private.alerts set collected_units=1 where screening='failed'$q$, '23514', 'failed screening cannot collect');
update private.alerts set screening='passed',collected_units=1 where id='50000000-0000-4000-8000-000000000002';
select pg_temp.expect_error($q$update private.alerts set response='withdrawn' where collected_units>0$q$, '23514', 'collected participation cannot withdraw');
select pg_temp.expect_error($q$update private.alerts set response='expired' where collected_units>0$q$, '23514', 'collected participation cannot expire');

insert into public.audit_events(request_id,actor_user_id,actor_kind,event_type,business_at,details,generation)
select id,created_by,'coordinator','request_created',created_at,'{"count":0,"status":"searching"}',generation from public.requests limit 1;
select pg_temp.expect_error($q$update public.audit_events set details='{"phone":"forbidden"}'$q$, '23514', 'unlisted audit keys rejected');
select pg_temp.expect_error($q$update public.audit_events set details='{"reason":"free clinical text"}'$q$, '23514', 'free-text audit reason rejected');
select pg_temp.expect_error($q$update public.audit_events set details='{"reason":null}'$q$, '23514', 'null audit values cannot bypass allowlist checks');
select pg_temp.expect_error($q$update public.audit_events set request_id=null$q$, '23514', 'only reset events may omit request');
select pg_temp.expect_error($q$update public.audit_events set event_type='tick'$q$, '23514', 'heartbeat audit noise rejected');

select private.acquire_demo_lock();
select pg_temp.assert_true(exists(select 1 from pg_catalog.pg_locks where pid=pg_backend_pid() and locktype='advisory' and classid=1246055499 and objid=1 and granted), 'shared transaction advisory lock held');
select pg_temp.assert_true(current_setting('lock_timeout')='0', 'lock helper restores caller timeout');
rollback;
\echo PASS: seed, restoration and schema integrity tests (all test mutations rolled back).
