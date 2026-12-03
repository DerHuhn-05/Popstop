-- Popstop 0010: Platz für Fotos. Nur Schema "popstop". Läuft nach 0001 bis 0009.
-- Die App zeigt eine Warnung, sobald nur noch etwa 50 Fotos in den Speicher passen, und sperrt neue Fotos, wenn er voll ist.
-- Die Grenze steht in popstop.app_config (Schlüssel photo_quota_mb, in Megabyte). Standard: 900 MB, passend zum kostenlosen
-- Supabase-Tarif (1 GB). Bei einem größeren Tarif zum Beispiel so erhöhen:
--   update popstop.app_config set value = '90000' where key = 'photo_quota_mb';

create table if not exists popstop.app_config (
  key text primary key,
  value text not null
);
alter table popstop.app_config enable row level security;   -- ohne Regel: nur die Funktion unten liest
insert into popstop.app_config (key, value) values ('photo_quota_mb', '900') on conflict (key) do nothing;

-- Belegter und freier Platz im Foto-Bucket. „Typisches Foto“ für die Rechnung: 300 KB (großes Foto plus Vorschaubild).
create or replace function popstop.photo_capacity() returns jsonb
language sql stable security definer set search_path = popstop, storage, pg_temp as $$
  with u as (
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0) as used
    from storage.objects o where o.bucket_id = 'popstop-photos'
  ), q as (
    select coalesce((select value::bigint from popstop.app_config where key = 'photo_quota_mb'), 900) * 1024 * 1024 as quota
  )
  select jsonb_build_object(
    'used_bytes', u.used,
    'quota_bytes', q.quota,
    'remaining_photos', greatest(0, floor((q.quota - u.used) / 300000.0))::bigint
  ) from u, q
  where auth.uid() is not null;
$$;

revoke all on function popstop.photo_capacity() from public, anon;
grant execute on function popstop.photo_capacity() to authenticated;
