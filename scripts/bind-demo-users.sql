\set ON_ERROR_STOP on
-- Supply four existing Auth UUIDs via psql -v; no passwords or keys in this script.
-- Run as the trusted database operator. Never expose this operation as an RPC.
begin;
select private.acquire_demo_lock();
create temporary table demo_bindings(user_id uuid primary key, role text not null, donor_id uuid unique) on commit drop;
insert into demo_bindings values
  (:'coordinator_id'::uuid,'coordinator',null),
  (:'donor_a_id'::uuid,'donor','20000000-0000-4000-8000-000000000001'),
  (:'donor_b_id'::uuid,'donor','20000000-0000-4000-8000-000000000002'),
  (:'donor_c_id'::uuid,'donor','20000000-0000-4000-8000-000000000003');
do $$ begin
  if exists(select 1 from demo_bindings b left join auth.users u on u.id=b.user_id where u.id is null) then raise exception 'All four Auth accounts must exist'; end if;
  if exists(select 1 from demo_bindings b join public.profiles p using(user_id) where p.role<>b.role) then raise exception 'Refusing to change an existing role'; end if;
  if exists(select 1 from demo_bindings b join private.donors d on (d.id=b.donor_id or d.user_id=b.user_id)
    where (d.user_id is not null and d.user_id<>b.user_id) or d.id is distinct from b.donor_id) then raise exception 'Refusing to replace an existing donor mapping'; end if;
  if (select count(*) from private.donors d join demo_bindings b on b.donor_id=d.id) <> 3 then raise exception 'Seed A/B/C donors first'; end if;
end $$;
insert into public.profiles(user_id,role) select user_id,role from demo_bindings on conflict(user_id) do nothing;
update private.donors d set user_id=b.user_id from demo_bindings b where b.donor_id=d.id;
commit;
