-- Popstop, Teil 2: Ortsauflösung mit PostGIS. Erst ausführen, wenn Teil 1 durch ist.
-- Legt nur Dinge im Schema popstop an. PostGIS wird nur installiert, falls es im Projekt noch fehlt
-- (dann ins Schema "extensions"). Liegt es schon da, z. B. in "public", wird das genutzt, nichts verschoben.

create extension if not exists postgis with schema extensions;

-- Typen und Funktionen von PostGIS über den Suchpfad finden, egal in welchem Schema es installiert ist.
set search_path = popstop, extensions, public;

-- Ländergrenzen (Natural Earth) und Städte/Regionen weltweit: Import folgt separat.
alter table popstop.countries add column if not exists geom geography(MultiPolygon);

create table if not exists popstop.places (
  id bigserial primary key,
  country_code char(2) not null references popstop.countries,
  region text not null,
  city text not null,
  geom geography(Point) not null,
  unique (country_code, region, city)
);
create index if not exists places_geom_idx on popstop.places using gist (geom);
alter table popstop.places enable row level security;   -- keine Policy: nur die Funktion unten liest

-- Check-in: Sperre 20 Min., Genauigkeit ≤ 100 m, Ortsauflösung auf dem Server, Position wird verworfen.
create or replace function popstop.check_in(lat double precision, lon double precision, accuracy int)
returns popstop.sessions language plpgsql security definer set search_path = popstop, extensions, public, pg_temp as $$
declare
  uid uuid := auth.uid();
  last_live timestamptz;
  p record;
  s popstop.sessions;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if accuracy is null or accuracy > 100 then raise exception 'inaccurate'; end if;
  select max(created_at) into last_live from popstop.sessions where user_id = uid and not late;
  if last_live is not null and now() - last_live < interval '20 minutes' then raise exception 'cooldown'; end if;

  select pl.country_code, pl.region, pl.city into p
  from popstop.places pl
  join popstop.countries c on c.code = pl.country_code
  where st_covers(c.geom, st_makepoint(lon, lat)::geography)
  order by pl.geom <-> st_makepoint(lon, lat)::geography
  limit 1;
  if p is null then raise exception 'unresolved'; end if;

  insert into popstop.sessions (user_id, at, country_code, region, city, accuracy_m)
  values (uid, now(), p.country_code, p.region, p.city, accuracy)
  returning * into s;
  delete from popstop.prompt_state where user_id = uid;
  return s;
end $$;

revoke all on function popstop.check_in(double precision, double precision, int) from public;
grant execute on function popstop.check_in(double precision, double precision, int) to authenticated;

reset search_path;
