-- Popstop 0008: Datenabgleich. Nur Schema "popstop". Läuft nach 0001 bis 0007.
-- Die App löst den Ort selbst auf (Stadt, Region, Land und Stadtmittelpunkt) und schickt nie die eigene Position.
-- Die Funktionen unten legen Sessions mit einer vom Gerät gewählten ID an (damit Gerät und Server dieselbe
-- Session meinen) und liefern Feed und Freunde in einem Aufruf.

set search_path = popstop, extensions, public;

-- Check-in mit vom Gerät aufgelöstem Ort. Regeln wie in check_in(): Genauigkeit bis 100 m, Sperre 20 Min.
-- Land und Stadt werden bei Bedarf angelegt (der Stadtmittelpunkt kommt vom Gerät, nie die eigene Position).
create or replace function popstop.check_in_resolved(
  p_id uuid, p_country char(2), p_country_name text, p_continent char(2),
  p_region text, p_city text, p_lat double precision, p_lon double precision, p_accuracy int
) returns popstop.sessions
language plpgsql security definer set search_path = popstop, extensions, public, pg_temp as $$
declare
  me uuid := auth.uid();
  last_live timestamptz;
  pid bigint;
  s popstop.sessions;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then raise exception 'bad_position'; end if;
  if p_accuracy is null or p_accuracy > 100 then raise exception 'inaccurate'; end if;
  if p_country !~ '^[A-Z]{2}$' or p_continent not in ('AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA') then raise exception 'bad_place'; end if;
  if coalesce(trim(p_city), '') = '' or char_length(p_city) > 120 or char_length(coalesce(p_region, '')) > 120 or char_length(coalesce(p_country_name, '')) > 120 then raise exception 'bad_place'; end if;

  -- Wiederholter Aufruf mit derselben ID (Netz weg, nochmal gesendet): die vorhandene Session zurückgeben.
  select * into s from popstop.sessions where id = p_id;
  if found then
    if s.user_id <> me then raise exception 'bad_id'; end if;
    return s;
  end if;

  select max(created_at) into last_live from popstop.sessions where user_id = me and not late;
  if last_live is not null and now() - last_live < interval '20 minutes' then raise exception 'cooldown'; end if;

  insert into popstop.countries (code, name_de, continent) values (p_country, coalesce(nullif(trim(p_country_name), ''), p_country), p_continent)
  on conflict (code) do nothing;
  insert into popstop.places (country_code, region, city, geom)
  values (p_country, coalesce(nullif(trim(p_region), ''), trim(p_city)), trim(p_city), st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography)
  on conflict (country_code, region, city) do update set region = popstop.places.region
  returning id into pid;

  insert into popstop.sessions (id, user_id, at, country_code, region, city, accuracy_m, place_id)
  values (coalesce(p_id, gen_random_uuid()), me, now(), p_country, coalesce(nullif(trim(p_region), ''), trim(p_city)), trim(p_city), p_accuracy, pid)
  returning * into s;
  delete from popstop.prompt_state where user_id = me;
  return s;
end $$;

-- Nachtrag mit vom Gerät gewählter ID (wie check_in_late: bis 24 Std., Ort aus der eigenen Sammlung, ohne GPS).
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
  select place_id into pid from popstop.sessions
  where user_id = auth.uid() and country_code = country and region = region_name and city = city_name
  order by place_id is null, created_at desc limit 1;
  if not found then raise exception 'place_not_in_collection'; end if;
  insert into popstop.sessions (id, user_id, at, late, country_code, region, city, place_id)
  values (coalesce(p_id, gen_random_uuid()), auth.uid(), at_time, true, country, region_name, city_name, pid)
  returning * into s;
  return s;
end $$;

-- Feed: eigene Sessions und die der Freunde, neueste zuerst (höchstens 500), mit Land und Stadtmittelpunkt.
create or replace function popstop.feed()
returns table (id uuid, user_id uuid, at timestamptz, created_at timestamptz, late boolean, country_code char(2), country text,
               region text, city text, accuracy_m int, details jsonb, lat double precision, lon double precision)
language sql stable security definer set search_path = popstop, extensions, public, pg_temp as $$
  select s.id, s.user_id, s.at, s.created_at, s.late, s.country_code, c.name_de, s.region, s.city, s.accuracy_m, s.details,
         st_y(pl.geom::geometry), st_x(pl.geom::geometry)
  from popstop.sessions s
  join popstop.countries c on c.code = s.country_code
  left join popstop.places pl on pl.id = s.place_id
  where auth.uid() is not null
    and (s.user_id = auth.uid() or popstop.are_friends(s.user_id, auth.uid()))
    and not popstop.is_blocked(s.user_id, auth.uid())
  order by s.at desc
  limit 500;
$$;

-- Freunde, offene Anfragen (an mich und von mir) und Gesperrte in einem Aufruf.
-- Bei Anfragen sieht man nur den Benutzernamen und das Profilbild, den Namen erst als Freund.
create or replace function popstop.friend_overview() returns jsonb
language sql stable security definer set search_path = popstop, pg_temp as $$
  select jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'first_name', p.first_name, 'last_name', p.last_name, 'city', p.city, 'avatar_path', p.avatar_path) order by p.username)
      from popstop.friendships f join popstop.profiles p on p.id = case when f.a = auth.uid() then f.b else f.a end
      where f.status = 'accepted' and (f.a = auth.uid() or f.b = auth.uid()) and not popstop.is_blocked(p.id, auth.uid())), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'avatar_path', p.avatar_path) order by f.created_at)
      from popstop.friendships f join popstop.profiles p on p.id = f.a
      where f.b = auth.uid() and f.status = 'pending' and not popstop.is_blocked(p.id, auth.uid())), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'avatar_path', p.avatar_path) order by f.created_at)
      from popstop.friendships f join popstop.profiles p on p.id = f.b
      where f.a = auth.uid() and f.status = 'pending' and not popstop.is_blocked(p.id, auth.uid())), '[]'::jsonb),
    'blocked', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by p.username)
      from popstop.blocks b join popstop.profiles p on p.id = b.blocked where b.blocker = auth.uid()), '[]'::jsonb)
  )
  where auth.uid() is not null and popstop.has_profile();
$$;

revoke all on function popstop.check_in_resolved(uuid, char, text, char, text, text, double precision, double precision, int),
  popstop.check_in_late_id(uuid, timestamptz, char, text, text), popstop.feed(), popstop.friend_overview() from public, anon;
grant execute on function popstop.check_in_resolved(uuid, char, text, char, text, text, double precision, double precision, int),
  popstop.check_in_late_id(uuid, timestamptz, char, text, text), popstop.feed(), popstop.friend_overview() to authenticated;

reset search_path;
