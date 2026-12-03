-- Popstop, Teil 11: verwaiste Konten aufräumen. Nach 0010 ausführen. Nur Popstop-Konten, Tresenschicht bleibt unberührt.
-- „Verwaist“: Konto über die Popstop-Anmeldung angelegt (user_metadata.app = 'popstop'), seit mehr als 2 Tagen ohne
-- Popstop-Profil, also die Registrierung nie abgeschlossen (typisch für Bots und Abbrüche).
create or replace function popstop.cleanup_orphans() returns integer
language plpgsql security definer set search_path = popstop, auth, pg_temp as $$
declare n integer;
begin
  with gone as (
    delete from auth.users u
     where u.raw_user_meta_data ->> 'app' = 'popstop'
       and u.created_at < now() - interval '2 days'
       and not exists (select 1 from popstop.profiles p where p.id = u.id)
    returning 1)
  select count(*) into n from gone;
  return n;
end $$;
revoke all on function popstop.cleanup_orphans() from public, anon, authenticated;

-- Täglich um 03:17 Uhr (UTC), falls pg_cron aktiv ist (Dashboard: Database → Extensions → pg_cron).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'popstop-orphans';
    perform cron.schedule('popstop-orphans', '17 3 * * *', 'select popstop.cleanup_orphans()');
  else
    raise notice 'pg_cron ist nicht aktiv: die Funktion popstop.cleanup_orphans() lässt sich auch von Hand aufrufen.';
  end if;
end $$;
