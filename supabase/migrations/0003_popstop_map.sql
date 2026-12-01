-- Popstop, Teil 3: Ort je Session für die Karte, robustere Ortsauflösung. Nach 0001 und 0002 ausführen.
-- Ändert nur Dinge im Schema popstop und lässt sich wiederholen.

set search_path = popstop, extensions, public;

-- Einwohnerzahl, damit große Städte gegen ihre Vororte gewinnen (siehe check_in).
alter table popstop.places add column if not exists population int not null default 0;

-- Session → Ort aus popstop.places. Gespeichert wird nur der Verweis auf die Stadt (deren Mittelpunkt),
-- nie die eigene Position.
alter table popstop.sessions add column if not exists place_id bigint references popstop.places on delete set null;
create index if not exists sessions_place_idx on popstop.sessions (place_id);

-- Check-in: wie in 0002, aber die Stadt wird so gewählt:
--  * Kandidaten: die 50 nächsten Orte im Umkreis von 30 km (an Strand und Hafen auch knapp außerhalb der Ländergrenze),
--    weiter weg nur Orte im Land, in dem der Punkt liegt (dünn besiedelte Gegenden).
--  * Rang: Entfernung minus ein Radius, der mit der Einwohnerzahl wächst (5 m × √Einwohner; Paris ≈ 7 km,
--    Kleinstadt mit 20.000 ≈ 0,7 km). So gewinnt Paris am Eiffelturm gegen Neuilly, im Zentrum von Neuilly aber Neuilly.
--  * Liegt ein Ort in einem anderen Land als der Punkt, 500 m Aufschlag: Ländergrenzen sind vereinfacht und an
--    Grenzstädten (Konstanz/Kreuzlingen) nur ein Hinweis, kein harter Filter.
--  * merkt sich die Stadt (place_id).
create or replace function popstop.check_in(lat double precision, lon double precision, accuracy int)
returns popstop.sessions language plpgsql security definer set search_path = popstop, extensions, public, pg_temp as $$
declare
  uid uuid := auth.uid();
  last_live timestamptz;
  pt geography;
  cc char(2);
  pid bigint; pcc char(2); preg text; pcity text;
  s popstop.sessions;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if lat is null or lon is null or lat not between -90 and 90 or lon not between -180 and 180 then raise exception 'bad_position'; end if;
  if accuracy is null or accuracy > 100 then raise exception 'inaccurate'; end if;
  select max(created_at) into last_live from popstop.sessions where user_id = uid and not late;
  if last_live is not null and now() - last_live < interval '20 minutes' then raise exception 'cooldown'; end if;

  pt := st_setsrid(st_makepoint(lon, lat), 4326)::geography;
  select c.code into cc from popstop.countries c where c.geom is not null and st_covers(c.geom, pt) limit 1;

  select c.id, c.country_code, c.region, c.city into pid, pcc, preg, pcity
  from (
    select pl.id, pl.country_code, pl.region, pl.city, pl.population, st_distance(pl.geom, pt) as d
    from popstop.places pl
    order by pl.geom <-> pt
    limit 50
  ) c
  where c.d <= 30000 or c.country_code = cc
  order by c.d - 5 * sqrt(greatest(c.population, 0)) + case when cc is not null and c.country_code <> cc then 500 else 0 end
  limit 1;
  if pid is null then raise exception 'unresolved'; end if;

  insert into popstop.sessions (user_id, at, country_code, region, city, accuracy_m, place_id)
  values (uid, now(), pcc, preg, pcity, accuracy, pid)
  returning * into s;
  delete from popstop.prompt_state where user_id = uid;
  return s;
end $$;

-- Nachtrag: übernimmt die Stadt aus der eigenen Sammlung.
create or replace function popstop.check_in_late(at_time timestamptz, country char(2), region_name text, city_name text)
returns popstop.sessions language plpgsql security definer set search_path = popstop, pg_temp as $$
declare s popstop.sessions; pid bigint;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if at_time > now() or now() - at_time > interval '24 hours' then raise exception 'late_window'; end if;
  select place_id into pid from popstop.sessions
  where user_id = auth.uid() and country_code = country and region = region_name and city = city_name
  order by place_id is null, created_at desc limit 1;
  if not found then raise exception 'place_not_in_collection'; end if;
  insert into popstop.sessions (user_id, at, late, country_code, region, city, place_id)
  values (auth.uid(), at_time, true, country, region_name, city_name, pid)
  returning * into s;
  return s;
end $$;

-- Punkte für die Karte: je Stadt der Mittelpunkt und die Zahl der Sessions.
-- Für sich selbst und für Freunde. Gibt nie die Position eines Check-ins zurück.
create or replace function popstop.city_points(p_user uuid default null)
returns table (country_code char(2), region text, city text, sessions bigint, lon double precision, lat double precision)
language sql stable security definer set search_path = popstop, extensions, public, pg_temp as $$
  select s.country_code, s.region, s.city, count(*), st_x(pl.geom::geometry), st_y(pl.geom::geometry)
  from popstop.sessions s
  join popstop.places pl on pl.id = s.place_id
  where s.user_id = coalesce(p_user, auth.uid())
    and (coalesce(p_user, auth.uid()) = auth.uid() or popstop.are_friends(coalesce(p_user, auth.uid()), auth.uid()))
  group by s.country_code, s.region, s.city, pl.geom;
$$;

revoke all on function popstop.city_points(uuid) from public;
grant execute on function popstop.city_points(uuid) to authenticated;
revoke all on function popstop.check_in(double precision, double precision, int) from public;
grant execute on function popstop.check_in(double precision, double precision, int) to authenticated;

reset search_path;
