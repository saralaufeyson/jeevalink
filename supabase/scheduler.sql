-- Operator-only setup, after migrations. Never expose cron through the Data API.
-- Same postgres owner + same name updates the existing job rather than adding one.
begin;
do $$ begin
  if current_user <> 'postgres' then raise exception 'Run scheduler setup as postgres'; end if;
end $$;
create extension if not exists pg_cron;
revoke all on schema cron from public,anon,authenticated,service_role;
revoke all on all functions in schema cron from public,anon,authenticated,service_role;
select cron.schedule('jeevalink-live-tick','* * * * *','select private.tick_live();');
select cron.alter_job(jobid, active := true) from cron.job where jobname='jeevalink-live-tick';
do $$ begin
  if (select count(*) from cron.job where jobname='jeevalink-live-tick') <> 1 then
    raise exception 'Expected exactly one JeevaLink scheduler job';
  end if;
end $$;
commit;
