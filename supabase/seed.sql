-- Generated entry point: fixture payload is versioned in the private restoration migration.
-- Trusted local setup only; future reset RPC will clear the run and rotate its generation.
begin;
select private.acquire_demo_lock();
select private.restore_seed_fixtures();
insert into private.demo_settings(id, mode, logical_now, generation)
values (1, 'manual', '2026-01-01T00:00:00Z', gen_random_uuid())
on conflict (id) do nothing;
commit;
