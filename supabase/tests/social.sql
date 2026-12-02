-- Test für Migration 0004 (Freunde, Likes, Kommentare, Markierungen, Meldungen, Storage) in einer nachgebauten
-- Supabase-Umgebung mit vorhandener "Tresenschicht" (Tabellen, Funktionen und Storage-Regeln mit eigenen Namen).
-- Jede Zeile der Ausgabe ist "<Test>|true" oder "<Test>|false". Aufruf: supabase/tests/run.sh
\set ON_ERROR_STOP on
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
create schema extensions;
create extension postgis;

-- Nachbau von Supabase Storage (nur was die Migration braucht)
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text not null, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select _parts[1:array_length(_parts, 1) - 1] from string_to_array(name, '/') as _parts $$;
grant usage on schema storage to authenticated, anon;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;

-- Testhelfer
create schema t;
create function t.ok(q text) returns boolean language plpgsql as $$ begin execute q; return true; exception when others then return false; end $$;
create function t.err(q text) returns text language plpgsql as $$ begin execute q; return 'kein Fehler'; exception when others then return sqlerrm; end $$;
create function t.rows(q text) returns bigint language plpgsql as $$ declare n bigint; begin execute 'select count(*) from (' || q || ') x' into n; return n; end $$;
create function t.affected(q text) returns bigint language plpgsql as $$ declare n bigint; begin execute q; get diagnostics n = row_count; return n; end $$;
create function t.as_user(n text) returns text language sql as $$ select set_config('request.jwt.sub', n, false) $$;
grant usage on schema t to authenticated, anon;

-- Fake Tresenschicht: Tabellen, Storage-Bucket und -Regel mit eigenen Namen
create table public.profiles (id uuid primary key, username text, secret text);
create table public.sessions (id serial primary key, pub text);
insert into public.profiles values (gen_random_uuid(), 'kneipenkoenig', 'geheim');
insert into public.sessions (pub) values ('Zum Anker');
grant select on public.profiles to authenticated;
insert into storage.buckets (id, name) values ('tresenschicht', 'tresenschicht');
insert into storage.objects (bucket_id, name) values ('tresenschicht', 'bar/theke.jpg');
create policy tresen_read on storage.objects for select to authenticated using (bucket_id = 'tresenschicht');
create function t.fingerprint() returns text language sql as $$
  select md5(
    (select string_agg(x::text, '|' order by x::text) from public.profiles x) || '#' ||
    (select string_agg(x::text, '|' order by x::text) from public.sessions x) || '#' ||
    (select string_agg(grantee || table_name || privilege_type, '|' order by grantee, table_name, privilege_type) from information_schema.role_table_grants where table_schema = 'public') || '#' ||
    (select string_agg(x::text, '|' order by x::text) from storage.buckets x where id <> all (array['popstop-photos', 'popstop-avatars'])) || '#' ||
    (select string_agg(x::text, '|' order by x::text) from storage.objects x where bucket_id = 'tresenschicht') || '#' ||
    (select string_agg(policyname || cmd || coalesce(qual, '') || coalesce(with_check, ''), '|' order by policyname) from pg_policies where schemaname = 'storage' and policyname not like 'popstop\_%')
  ) $$;
create table t.before as select t.fingerprint() fp;

\i migrations/0001_popstop_schema.sql
\i migrations/0002_popstop_places.sql
\i migrations/0003_popstop_map.sql
\i migrations/0004_popstop_social.sql
\i migrations/0005_popstop_signup.sql
\i migrations/0006_popstop_no_age.sql
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
\i migrations/0007_popstop_push.sql

-- Nutzer: Lea (L), Tim (T), Ana (A), Zed (Z, Admin), Fremd (F: nur Tresenschicht-Konto, kein Popstop-Profil),
-- ab1 (U1) und a_1 (U2) für die Suche mit Sonderzeichen
\set L '11111111-1111-1111-1111-111111111111'
\set T '22222222-2222-2222-2222-222222222222'
\set A '33333333-3333-3333-3333-333333333333'
\set Z '44444444-4444-4444-4444-444444444444'
\set F '55555555-5555-5555-5555-555555555555'
\set U1 '66666666-6666-6666-6666-666666666666'
\set U2 '77777777-7777-7777-7777-777777777777'
insert into auth.users (id, email) values (:'L', 'l@x'), (:'T', 't@x'), (:'A', 'a@x'), (:'Z', 'z@x'), (:'F', 'f@x'), (:'U1', 'u1@x'), (:'U2', 'u2@x');
insert into popstop.countries values ('DE', 'Deutschland', 'EU'), ('PT', 'Portugal', 'EU');
insert into popstop.admins values (:'Z');
set role authenticated;
select t.as_user(:'L') as _ \gset
select count(*) as _ from popstop.create_profile('lea', 'Lea', 'B', 'Berlin', date '2000-01-01') \gset
select t.as_user(:'T') as _ \gset
select count(*) as _ from popstop.create_profile('tim', 'Tim', 'K', 'Köln', date '1999-01-01') \gset
select t.as_user(:'A') as _ \gset
select count(*) as _ from popstop.create_profile('ana', 'Ana', 'S', 'Ulm', date '1998-01-01') \gset
select t.as_user(:'Z') as _ \gset
select count(*) as _ from popstop.create_profile('zed', 'Zed', 'Z', 'Bonn', date '1997-01-01') \gset
select t.as_user(:'U1') as _ \gset
select count(*) as _ from popstop.create_profile('ab1', 'Ab', '', '', date '1997-01-01') \gset
select t.as_user(:'U2') as _ \gset
select count(*) as _ from popstop.create_profile('a_1', 'Unter', '', '', date '1997-01-01') \gset
reset role;
-- Sessions wie von check_in() angelegt: Lea (3 Std. und 30 Std. her), Tim (1 Std. her)
insert into popstop.sessions (id, user_id, at, created_at, country_code, region, city, details) values
  ('a0000000-0000-0000-0000-000000000001', :'L', now() - interval '3 hours', now() - interval '3 hours', 'PT', 'Lissabon', 'Lissabon', '{"note":"gut","occasion":"Dune","photos":[{"path":"x"}]}'),
  ('a0000000-0000-0000-0000-000000000002', :'L', now() - interval '30 hours', now() - interval '30 hours', 'DE', 'Berlin', 'Berlin', '{}'),
  ('a0000000-0000-0000-0000-000000000003', :'T', now() - interval '1 hour', now() - interval '1 hour', 'DE', 'Köln', 'Köln', '{}');
\set S1 'a0000000-0000-0000-0000-000000000001'
\set S2 'a0000000-0000-0000-0000-000000000002'
\set S3 'a0000000-0000-0000-0000-000000000003'

\echo --- Tresenschicht bleibt unberührt
select 'tresenschicht-unveraendert-nach-0001-bis-0007|' || (t.fingerprint() = (select fp from t.before));
select 'public-hat-nur-die-zwei-tresenschicht-tabellen|' || ((select count(*) from pg_class c where relnamespace = 'public'::regnamespace and relkind in ('r', 'v') and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')) = 2);
select 'storage-nur-zwei-neue-buckets|' || ((select count(*) from storage.buckets where id like 'popstop-%') = 2 and (select count(*) from storage.buckets) = 3);
select 'storage-regeln-mit-popstop-praefix|' || ((select count(*) from pg_policies where schemaname = 'storage' and policyname like 'popstop\_%') = 5);
select 'anon-darf-keine-funktion-ausfuehren|' || (not has_function_privilege('anon', 'popstop.search_users(text)', 'execute') and not has_function_privilege('anon', 'popstop.request_friend(text)', 'execute') and not has_function_privilege('anon', 'popstop.are_friends(uuid,uuid)', 'execute'));

\echo --- Konto ohne Popstop-Profil (nur Tresenschicht)
set role authenticated;
select t.as_user(:'F') as _ \gset
select 'ohne-profil-keine-suche|' || (t.rows($$select * from popstop.search_users('li')$$) = 0);
select 'ohne-profil-keine-profilliste|' || (t.rows('select * from popstop.public_profiles') = 0);
select 'ohne-profil-keine-anfrage|' || (t.err($$select popstop.request_friend('lea')$$) = 'no_profile');
select 'ohne-profil-keine-bilder|' || (t.rows($$select * from storage.objects where bucket_id like 'popstop-%'$$) = 0);
select 'ohne-profil-tresenschicht-storage-weiter-lesbar|' || (t.rows($$select * from storage.objects where bucket_id = 'tresenschicht'$$) = 1);
select 'ohne-profil-kein-upload|' || (not t.ok(format($$insert into storage.objects (bucket_id, name) values ('popstop-photos', %L)$$, :'F' || '/x.jpg')));

\echo --- Suche
select t.as_user(:'L') as _ \gset
select 'suche-findet-namensanfang|' || ((select string_agg(username, ',' order by username) from popstop.search_users('ti')) = 'tim');
select 'suche-mit-at-und-grossbuchstaben|' || ((select count(*) from popstop.search_users('@TIM')) = 1);
select 'suche-unter-2-zeichen-leer|' || (t.rows($$select * from popstop.search_users('t')$$) = 0 and t.rows($$select * from popstop.search_users(null)$$) = 0);
select 'suche-unterstrich-ist-kein-platzhalter|' || ((select string_agg(username, ',') from popstop.search_users('a_')) = 'a_1');
select 'suche-prozent-ist-kein-platzhalter|' || (t.rows($$select * from popstop.search_users('%%')$$) = 0);
select 'suche-ohne-sich-selbst|' || (t.rows($$select * from popstop.search_users('le')$$) = 0);
select 'suche-nur-benutzernamen-nicht-stadt|' || (t.rows($$select * from popstop.search_users('berlin')$$) = 0);
select 'profilliste-nur-id-name-bild|' || ((select count(*) from information_schema.columns where table_schema = 'popstop' and table_name = 'public_profiles') = 3);
select 'geburtsdatum-nie-lesbar|' || (not t.ok('select * from popstop.profile_private') and not t.ok('select birth_date from popstop.profiles'));

\echo --- Anfragen
select 'direkt-in-friendships-schreiben-verboten|' || (not t.ok($$insert into popstop.friendships values (auth.uid(), '22222222-2222-2222-2222-222222222222', 'accepted')$$) and not t.ok($$update popstop.friendships set status = 'accepted'$$) and not t.ok($$delete from popstop.friendships$$));
select 'anfrage-an-unbekannt|' || (t.err($$select popstop.request_friend('niemand')$$) = 'user_not_found');
select 'anfrage-an-sich-selbst|' || (t.err($$select popstop.request_friend('lea')$$) = 'self');
select 'anfrage-ok|' || (popstop.request_friend('Tim') = 'pending_out');
select 'anfrage-doppelt-ist-egal|' || (popstop.request_friend('tim') = 'pending_out' and (select count(*) from popstop.friendships) = 1);
select 'suche-zeigt-pending_out|' || ((select relation from popstop.search_users('tim')) = 'pending_out');
select t.as_user(:'T') as _ \gset
select 'suche-zeigt-pending_in|' || ((select relation from popstop.search_users('lea')) = 'pending_in');
select t.as_user(:'A') as _ \gset
select 'dritte-sehen-anfrage-nicht|' || (t.rows('select * from popstop.friendships') = 0);
select 'dritte-koennen-nicht-annehmen|' || (t.err(format('select popstop.respond_friend(%L, true)', :'L')) = 'no_request');
select t.as_user(:'L') as _ \gset
select 'absender-kann-nicht-selbst-annehmen|' || (t.err(format('select popstop.respond_friend(%L, true)', :'L')) = 'no_request');
select 'zurueckziehen|' || (t.ok(format('select popstop.cancel_request(%L)', :'T')) and t.rows('select * from popstop.friendships') = 0);
select 'zurueckziehen-ohne-anfrage|' || (t.err(format('select popstop.cancel_request(%L)', :'T')) = 'no_request');
select popstop.request_friend('tim') as _ \gset
select t.as_user(:'T') as _ \gset
select 'ablehnen-loescht-anfrage|' || (t.ok(format('select popstop.respond_friend(%L, false)', :'L')) and t.rows('select * from popstop.friendships') = 0);
select t.as_user(:'L') as _ \gset
select popstop.request_friend('tim') as _ \gset
select t.as_user(:'T') as _ \gset
select popstop.request_friend('lea') as mutual \gset
select 'gegenseitige-anfrage-wird-freundschaft|' || (:'mutual' = 'friends' and (select status from popstop.friendships) = 'accepted');
select 'suche-zeigt-friends|' || ((select relation from popstop.search_users('lea')) = 'friends');
select t.as_user(:'L') as _ \gset
select 'freunde-sehen-sich|' || (t.rows('select * from popstop.profiles') = 2);
select 'anfrage-an-freund-liefert-friends|' || (popstop.request_friend('tim') = 'friends');
-- Zed wird per Anfrage und Annahme Freund von Lea, ab1 ebenso
select popstop.request_friend('zed') as _ \gset
select popstop.request_friend('ab1') as _ \gset
select t.as_user(:'Z') as _ \gset
select popstop.respond_friend(:'L', true) as _ \gset
select t.as_user(:'U1') as _ \gset
select popstop.respond_friend(:'L', true) as _ \gset
select t.as_user(:'L') as _ \gset
select 'annehmen-macht-freunde|' || ((select count(*) from popstop.friendships where status = 'accepted') = 3);
select t.as_user(:'A') as _ \gset
select 'fremde-freundschaften-nicht-abfragbar|' || (popstop.are_friends(:'L', :'A') = false and popstop.are_friends(:'L', :'T') = false and popstop.are_friends(:'T', :'Z') = false);
select t.as_user(:'L') as _ \gset
select 'eigene-freundschaft-abfragbar|' || (popstop.are_friends(:'L', :'T') = true);

\echo --- Sperren
select t.as_user(:'A') as _ \gset
select popstop.request_friend('lea') as _ \gset
select t.as_user(:'L') as _ \gset
select popstop.block_user(:'A') as _ \gset
select 'sperren-beendet-anfrage|' || ((select count(*) from popstop.friendships where a = :'A' or b = :'A') = 0);
select 'gesperrte-nicht-in-der-suche|' || (t.rows($$select * from popstop.search_users('ana')$$) = 0);
select t.as_user(:'A') as _ \gset
select 'gesperrte-sehen-keine-sperre|' || (t.err($$select popstop.request_friend('lea')$$) = 'user_not_found');
select 'gesperrte-finden-lea-nicht|' || (t.rows($$select * from popstop.search_users('lea')$$) = 0);
select 'sperrliste-nur-eigene|' || (t.rows('select * from popstop.blocks') = 0);
select t.as_user(:'L') as _ \gset
select 'sperrliste-zeigt-eigene|' || (t.rows('select * from popstop.blocks') = 1);
select popstop.unblock_user(:'A') as _ \gset
select 'entsperren-stellt-suche-wieder-her|' || (t.rows($$select * from popstop.search_users('ana')$$) = 1);

\echo --- Limit für offene Anfragen
reset role;
insert into auth.users (id, email) select gen_random_uuid(), 'bulk' || i || '@x' from generate_series(1, 51) i;
insert into popstop.profiles (id, username, first_name) select u.id, 'bulk' || lpad(row_number() over ()::text, 2, '0'), 'B' from auth.users u where u.email like 'bulk%';
set role authenticated;
select t.as_user(:'L') as _ \gset
do $$ begin for i in 1..50 loop perform popstop.request_friend('bulk' || lpad(i::text, 2, '0')); end loop; end $$;
select 'suche-hoechstens-20-treffer|' || (t.rows($$select * from popstop.search_users('bulk')$$) = 20);
select 'anfrage-nr-51-abgelehnt|' || (t.err($$select popstop.request_friend('bulk51')$$) = 'too_many_requests');
reset role;
delete from popstop.friendships where status = 'pending';
delete from popstop.profiles where username like 'bulk%';
set role authenticated;

\echo --- Likes, Reaktionen, Kommentare, Merkliste, Einstellungen
select t.as_user(:'T') as _ \gset
select 'freund-kann-liken|' || t.ok(format('insert into popstop.likes (session_id, user_id) values (%L, auth.uid())', :'S1'));
select 'doppelt-liken-nicht-moeglich|' || (not t.ok(format('insert into popstop.likes (session_id, user_id) values (%L, auth.uid())', :'S1')));
select 'nicht-als-anderer-liken|' || (not t.ok(format('insert into popstop.likes (session_id, user_id) values (%L, %L)', :'S1', :'L')));
select 'freund-reagiert|' || t.ok(format($$insert into popstop.reactions (session_id, user_id, reaction) values (%L, auth.uid(), 'lecker')$$, :'S1'));
select 'ungueltige-reaktion|' || (not t.ok(format($$insert into popstop.reactions (session_id, user_id, reaction) values (%L, auth.uid(), 'hm')$$, :'S1')));
select 'reaktion-aendern|' || (t.affected(format($$update popstop.reactions set reaction = 'lustig' where session_id = %L$$, :'S1')) = 1 and (select count(*) from popstop.reactions) = 1);
select 'freund-kommentiert|' || t.ok(format($$insert into popstop.comments (session_id, user_id, body) values (%L, auth.uid(), 'Sieht lecker aus')$$, :'S1'));
select 'leerer-kommentar|' || (not t.ok(format($$insert into popstop.comments (session_id, user_id, body) values (%L, auth.uid(), '   ')$$, :'S1')));
select 'zu-langer-kommentar|' || (not t.ok(format($$insert into popstop.comments (session_id, user_id, body) values (%L, auth.uid(), repeat('x', 501))$$, :'S1')));
select t.as_user(:'Z') as _ \gset
select 'zweiter-freund-kommentiert|' || t.ok(format($$insert into popstop.comments (session_id, user_id, body) values (%L, auth.uid(), 'Neidisch')$$, :'S1'));
select t.as_user(:'T') as _ \gset
select 'fremden-kommentar-nicht-loeschbar|' || (t.affected($$delete from popstop.comments where user_id <> auth.uid()$$) = 0);
select t.as_user(:'A') as _ \gset
select 'nicht-freund-sieht-nichts|' || (t.rows('select * from popstop.likes') = 0 and t.rows('select * from popstop.comments') = 0 and t.rows('select * from popstop.reactions') = 0 and t.rows('select * from popstop.sessions') = 0);
select 'nicht-freund-kann-nicht-liken|' || (not t.ok(format('insert into popstop.likes (session_id, user_id) values (%L, auth.uid())', :'S1')));
select 'nicht-freund-kann-nicht-kommentieren|' || (not t.ok(format($$insert into popstop.comments (session_id, user_id, body) values (%L, auth.uid(), 'hi')$$, :'S1')));
select t.as_user(:'L') as _ \gset
select 'besitzer-sieht-likes-und-kommentare|' || (t.rows('select * from popstop.likes') = 1 and t.rows('select * from popstop.comments') = 2);
select 'besitzer-loescht-fremden-kommentar|' || (t.affected($$delete from popstop.comments where body = 'Neidisch'$$) = 1);
select t.as_user(:'T') as _ \gset
select 'eigenen-kommentar-loeschen|' || (t.affected($$delete from popstop.comments where user_id = auth.uid()$$) = 1);
select 'merkliste-eigene|' || (t.ok($$insert into popstop.wishlist (user_id, key, label) values (auth.uid(), 'PT|Lissabon|Lissabon', 'Lissabon, Portugal')$$) and not t.ok(format($$insert into popstop.wishlist (user_id, key, label) values (%L, 'JP', 'Japan')$$, :'L')));
select 'einstellungen-eigene|' || (t.ok($$insert into popstop.notification_prefs (user_id) values (auth.uid())$$) and t.affected($$update popstop.notification_prefs set inactivity = true$$) = 1);
select t.as_user(:'L') as _ \gset
select 'merkliste-und-einstellungen-nicht-fremd-lesbar|' || (t.rows('select * from popstop.wishlist') = 0 and t.rows('select * from popstop.notification_prefs') = 0);

\echo --- Details-Grenzen
select 'drei-fotos-erlaubt|' || (t.affected(format($$update popstop.sessions set details = '{"photos":[{},{},{}]}' where id = %L$$, :'S2')) = 1);
select 'vier-fotos-abgelehnt|' || (not t.ok(format($$update popstop.sessions set details = '{"photos":[{},{},{},{}]}' where id = %L$$, :'S2')));
select 'notiz-ueber-280-zeichen-abgelehnt|' || (not t.ok(format($$update popstop.sessions set details = jsonb_build_object('note', repeat('x', 281)) where id = %L$$, :'S2')));
select 'ort-und-zeit-nicht-aenderbar|' || (not t.ok(format($$update popstop.sessions set city = 'Paris' where id = %L$$, :'S2')));

\echo --- Markierungen und gemeinsame Session
reset role;
insert into popstop.sessions (id, user_id, at, created_at, country_code, region, city) values
  ('a0000000-0000-0000-0000-000000000004', :'L', now() - interval '2 hours', now() - interval '2 hours', 'DE', 'Berlin', 'Berlin'),
  ('a0000000-0000-0000-0000-000000000005', :'L', now() - interval '1 hour', now() - interval '1 hour', 'DE', 'Berlin', 'Berlin');
\set S4 'a0000000-0000-0000-0000-000000000004'
\set S5 'a0000000-0000-0000-0000-000000000005'
set role authenticated;
select t.as_user(:'L') as _ \gset
select 'tag_friends-ok|' || (popstop.tag_friends(:'S1', array[:'T'::uuid]) = 1);
select 'tag-doppelt-zaehlt-nicht|' || (popstop.tag_friends(:'S1', array[:'T'::uuid]) = 0);
select 'tag-nicht-freund|' || (t.err(format('select popstop.tag_friends(%L, array[%L::uuid])', :'S1', :'A')) = 'not_friend');
select 'tag-sich-selbst|' || (t.err(format('select popstop.tag_friends(%L, array[%L::uuid])', :'S1', :'L')) = 'not_friend');
select 'tag-nach-24-stunden-abgelehnt|' || (t.err(format('select popstop.tag_friends(%L, array[%L::uuid])', :'S2', :'T')) = 'tag_window');
select t.as_user(:'T') as _ \gset
select 'tag-fremde-session-abgelehnt|' || (t.err(format('select popstop.tag_friends(%L, array[%L::uuid])', :'S1', :'L')) = 'session_not_found');
select 'markierter-sieht-seine-anfrage|' || (t.rows('select * from popstop.session_tags') = 1);
select t.as_user(:'Z') as _ \gset
select 'andere-freunde-sehen-offene-markierung-nicht|' || (t.rows('select * from popstop.session_tags') = 0);
select t.as_user(:'A') as _ \gset
select 'nicht-freund-sieht-keine-markierung|' || (t.rows('select * from popstop.session_tags') = 0);
select 'nicht-markierter-kann-nicht-annehmen|' || (t.err(format('select * from popstop.respond_tag(%L, true)', :'S1')) = 'no_pending_tag');
select t.as_user(:'T') as _ \gset
select 'annehmen-legt-session-als-nachtrag-an|' || (select (late and shared_from = :'S1'::uuid and city = 'Lissabon' and country_code = 'PT' and user_id = :'T'::uuid and place_id is null) from popstop.respond_tag(:'S1', true));
select 'annehmen-aendert-status|' || ((select status from popstop.session_tags) = 'accepted');
select 'zweites-annehmen-abgelehnt|' || (t.err(format('select * from popstop.respond_tag(%L, true)', :'S1')) = 'no_pending_tag');
select 'eigene-session-annehmen-abgelehnt|' || (t.err(format('select * from popstop.respond_tag(%L, true)', :'S3')) = 'no_pending_tag');
select 'kopie-ist-eigene-session-ohne-sperre|' || ((select count(*) from popstop.sessions where user_id = :'T' and not late) = 1);
select t.as_user(:'Z') as _ \gset
select 'bestaetigte-markierung-fuer-freunde-sichtbar|' || (t.rows('select * from popstop.session_tags') = 1);
select t.as_user(:'L') as _ \gset
select popstop.tag_friends(:'S1', array[:'Z'::uuid]) as _ \gset
select t.as_user(:'Z') as _ \gset
select 'ablehnen-liefert-null|' || ((select s.id is null from popstop.respond_tag(:'S1', false) s));
select 'ablehnen-setzt-status|' || ((select status from popstop.session_tags where user_id = :'Z') = 'declined');
select 'nach-ablehnen-nicht-mehr-annehmbar|' || (t.err(format('select * from popstop.respond_tag(%L, true)', :'S1')) = 'no_pending_tag');
-- abgelaufen: Session war beim Markieren jung, ist aber beim Annehmen älter als 24 Std.
select t.as_user(:'L') as _ \gset
select popstop.tag_friends(:'S4', array[:'T'::uuid]) as _ \gset
reset role;
update popstop.sessions set at = now() - interval '25 hours' where id = :'S4';
set role authenticated;
select t.as_user(:'T') as _ \gset
select 'abgelaufene-markierung|' || (t.err(format('select * from popstop.respond_tag(%L, true)', :'S4')) = 'tag_expired');
-- Freundschaft beenden entfernt offene Markierungen
select t.as_user(:'L') as _ \gset
select popstop.tag_friends(:'S5', array[:'U1'::uuid]) as _ \gset
select popstop.end_friendship(:'U1') as _ \gset
select 'freundschaft-beenden-entfernt-offene-markierung|' || ((select count(*) from popstop.session_tags where session_id = :'S5') = 0);
select 'freundschaft-beenden-ohne-freundschaft|' || (t.err(format('select popstop.end_friendship(%L)', :'U1')) = 'not_friends');
select 'markieren-nach-ende-nicht-moeglich|' || (t.err(format('select popstop.tag_friends(%L, array[%L::uuid])', :'S5', :'U1')) = 'not_friend');
select t.as_user(:'U1') as _ \gset
select 'ehemaliger-freund-sieht-nichts-mehr|' || (t.rows('select * from popstop.sessions') = 0);

\echo --- Meldungen und Prüfbereich
select t.as_user(:'Z') as _ \gset
select format($$insert into popstop.comments (id, session_id, user_id, body) values ('c0000000-0000-0000-0000-000000000001', %L, auth.uid(), 'Gemeiner Kommentar')$$, :'S1') as q \gset
select t.ok(:'q') as _ \gset
select t.as_user(:'T') as _ \gset
select popstop.report_content('session', :'S1', 'Foto') as r1 \gset
select 'melden-ok|' || (:'r1' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
select 'melden-doppelt-liefert-gleiche-id|' || (popstop.report_content('session', :'S1', 'noch mal') = :'r1'::uuid);
select 'eigenes-melden-abgelehnt|' || (t.err(format($$select popstop.report_content('session', %L, 'x')$$, :'S3')) = 'own_content');
select popstop.report_content('comment', 'c0000000-0000-0000-0000-000000000001', 'Beleidigung') as r2 \gset
select 'kommentar-melden|' || (:'r2' ~ '^[0-9a-f]{8}-' and :'r2' <> :'r1');
select 'melden-direkt-lesen-verboten|' || (not t.ok('select * from popstop.reports'));
select t.as_user(:'A') as _ \gset
select 'unsichtbares-melden-abgelehnt|' || (t.err(format($$select popstop.report_content('session', %L, 'x')$$, :'S1')) = 'not_found');
select 'nicht-admin-kein-pruefbereich|' || (t.err('select * from popstop.admin_reports()') = 'not_admin' and t.err(format('select popstop.resolve_report(%L, true)', :'r1')) = 'not_admin');
select 'admins-tabelle-nicht-lesbar|' || (not t.ok('select * from popstop.admins'));
select t.as_user(:'Z') as _ \gset
select 'admin-sieht-offene-meldungen|' || (t.rows('select * from popstop.admin_reports()') = 2);
select 'admin-sieht-vorschau-und-foto-pfade|' || ((select preview = 'Dune · gut' and jsonb_array_length(photo_paths) = 1 and reporter_username = 'tim' and author_username = 'lea' from popstop.admin_reports() where target_type = 'session'));
select popstop.resolve_report(:'r1'::uuid, true) as _ \gset
select popstop.resolve_report(:'r2'::uuid, false) as _ \gset
reset role;
select 'entfernen-loescht-foto-notiz-anlass-aber-nicht-die-session|' || ((select details = '{}'::jsonb and city = 'Lissabon' from popstop.sessions where id = :'S1'));
select 'verwerfen-laesst-inhalt-stehen|' || ((select count(*) from popstop.comments where id = 'c0000000-0000-0000-0000-000000000001') = 1);
select 'meldungen-erledigt|' || ((select count(*) from popstop.reports where status = 'open') = 0 and (select count(*) from popstop.reports where status = 'removed' and handled_by = :'Z'::uuid) = 1 and (select count(*) from popstop.reports where status = 'dismissed') = 1);
set role authenticated;
select t.as_user(:'Z') as _ \gset
select 'erledigte-meldung-nicht-erneut-bearbeitbar|' || (t.err(format('select popstop.resolve_report(%L, true)', :'r1')) = 'not_found');

\echo --- Fotos und Profilbilder (Storage)
select t.as_user(:'L') as _ \gset
select 'eigenes-foto-hochladen|' || t.ok(format($$insert into storage.objects (bucket_id, name) values ('popstop-photos', %L)$$, :'L' || '/' || :'S1' || '/a.jpg'));
select 'in-fremden-ordner-hochladen-verboten|' || (not t.ok(format($$insert into storage.objects (bucket_id, name) values ('popstop-photos', %L)$$, :'T' || '/x.jpg')));
select 'in-fremden-bucket-hochladen-verboten|' || (not t.ok(format($$insert into storage.objects (bucket_id, name) values ('tresenschicht', %L)$$, :'L' || '/x.jpg')));
select 'ordner-ohne-uuid-hochladen-verboten|' || (not t.ok($$insert into storage.objects (bucket_id, name) values ('popstop-photos', 'irgendwas/x.jpg')$$));
select 'eigenes-profilbild-hochladen|' || t.ok(format($$insert into storage.objects (bucket_id, name) values ('popstop-avatars', %L)$$, :'L' || '/avatar.jpg'));
select 'profilbild-pfad-im-eigenen-ordner|' || (t.affected(format($$update popstop.profiles set avatar_path = %L where id = auth.uid()$$, :'L' || '/avatar.jpg')) = 1);
select 'profilbild-pfad-im-fremden-ordner-abgelehnt|' || (not t.ok(format($$update popstop.profiles set avatar_path = %L where id = auth.uid()$$, :'T' || '/avatar.jpg')));
select t.as_user(:'T') as _ \gset
select 'freund-sieht-foto|' || (t.rows(format($$select * from storage.objects where bucket_id = 'popstop-photos' and name like %L$$, :'L' || '/%')) = 1);
select 'freund-kann-fremdes-foto-nicht-loeschen|' || (t.affected($$delete from storage.objects where bucket_id = 'popstop-photos'$$) = 0);
select 'freund-kann-fremdes-foto-nicht-ersetzen|' || (t.affected($$update storage.objects set name = name where bucket_id = 'popstop-photos'$$) = 0);
select t.as_user(:'A') as _ \gset
select 'nicht-freund-sieht-foto-nicht|' || (t.rows($$select * from storage.objects where bucket_id = 'popstop-photos'$$) = 0);
select 'alle-mit-profil-sehen-profilbild|' || (t.rows($$select * from storage.objects where bucket_id = 'popstop-avatars'$$) = 1);
select 'tresenschicht-storage-weiter-lesbar|' || (t.rows($$select * from storage.objects where bucket_id = 'tresenschicht'$$) = 1);

\echo --- Registrierung (0005)
reset role;
select 'anon-hat-keine-tabellenrechte-in-popstop|' || ((select count(*) from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'popstop') = 0);
set role anon;
select 'anon-namenspruefung-frei|' || (popstop.username_available('freiername') and popstop.username_available(' @FreierName '));
select 'anon-namenspruefung-vergeben|' || (not popstop.username_available('lea') and not popstop.username_available('@Lea') and not popstop.username_available(' TIM '));
select 'anon-namenspruefung-reserviert-und-ungueltig|' || (not popstop.username_available('admin') and not popstop.username_available('Popstop') and not popstop.username_available('ab') and not popstop.username_available('.punkt') and not popstop.username_available('ende_') and not popstop.username_available('mit leer') and not popstop.username_available(null));
select 'anon-darf-sonst-nichts|' || (not t.ok($$select * from popstop.search_users('li')$$) and not t.ok($$select popstop.request_friend('lea')$$) and not t.ok('select * from popstop.profiles') and not t.ok('select * from popstop.public_profiles') and not t.ok($$select popstop.create_profile('x1x', 'X', '', '', date '2000-01-01')$$));
reset role;
insert into auth.users (id, email) values ('88888888-8888-8888-8888-888888888888', 'neu@x');
set role authenticated;
select t.as_user('88888888-8888-8888-8888-888888888888') as _ \gset
select 'reservierter-name-auch-serverseitig-abgelehnt|' || (not t.ok($$select popstop.create_profile('admin', 'A', '', '', date '2000-01-01')$$) and not t.ok($$select popstop.create_profile('Popstop', 'A', '', '', date '2000-01-01')$$));
select 'name-mit-punkt-am-rand-abgelehnt|' || (not t.ok($$select popstop.create_profile('.neu', 'A', '', '', date '2000-01-01')$$) and not t.ok($$select popstop.create_profile('neu_', 'A', '', '', date '2000-01-01')$$));
select 'vergebener-name-meldet-eindeutigkeit|' || (t.err($$select popstop.create_profile('lea', 'A', '', '', date '2000-01-01')$$) like '%profiles_username_key%');
select 'gueltiges-profil-ok|' || ((select username from popstop.create_profile('Neu.Er', 'Neu', '', '')) = 'neu.er');
reset role;
select 'name-danach-nicht-mehr-frei|' || (select not popstop.username_available('neu.er'));
set role authenticated;

\echo --- Mitteilungen (Push)
reset role;
-- Ana ist seit 30 Tagen dabei und hat nie geploppt; Lea und Tim haben frische Sessions.
update popstop.profiles set created_at = now() - interval '30 days' where id = :'A';
insert into popstop.push_subscriptions (user_id, endpoint, p256dh, auth) values (:'L', 'https://push/l', 'k', 'a'), (:'T', 'https://push/t', 'k', 'a'), (:'A', 'https://push/a', 'k', 'a');
select 'erinnerung-nicht-fuer-aktive|' || (not exists (select 1 from popstop.reminder_candidates(now()) where user_id in (:'L', :'T')));
select 'erinnerung-kommt-fuer-inaktive-an-einem-zufaelligen-tag|' || (exists (select 1 from generate_series(0, 40) d where exists (select 1 from popstop.reminder_candidates(now() + d * interval '1 day') c where c.user_id = :'A')));
select 'erinnerung-nicht-an-jedem-tag|' || ((select count(*) from generate_series(0, 39) d where exists (select 1 from popstop.reminder_candidates(now() + d * interval '1 day') c where c.user_id = :'A')) between 3 and 25);
select min(d) as first_day from generate_series(0, 40) d where exists (select 1 from popstop.reminder_candidates(now() + d * interval '1 day') c where c.user_id = :'A') \gset
-- Erinnerung gesendet: 14 Tage Pause, danach wieder möglich
insert into popstop.push_log (user_id, kind, sent_at) values (:'A', 'inactivity', now() + :first_day * interval '1 day');
select 'erinnerung-14-tage-pause|' || (not exists (select 1 from generate_series(:first_day + 1, :first_day + 13) d where exists (select 1 from popstop.reminder_candidates(now() + d * interval '1 day') c where c.user_id = :'A')));
select 'erinnerung-danach-wieder-moeglich|' || (exists (select 1 from generate_series(:first_day + 14, :first_day + 70) d where exists (select 1 from popstop.reminder_candidates(now() + d * interval '1 day') c where c.user_id = :'A')));
-- Nie am Tag nach einer anderen Mitteilung (und nicht am selben Tag)
delete from popstop.push_log;
insert into popstop.push_log (user_id, kind, sent_at) values (:'A', 'friend_request', now() + (:first_day - 1) * interval '1 day');
select 'erinnerung-nie-am-tag-nach-einer-mitteilung|' || (not exists (select 1 from popstop.reminder_candidates(now() + :first_day * interval '1 day') c where c.user_id = :'A'));
delete from popstop.push_log;
insert into popstop.push_log (user_id, kind, sent_at) values (:'A', 'friend_popcorn', now() + :first_day * interval '1 day');
select 'erinnerung-nicht-am-selben-tag-wie-eine-mitteilung|' || (not exists (select 1 from popstop.reminder_candidates(now() + :first_day * interval '1 day') c where c.user_id = :'A'));
delete from popstop.push_log;
select 'ohne-mitteilung-davor-kommt-sie-am-wuerfeltag|' || (exists (select 1 from popstop.reminder_candidates(now() + :first_day * interval '1 day') c where c.user_id = :'A'));
-- Ausgeschaltet: keine Erinnerung
insert into popstop.notification_prefs (user_id, inactivity) values (:'A', false) on conflict (user_id) do update set inactivity = false;
select 'erinnerung-aus-bedeutet-keine|' || (not exists (select 1 from popstop.reminder_candidates(now() + :first_day * interval '1 day') c where c.user_id = :'A'));
-- Freundschaftsanfrage und Freund isst Popcorn
select 'anfrage-geht-an-den-empfaenger|' || ((select count(*) from popstop.push_targets('friend_request', :'L', :'T')) = 1 and (select user_id from popstop.push_targets('friend_request', :'L', :'T')) = :'T');
insert into popstop.friendships (a, b, status) values (:'L', :'T', 'accepted') on conflict (a, b) do update set status = 'accepted';
select 'freund-isst-popcorn-geht-an-freunde-nicht-an-fremde|' || ((select array_agg(user_id order by user_id) from popstop.push_targets('friend_popcorn', :'L')) = array[:'T'::uuid]);
insert into popstop.notification_prefs (user_id, friend_popcorn) values (:'T', false) on conflict (user_id) do update set friend_popcorn = false;
select 'freund-isst-popcorn-aus-bedeutet-keine|' || ((select count(*) from popstop.push_targets('friend_popcorn', :'L')) = 0);
update popstop.notification_prefs set friend_popcorn = true where user_id = :'T';
insert into popstop.blocks (blocker, blocked) values (:'T', :'L') on conflict do nothing;
select 'gesperrte-bekommen-keine-mitteilung|' || ((select count(*) from popstop.push_targets('friend_popcorn', :'L')) = 0);
delete from popstop.blocks where blocker = :'T' and blocked = :'L';
insert into popstop.notification_prefs (user_id, friend_request) values (:'T', false) on conflict (user_id) do update set friend_request = false;
select 'anfrage-aus-bedeutet-keine|' || ((select count(*) from popstop.push_targets('friend_request', :'L', :'T')) = 0);
-- Nutzer dürfen die Versand-Funktionen nicht aufrufen und sehen nur ihre eigenen Abos
set role authenticated;
select t.as_user(:'L') as _ \gset
select 'nutzer-darf-versand-nicht-aufrufen|' || (not t.ok($$select * from popstop.reminder_candidates()$$) and not t.ok($$select * from popstop.push_targets('friend_popcorn', '11111111-1111-1111-1111-111111111111')$$) and not t.ok($$select popstop.log_push('11111111-1111-1111-1111-111111111111', 'inactivity')$$));
select 'nutzer-sieht-nur-eigene-abos|' || (t.rows('select * from popstop.push_subscriptions') = 1);
select 'nutzer-kann-fremdes-abo-nicht-anlegen|' || (not t.ok($$insert into popstop.push_subscriptions (user_id, endpoint, p256dh, auth) values ('22222222-2222-2222-2222-222222222222', 'https://push/x', 'k', 'a')$$));
select 'push-log-fuer-nutzer-unsichtbar|' || (not t.ok($$select * from popstop.push_log$$));
reset role;

\echo --- Konto löschen
select t.as_user(:'T') as _ \gset
select popstop.delete_my_data() as _ \gset
reset role;
select 'konto-loeschen-entfernt-alle-popstop-daten|' || (
  (select count(*) from popstop.profiles where id = :'T') = 0 and
  (select count(*) from popstop.sessions where user_id = :'T') = 0 and
  (select count(*) from popstop.likes where user_id = :'T') = 0 and
  (select count(*) from popstop.reactions where user_id = :'T') = 0 and
  (select count(*) from popstop.wishlist where user_id = :'T') = 0 and
  (select count(*) from popstop.notification_prefs where user_id = :'T') = 0 and
  (select count(*) from popstop.reports where reporter = :'T') = 0 and
  (select count(*) from popstop.friendships where a = :'T' or b = :'T') = 0 and
  (select count(*) from popstop.session_tags where user_id = :'T') = 0);
select 'konto-loeschen-laesst-anmeldekonto-stehen|' || ((select count(*) from auth.users where id = :'T') = 1);
select 'tresenschicht-am-ende-unveraendert|' || (t.fingerprint() = (select fp from t.before));
