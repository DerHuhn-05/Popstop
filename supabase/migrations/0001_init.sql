-- Popstop: Grundschema für Supabase (EU, Frankfurt).
-- Alle Sperren und die Ortsauflösung gelten serverseitig. Werte wie in src/domain/rules.ts.

create extension if not exists postgis;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9._]{3,24}$'),
  first_name text not null,
  last_name text not null default '',
  city text not null default '',
  birth_date date not null check (birth_date <= (current_date - interval '16 years')),
  avatar_path text,
  created_at timestamptz not null default now()
);

-- Ländergrenzen (Natural Earth) und Städte/Regionen weltweit; Import separat.
create table public.countries (code char(2) primary key, name_de text not null, continent char(2) not null, geom geography(MultiPolygon) not null);
create table public.places (
  id bigserial primary key,
  country_code char(2) not null references public.countries,
  region text not null,
  city text not null,
  geom geography(Point) not null,
  unique (country_code, region, city)
);
create index on public.places using gist (geom);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  at timestamptz not null,
  created_at timestamptz not null default now(),
  late boolean not null default false,
  country_code char(2) not null references public.countries,
  region text not null,
  city text not null,
  accuracy_m int,                                   -- keine Koordinaten gespeichert
  details jsonb not null default '{}'::jsonb        -- Vibe, Ort-Art, Geschmack, Note …
);
create index on public.sessions (user_id, created_at desc);

create table public.prompt_state (user_id uuid primary key references public.profiles on delete cascade, no_until timestamptz);

create table public.friendships (
  a uuid not null references public.profiles on delete cascade,
  b uuid not null references public.profiles on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a, b), check (a <> b)
);

create or replace function public.are_friends(x uuid, y uuid) returns boolean language sql stable as $$
  select exists (select 1 from public.friendships where status = 'accepted' and ((a = x and b = y) or (a = y and b = x)));
$$;

-- Check-in: Sperre 20 Min., Genauigkeit ≤ 100 m, Ortsauflösung auf dem Server, Position wird verworfen.
create or replace function public.check_in(lat double precision, lon double precision, accuracy int)
returns public.sessions language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  last_live timestamptz;
  p record;
  s public.sessions;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if accuracy is null or accuracy > 100 then raise exception 'inaccurate'; end if;
  select max(created_at) into last_live from sessions where user_id = uid and not late;
  if last_live is not null and now() - last_live < interval '20 minutes' then raise exception 'cooldown'; end if;

  select pl.country_code, pl.region, pl.city into p
  from places pl
  join countries c on c.code = pl.country_code
  where st_covers(c.geom, st_makepoint(lon, lat)::geography)
  order by pl.geom <-> st_makepoint(lon, lat)::geography
  limit 1;
  if p is null then raise exception 'unresolved'; end if;

  insert into sessions (user_id, at, country_code, region, city, accuracy_m)
  values (uid, now(), p.country_code, p.region, p.city, accuracy)
  returning * into s;
  delete from prompt_state where user_id = uid;
  return s;
end $$;

-- Nachtrag bis 24 Std., Ort aus der eigenen Sammlung, ohne GPS.
create or replace function public.check_in_late(at_time timestamptz, country char(2), region_name text, city_name text)
returns public.sessions language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); s public.sessions;
begin
  if at_time > now() or now() - at_time > interval '24 hours' then raise exception 'late_window'; end if;
  if not exists (select 1 from sessions where user_id = uid and country_code = country and region = region_name and city = city_name) then
    raise exception 'place_not_in_collection';
  end if;
  insert into sessions (user_id, at, late, country_code, region, city) values (uid, at_time, true, country, region_name, city_name) returning * into s;
  return s;
end $$;

-- Fehlklick: 10 Min. zurücknehmen.
create or replace function public.undo_check_in(session_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from sessions where id = session_id and user_id = auth.uid() and now() - created_at <= interval '10 minutes';
  if not found then raise exception 'undo_window'; end if;
end $$;

-- „Nein“: 2 Std. nicht fragen.
create or replace function public.say_no() returns void language sql security definer set search_path = public as $$
  insert into prompt_state (user_id, no_until) values (auth.uid(), now() + interval '2 hours')
  on conflict (user_id) do update set no_until = excluded.no_until;
$$;

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.prompt_state enable row level security;
alter table public.friendships enable row level security;

create policy "profiles: alle sehen Grunddaten" on public.profiles for select using (auth.role() = 'authenticated');
create policy "profiles: selbst ändern" on public.profiles for update using (id = auth.uid());
create policy "sessions: selbst und Freunde lesen" on public.sessions for select using (user_id = auth.uid() or public.are_friends(user_id, auth.uid()));
create policy "sessions: Details selbst ändern" on public.sessions for update using (user_id = auth.uid());
create policy "sessions: selbst löschen" on public.sessions for delete using (user_id = auth.uid());
-- Kein insert-Recht: Check-ins nur über check_in() / check_in_late().
create policy "prompt_state: selbst" on public.prompt_state for select using (user_id = auth.uid());
create policy "friendships: Beteiligte" on public.friendships for all using (a = auth.uid() or b = auth.uid());
