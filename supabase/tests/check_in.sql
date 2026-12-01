-- Test für 0002 (braucht PostGIS): Ortsauflösung, Sperre, Genauigkeit. Nach 0001 und 0002 in einer Test-Datenbank ausführen,
-- die wie supabase/tests/isolation.sql vorbereitet ist (Schema auth, Rollen). Erwartet je Abschnitt die Meldung unter dem Kommentar.
set search_path = popstop, extensions, public;
\set ON_ERROR_STOP off
insert into auth.users values ('11111111-1111-1111-1111-111111111111');
insert into popstop.countries (code, name_de, continent, geom) values
  ('PT', 'Portugal', 'EU', st_geogfromtext('MULTIPOLYGON(((-9.6 36.9,-6.1 36.9,-6.1 42.2,-9.6 42.2,-9.6 36.9)))')),
  ('DE', 'Deutschland', 'EU', st_geogfromtext('MULTIPOLYGON(((5.8 47.2,15.1 47.2,15.1 55.1,5.8 55.1,5.8 47.2)))'));
insert into popstop.places (country_code, region, city, geom) values
  ('PT', 'Lissabon', 'Lissabon', st_geogfromtext('POINT(-9.1393 38.7223)')),
  ('PT', 'Porto', 'Porto', st_geogfromtext('POINT(-8.6291 41.1579)')),
  ('DE', 'Berlin', 'Berlin', st_geogfromtext('POINT(13.405 52.52)'));
grant usage on schema popstop to authenticated;
set role authenticated; set request.jwt.sub = '11111111-1111-1111-1111-111111111111';
select popstop.create_profile('lea', 'Lea', '', 'X', date '2000-01-01');
\echo -- Nähe Lissabon (38.74, -9.15) -> erwartet Lissabon
select city || ', ' || country_code as ergebnis, accuracy_m from popstop.check_in(38.74, -9.15, 20);
\echo -- sofort noch mal -> cooldown
select popstop.check_in(38.74, -9.15, 20);
\echo -- Ungenau -> inaccurate (vorher Sperre aufheben)
reset role; update popstop.sessions set created_at = now() - interval '1 hour';
set role authenticated;
select popstop.check_in(38.74, -9.15, 150);
\echo -- Mitten im Atlantik -> unresolved
select popstop.check_in(38.0, -20.0, 20);
\echo -- Nähe Porto -> erwartet Porto
select city from popstop.check_in(41.16, -8.63, 30);
\echo -- Orte direkt lesen ist verboten
select count(*) from popstop.places;
\echo -- Sessions: Zeitpunkt gesetzt, keine Koordinaten-Spalte
select count(*) as sessions, bool_and(late = false) as alle_live from popstop.sessions;
select string_agg(column_name, ',') as spalten from information_schema.columns where table_schema='popstop' and table_name='sessions';
