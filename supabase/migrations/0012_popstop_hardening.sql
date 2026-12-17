-- Popstop, Teil 12: Absicherung. Nach 0011 ausführen. Nur Schema "popstop" (und die Aufräumfunktion für Popstop-Konten).

-- 1) Details eines Plopps höchstens 16 KB (Text, Bewertungen, Foto-Pfade). Verhindert, dass jemand über die API
--    beliebig viel in die Datenbank schreibt.
alter table popstop.sessions drop constraint if exists sessions_details_size;
alter table popstop.sessions add constraint sessions_details_size check (octet_length(details::text) <= 16384) not valid;

-- 2) Bremse gegen Spam: höchstens 30 Kommentare und 150 Likes je Person in 10 Minuten.
create or replace function popstop.rate_limit() returns trigger
language plpgsql security definer set search_path = popstop, pg_temp as $$
declare n int; lim int;
begin
  if tg_table_name = 'comments' then
    lim := 30;
    select count(*) into n from popstop.comments where user_id = new.user_id and created_at > now() - interval '10 minutes';
  else
    lim := 150;
    select count(*) into n from popstop.likes where user_id = new.user_id and created_at > now() - interval '10 minutes';
  end if;
  if n >= lim then raise exception 'rate_limit'; end if;
  return new;
end $$;
revoke all on function popstop.rate_limit() from public, anon, authenticated;

drop trigger if exists comments_rate on popstop.comments;
create trigger comments_rate before insert on popstop.comments for each row execute function popstop.rate_limit();
drop trigger if exists likes_rate on popstop.likes;
create trigger likes_rate before insert on popstop.likes for each row execute function popstop.rate_limit();

-- 3) Nachträge: nicht innerhalb von 20 Minuten um einen anderen eigenen Plopp (sonst ließen sich beliebig viele
--    Nachträge stapeln). Sonst wie bisher: bis 24 Std., Ort aus der eigenen Sammlung.
create or replace function popstop.check_in_late_id(p_id uuid, at_time timestamptz, country char(2), region_name text, city_name text)
returns popstop.sessions language plpgsql security definer set search_path = popstop, pg_temp as $$
declare s popstop.sessions; pid bigint;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into s from popstop.sessions where id = p_id;
  if found then
    if s.user_id <> auth.uid() then raise exception 'bad_id'; end if;
    return s;
  end if;
  if at_time > now() or now() - at_time > interval '24 hours' then raise exception 'late_window'; end if;
  if exists (select 1 from popstop.sessions x where x.user_id = auth.uid() and abs(extract(epoch from (x.at - at_time))) < 20 * 60) then
    raise exception 'late_too_close';
  end if;
  select place_id into pid from popstop.sessions
  where user_id = auth.uid() and country_code = country and region = region_name and city = city_name
  order by place_id is null, created_at desc limit 1;
  if not found then raise exception 'place_not_in_collection'; end if;
  insert into popstop.sessions (id, user_id, at, late, country_code, region, city, place_id)
  values (coalesce(p_id, gen_random_uuid()), auth.uid(), at_time, true, country, region_name, city_name, pid)
  returning * into s;
  return s;
end $$;
revoke all on function popstop.check_in_late_id(uuid, timestamptz, char, text, text) from public, anon;
grant execute on function popstop.check_in_late_id(uuid, timestamptz, char, text, text) to authenticated;

-- Die ältere Nachtrag-Funktion ohne ID nutzt die App nicht mehr; sie hätte die neue Regel umgangen.
revoke all on function popstop.check_in_late(timestamptz, char, text, text) from public, anon, authenticated;

-- 4) Aufräumen vorsichtiger: nur Konten, die sich nach der Registrierung nie wieder angemeldet haben.
--    So bleibt ein Konto, das (über dieselbe Anmeldung) in Tresenschicht benutzt wird, sicher stehen.
create or replace function popstop.cleanup_orphans() returns integer
language plpgsql security definer set search_path = popstop, auth, pg_temp as $$
declare n integer;
begin
  with gone as (
    delete from auth.users u
     where u.raw_user_meta_data ->> 'app' = 'popstop'
       and u.created_at < now() - interval '2 days'
       and (u.last_sign_in_at is null or u.last_sign_in_at < u.created_at + interval '1 hour')
       and not exists (select 1 from popstop.profiles p where p.id = u.id)
    returning 1)
  select count(*) into n from gone;
  return n;
end $$;
revoke all on function popstop.cleanup_orphans() from public, anon, authenticated;

notify pgrst, 'reload schema';
