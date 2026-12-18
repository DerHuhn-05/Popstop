-- Popstop, Teil 14: alles für den Abgleich in einem Aufruf (statt vier). Nach 0013 ausführen. Nur Schema "popstop".
-- Die App nutzt die Funktion, sobald es sie gibt; vorher fragt sie wie bisher einzeln.
create or replace function popstop.sync_all() returns jsonb
language sql stable security definer set search_path = popstop, storage, pg_temp as $$
  select jsonb_build_object(
    'feed', coalesce((select jsonb_agg(to_jsonb(f)) from popstop.feed() f), '[]'::jsonb),
    'overview', popstop.friend_overview(),
    'social', popstop.social(),
    'capacity', popstop.photo_capacity()
  );
$$;
revoke all on function popstop.sync_all() from public, anon;
grant execute on function popstop.sync_all() to authenticated;
notify pgrst, 'reload schema';
