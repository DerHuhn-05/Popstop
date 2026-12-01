-- Test: Popstop-Migration in einer nachgebauten Supabase-Umgebung mit vorhandener "Tresenschicht".
-- Aufruf: siehe tests/run.sh. Jede Zeile der Ausgabe ist "<Test>|t" (bestanden) oder "<Test>|f".
\set ON_ERROR_STOP on
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
create schema extensions;  -- gibt es in Supabase immer

create schema t;  -- Testhelfer
create function t.fails(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;
create function t.affected(q text) returns bigint language plpgsql as $$ declare n bigint; begin execute q; get diagnostics n = row_count; return n; end $$;
create function t.rows(q text) returns bigint language plpgsql as $$ declare n bigint; begin execute 'select count(*) from (' || q || ') x' into n; return n; end $$;
grant usage on schema t to authenticated, anon;

-- Fake Tresenschicht: gleiche Tabellennamen wie Popstop, mit Daten und eigenen Rechten.
create table public.profiles (id uuid primary key, username text, secret text);
create table public.sessions (id serial primary key, pub text);
create table public.friendships (a uuid, b uuid);
create function public.are_friends(x uuid, y uuid) returns boolean language sql as $$ select false $$;
insert into public.profiles values (gen_random_uuid(), 'kneipenkoenig', 'geheim');
insert into public.sessions (pub) values ('Zum Anker'), ('Alter Fritz');
grant select on public.profiles to authenticated;
create function t.fingerprint() returns text language sql as $$
  select md5(
    (select string_agg(x::text, '|' order by x::text) from public.profiles x) || '#' ||
    (select string_agg(x::text, '|' order by x::text) from public.sessions x) || '#' ||
    (select string_agg(grantee || table_name || privilege_type, '|' order by grantee, table_name, privilege_type) from information_schema.role_table_grants where table_schema = 'public') || '#' ||
    (select string_agg(pg_get_functiondef(p.oid), '|' order by p.oid) from pg_proc p where pronamespace = 'public'::regnamespace and p.proname <> 'fingerprint')
  ) $$;
create table t.before as select t.fingerprint() fp;

\i migrations/0001_popstop_schema.sql

\echo --- Isolation
select 'tresenschicht-daten-rechte-funktionen-unveraendert|' || (t.fingerprint() = (select fp from t.before));
select 'public-hat-nur-eigene-objekte|' || (select count(*) = 3 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v'));
select 'kein-trigger-auf-auth.users|' || (select count(*) = 0 from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal);
select 'keine-fk-von-popstop-nach-public|' || (select count(*) = 0 from pg_constraint where contype = 'f' and conrelid in (select oid from pg_class where relnamespace = 'popstop'::regnamespace) and confrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace));
select 'keine-fk-von-public-nach-popstop|' || (select count(*) = 0 from pg_constraint where contype = 'f' and conrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace) and confrelid in (select oid from pg_class where relnamespace = 'popstop'::regnamespace));
select 'anon-hat-keinen-zugriff|' || not has_schema_privilege('anon', 'popstop', 'usage');

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'lea@x.de'), ('22222222-2222-2222-2222-222222222222', 'tim@x.de'), ('33333333-3333-3333-3333-333333333333', 'fremd@x.de');
insert into popstop.countries values ('DE', 'Deutschland', 'EU'), ('PT', 'Portugal', 'EU');
-- Hilfsdaten, die sonst nur check_in() (Teil 2) anlegt
\set LEA '11111111-1111-1111-1111-111111111111'
\set TIM '22222222-2222-2222-2222-222222222222'
\set FRE '33333333-3333-3333-3333-333333333333'

\echo --- Profile
set role authenticated;
set request.jwt.sub = '11111111-1111-1111-1111-111111111111';
select 'unter-16-abgelehnt|' || t.fails($$select popstop.create_profile('kind', 'K', '', 'X', (current_date - interval '15 years')::date)$$);
select 'ungueltiger-benutzername-abgelehnt|' || t.fails($$select popstop.create_profile('A B', 'K', '', 'X', date '2000-01-01')$$);
select 'profil-anlegen-ok|' || ((select username from popstop.create_profile('Lea.B', 'Lea', 'Brandt', 'Berlin', date '2000-05-01')) = 'lea.b');
select 'zweites-profil-gleiches-konto-abgelehnt|' || t.fails($$select popstop.create_profile('lea2', 'Lea', '', 'X', date '2000-01-01')$$);
set request.jwt.sub = '22222222-2222-2222-2222-222222222222';
select 'benutzername-einmalig|' || t.fails($$select popstop.create_profile('lea.b', 'Tim', '', 'X', date '2000-01-01')$$);
select 'tim-anlegen-ok|' || ((select count(*) from popstop.create_profile('tim', 'Tim', 'Kaya', 'Köln', date '1999-03-03')) = 1);
set request.jwt.sub = '33333333-3333-3333-3333-333333333333';
select 'fremd-anlegen-ok|' || ((select count(*) from popstop.create_profile('fremd', 'Fritz', '', 'Ulm', date '1990-03-03')) = 1);

\echo --- Sichtbarkeit
set request.jwt.sub = '11111111-1111-1111-1111-111111111111';
select 'fremde-profile-nicht-lesbar|' || (t.rows('select * from popstop.profiles') = 1);
select 'geburtsdatum-nie-lesbar|' || (t.fails('select * from popstop.profile_private') and t.fails('select birth_date from popstop.profiles'));
select 'select-star-auf-profiles-geht|' || (t.rows('select * from popstop.profiles') = 1);
select 'public_profiles-zeigt-alle-nur-name|' || (t.rows('select * from popstop.public_profiles') = 3);
select 'tresenschicht-tabelle-wie-vorher-lesbar|' || (t.rows('select * from public.profiles') = 1);  -- Tresenschicht-Recht unverändert

\echo --- Check-in und Sperren
reset role; set role authenticated; set request.jwt.sub = '11111111-1111-1111-1111-111111111111';
select 'direktes-einfuegen-in-sessions-verboten|' || t.fails($$insert into popstop.sessions (user_id, at, country_code, region, city) values (auth.uid(), now(), 'DE', 'Berlin', 'Berlin')$$);
reset role;
insert into popstop.sessions (user_id, at, created_at, country_code, region, city) values (:'LEA', now() - interval '1 hour', now() - interval '1 hour', 'DE', 'Berlin', 'Berlin');  -- wie von check_in() angelegt
set role authenticated; set request.jwt.sub = '11111111-1111-1111-1111-111111111111';
select 'nachtrag-ok|' || ((select late from popstop.check_in_late(now() - interval '2 hours', 'DE', 'Berlin', 'Berlin')) = true);
select 'nachtrag-nach-24h-abgelehnt|' || t.fails($$select popstop.check_in_late(now() - interval '25 hours', 'DE', 'Berlin', 'Berlin')$$);
select 'nachtrag-in-der-zukunft-abgelehnt|' || t.fails($$select popstop.check_in_late(now() + interval '1 hour', 'DE', 'Berlin', 'Berlin')$$);
select 'nachtrag-nur-mit-ort-aus-sammlung|' || t.fails($$select popstop.check_in_late(now() - interval '1 hour', 'PT', 'Lissabon', 'Lissabon')$$);
select 'ort-und-zeit-nicht-aenderbar|' || t.fails($$update popstop.sessions set city = 'Paris' where user_id = auth.uid()$$);
select 'details-aenderbar|' || (t.affected($$update popstop.sessions set details = '{"vibes":["Filmabend"]}' where user_id = auth.uid()$$) = 2);
select 'fremde-session-nicht-loeschbar|' || (t.affected($$delete from popstop.sessions where user_id <> auth.uid()$$) = 0);
select 'zurücknehmen-nach-10-min-abgelehnt|' || t.fails($$select popstop.undo_check_in((select id from popstop.sessions where user_id = auth.uid() and not late limit 1))$$);
select popstop.say_no();
select 'nein-pause-gesetzt|' || coalesce((select no_until > now() + interval '119 minutes' from popstop.prompt_state), false);

\echo --- Freunde
select 'tim-sieht-lea-nicht|' || (select (set_config('request.jwt.sub', '22222222-2222-2222-2222-222222222222', false)) is not null and t.rows('select * from popstop.sessions') = 0);
select 'anfrage-als-fremder-absender-verboten|' || t.fails($$insert into popstop.friendships values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'pending')$$);
select 'anfrage-direkt-als-akzeptiert-verboten|' || t.fails($$insert into popstop.friendships values (auth.uid(), '11111111-1111-1111-1111-111111111111', 'accepted')$$);
select 'anfrage-ok|' || (select count(*) = 1 from (select 1 from (select 1) q where not t.fails($$insert into popstop.friendships values (auth.uid(), '11111111-1111-1111-1111-111111111111', 'pending')$$)) z);
select 'absender-kann-nicht-selbst-annehmen|' || (t.affected($$update popstop.friendships set status = 'accepted' where a = auth.uid()$$) = 0);
select 'noch-keine-sicht-vor-annahme|' || (t.rows('select * from popstop.sessions') = 0);
select set_config('request.jwt.sub', '11111111-1111-1111-1111-111111111111', false) is not null as _;
select 'empfaenger-nimmt-an|' || (t.affected($$update popstop.friendships set status = 'accepted' where b = auth.uid()$$) = 1);
select 'freund-sieht-sessions|' || (select set_config('request.jwt.sub', '22222222-2222-2222-2222-222222222222', false) is not null and t.rows('select * from popstop.sessions') = 2);
select 'freund-sieht-profil-aber-nicht-geburtsdatum|' || (t.rows('select * from popstop.profiles') = 2 and t.fails('select * from popstop.profile_private'));
select 'freund-kann-session-nicht-aendern|' || (t.affected($$update popstop.sessions set details = '{}' where user_id <> auth.uid()$$) = 0);
select 'fremder-sieht-nichts|' || (select set_config('request.jwt.sub', '33333333-3333-3333-3333-333333333333', false) is not null and t.rows('select * from popstop.sessions') = 0 and t.rows('select * from popstop.profiles') = 1);

\echo --- Konto löschen
select set_config('request.jwt.sub', '11111111-1111-1111-1111-111111111111', false) is not null as _;
select 'daten-loeschen|' || (select (select count(*) from (select popstop.delete_my_data()) x) = 1 and t.rows('select * from popstop.sessions') = 0);
reset role;
select 'anmeldekonto-bleibt|' || (select count(*) = 1 from auth.users where id = :'LEA');
select 'tresenschicht-weiterhin-unveraendert|' || (t.fingerprint() = (select fp from t.before));

\echo --- Teil 2 und 3 (PostGIS, Karte)
\i migrations/0002_popstop_places.sql
\i migrations/0003_popstop_map.sql
\i migrations/0003_popstop_map.sql
select 'tresenschicht-nach-teil-2-und-3-unveraendert|' || (t.fingerprint() = (select fp from t.before));
select 'public-weiterhin-nur-eigene-tabellen|' || (select count(*) = 3 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v'));
select 'kartenpunkte-nur-fuer-angemeldete|' || not has_function_privilege('anon', 'popstop.city_points(uuid)', 'execute');

