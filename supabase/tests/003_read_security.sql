\set ON_ERROR_STOP on
begin;
do $$
declare r text; t record; f record; privilege text;
begin
  foreach r in array array['anon','authenticated'] loop
    if has_schema_privilege(r,'private','USAGE') or has_schema_privilege(r,'public','CREATE') then raise exception 'schema access leak'; end if;
    for t in select schemaname,tablename from pg_tables where (schemaname='public' and tablename in ('profiles','facilities','requests','waves','audit_events')) or schemaname='private' loop
      foreach privilege in array array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
        if has_table_privilege(r,format('%I.%I',t.schemaname,t.tablename),privilege) then raise exception 'write privilege leak'; end if;
      end loop;
      if (r='anon' or t.schemaname='private') and has_table_privilege(r,format('%I.%I',t.schemaname,t.tablename),'SELECT') then raise exception 'private read leak'; end if;
      if not (select c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=t.schemaname and c.relname=t.tablename) then raise exception 'RLS disabled'; end if;
    end loop;
    for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' loop
      if has_function_privilege(r,f.oid,'EXECUTE') then raise exception 'private helper execution leak'; end if;
    end loop;
    if has_function_privilege(r,'public.get_my_inbox()','EXECUTE') <> (r='authenticated') then raise exception 'inbox execution grant incorrect'; end if;
    if has_function_privilege(r,'public.get_demo_settings()','EXECUTE') <> (r='authenticated') then raise exception 'settings execution grant incorrect'; end if;
    if has_function_privilege(r,'public.get_coordinator_snapshot(uuid)','EXECUTE') <> (r='authenticated') then raise exception 'snapshot execution grant incorrect'; end if;
  end loop;
  if has_table_privilege('authenticated','public.audit_events','SELECT') or has_column_privilege('authenticated','public.audit_events','details','SELECT') then raise exception 'raw audit details readable'; end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='private' and p.proname='has_role' or n.nspname='public' and p.proname in ('get_demo_settings','get_my_inbox','get_coordinator_snapshot')) and (not p.prosecdef or not ('search_path=""'=any(p.proconfig)))) then raise exception 'definer search_path not locked'; end if;
  raise notice 'PASS: M3 least-privilege grants, private helper denial, RLS and definer search paths';
end $$;
rollback;
