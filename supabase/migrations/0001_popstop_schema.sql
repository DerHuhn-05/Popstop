-- Popstop, Teil 1: Konten, Sessions, Freunde.
--
-- Popstop liegt komplett im eigenen Schema "popstop" und fasst nichts an, was schon im Projekt liegt
-- (z. B. Tresenschicht im Schema "public"):
--   * Alle Tabellen, Funktionen, Policies und Ansichten stehen im Schema popstop.
--   * Kein Trigger auf auth.users, keine Änderung an public, keine Fremdschlüssel nach public.
--   * "create schema" ohne "if not exists": gibt es popstop schon, bricht das Skript ab, bevor etwas passiert.
-- Gemeinsam bleibt nur die Anmeldung (auth.users): dasselbe Konto kann sich in beiden Apps anmelden.

create schema popstop;

-- ---------- Tabellen ----------

create table popstop.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9._]{3,24}$'),
  first_name text not null check (char_length(first_name) between 1 and 50),
  last_name text not null default '' check (char_length(last_name) <= 50),
  city text not null default '',
  avatar_path text,
  created_at timestamptz not null default now()
);

-- Geburtsdatum: nur für die Altersprüfung, über die API nie lesbar (kein Recht, keine Policy).
create table popstop.profile_private (
  id uuid primary key references popstop.profiles on delete cascade,
  birth_date date not null
);

create table popstop.countries (
  code char(2) primary key,
  name_de text not null,
  continent char(2) not null
);

create table popstop.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references popstop.profiles on delete cascade,
  at timestamptz not null,
  created_at timestamptz not null default now(),
  late boolean not null default false,
  country_code char(2) not null references popstop.countries,
  region text not null,
  city text not null,
  accuracy_m int,                                  -- keine Koordinaten gespeichert
  details jsonb not null default '{}'::jsonb       -- Vibe, Ort-Art, Geschmack, Note …
);
create index on popstop.sessions (user_id, created_at desc);

create table popstop.prompt_state (
  user_id uuid primary key references popstop.profiles on delete cascade,
  no_until timestamptz
);

create table popstop.friendships (
  a uuid not null references popstop.profiles on delete cascade,   -- hat angefragt
  b uuid not null references popstop.profiles on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);

-- Alle sehen nur Benutzername und Profilbild.
create view popstop.public_profiles as
  select id, username, avatar_path from popstop.profiles;

-- ---------- Hilfsfunktionen ----------

create function popstop.are_friends(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = popstop, pg_temp as $$
  select exists (
    select 1 from popstop.friendships
    where status = 'accepted' and ((a = x and b = y) or (a = y and b = x))
  );
$$;

-- ---------- Schreibzugriffe nur über Funktionen (Regeln gelten serverseitig) ----------

-- Profil anlegen (nach dem Registrieren und Bestätigen). Mindestalter 16.
create function popstop.create_profile(p_username text, p_first_name text, p_last_name text, p_city text, p_birth date)
returns popstop.profiles language plpgsql security definer set search_path = popstop, pg_temp as $$
declare p popstop.profiles;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_birth is null or p_birth > current_date - interval '16 years' then raise exception 'too_young'; end if;
  insert into popstop.profiles (id, username, first_name, last_name, city)
  values (auth.uid(), lower(p_username), trim(p_first_name), trim(coalesce(p_last_name, '')), trim(coalesce(p_city, '')))
  returning * into p;
  insert into popstop.profile_private (id, birth_date) values (p.id, p_birth);
  return p;
end $$;

-- Nachtrag bis 24 Std., Ort aus der eigenen Sammlung, ohne GPS, löst keine Sperre aus.
create function popstop.check_in_late(at_time timestamptz, country char(2), region_name text, city_name text)
returns popstop.sessions language plpgsql security definer set search_path = popstop, pg_temp as $$
declare s popstop.sessions;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if at_time > now() or now() - at_time > interval '24 hours' then raise exception 'late_window'; end if;
  if not exists (
    select 1 from popstop.sessions
    where user_id = auth.uid() and country_code = country and region = region_name and city = city_name
  ) then raise exception 'place_not_in_collection'; end if;
  insert into popstop.sessions (user_id, at, late, country_code, region, city)
  values (auth.uid(), at_time, true, country, region_name, city_name)
  returning * into s;
  return s;
end $$;

-- Fehlklick: 10 Min. zurücknehmen.
create function popstop.undo_check_in(session_id uuid) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
begin
  delete from popstop.sessions
  where id = session_id and user_id = auth.uid() and now() - created_at <= interval '10 minutes';
  if not found then raise exception 'undo_window'; end if;
end $$;

-- „Nein“: 2 Std. nicht fragen.
create function popstop.say_no() returns void
language sql security definer set search_path = popstop, pg_temp as $$
  insert into popstop.prompt_state (user_id, no_until) values (auth.uid(), now() + interval '2 hours')
  on conflict (user_id) do update set no_until = excluded.no_until;
$$;

-- Konto löschen: entfernt nur die Popstop-Daten. Das Anmeldekonto (auth.users) bleibt, weil
-- es auch zu anderen Apps im Projekt gehören kann. Wer es ganz löschen will, tut das im Dashboard.
create function popstop.delete_my_data() returns void
language sql security definer set search_path = popstop, pg_temp as $$
  delete from popstop.profiles where id = auth.uid();
$$;

-- ---------- Rechte: nichts für anon, für angemeldete Nutzer nur das Nötige ----------

alter table popstop.profiles enable row level security;
alter table popstop.profile_private enable row level security;   -- ohne Policy und ohne Recht: für die API unsichtbar
alter table popstop.sessions enable row level security;
alter table popstop.prompt_state enable row level security;
alter table popstop.friendships enable row level security;
alter table popstop.countries enable row level security;

grant usage on schema popstop to authenticated;

-- Profile: man selbst und Freunde.
grant select on popstop.profiles to authenticated;
grant update (first_name, last_name, city, avatar_path) on popstop.profiles to authenticated;
create policy profiles_read on popstop.profiles for select to authenticated
  using (id = auth.uid() or popstop.are_friends(id, auth.uid()));
create policy profiles_update on popstop.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select on popstop.public_profiles to authenticated;

-- Sessions: selbst und Freunde lesen; nur die Details selbst ändern; selbst löschen; anlegen nur über Funktionen.
grant select, delete on popstop.sessions to authenticated;
grant update (details) on popstop.sessions to authenticated;
create policy sessions_read on popstop.sessions for select to authenticated
  using (user_id = auth.uid() or popstop.are_friends(user_id, auth.uid()));
create policy sessions_update on popstop.sessions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy sessions_delete on popstop.sessions for delete to authenticated
  using (user_id = auth.uid());

grant select on popstop.prompt_state to authenticated;
create policy prompt_state_read on popstop.prompt_state for select to authenticated using (user_id = auth.uid());

-- Freundschaften: anfragen, annehmen, beenden.
grant select, insert, delete on popstop.friendships to authenticated;
grant update (status) on popstop.friendships to authenticated;
create policy friendships_read on popstop.friendships for select to authenticated using (a = auth.uid() or b = auth.uid());
create policy friendships_request on popstop.friendships for insert to authenticated
  with check (a = auth.uid() and status = 'pending');
create policy friendships_accept on popstop.friendships for update to authenticated
  using (b = auth.uid() and status = 'pending') with check (b = auth.uid() and status = 'accepted');
create policy friendships_end on popstop.friendships for delete to authenticated using (a = auth.uid() or b = auth.uid());

grant select on popstop.countries to authenticated;
create policy countries_read on popstop.countries for select to authenticated using (true);

-- Funktionen nur für angemeldete Nutzer.
revoke all on function popstop.are_friends(uuid, uuid), popstop.create_profile(text, text, text, text, date),
  popstop.check_in_late(timestamptz, char, text, text), popstop.undo_check_in(uuid),
  popstop.say_no(), popstop.delete_my_data() from public;
grant execute on function popstop.are_friends(uuid, uuid), popstop.create_profile(text, text, text, text, date),
  popstop.check_in_late(timestamptz, char, text, text), popstop.undo_check_in(uuid),
  popstop.say_no(), popstop.delete_my_data() to authenticated;
