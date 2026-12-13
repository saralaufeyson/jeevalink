-- M5: Cron calls the same serialized M4 engine; no duplicated lifecycle logic.
create function private.tick_live() returns void
language plpgsql security invoker set search_path = '' as $$
declare business_now timestamptz;
begin
  perform private.acquire_demo_lock();
  if (select mode from private.demo_settings where id=1) <> 'live' then return; end if;
  business_now := clock_timestamp();
  perform private.process_due(business_now);
  -- Same transaction: any failure rolls back processing and the success timestamp.
  update private.demo_settings set last_successful_execution_at=clock_timestamp() where id=1;
end $$;
revoke all on function private.tick_live() from public,anon,authenticated,service_role;
