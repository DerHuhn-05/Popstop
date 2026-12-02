-- Popstop 0007: Mitteilungen (Web Push). Nur Schema "popstop". Genau drei Anlässe:
--   friend_request   jemand will dich als Freund hinzufügen
--   friend_popcorn   ein Freund isst gerade Popcorn
--   inactivity       seit mehr als 10 Tagen nicht geploppt: höchstens 1 Erinnerung in 14 Tagen, an einem
--                    zufällig verteilten Tag, nie am Tag nach einer anderen Mitteilung
-- Die Funktionen unten sind nur für die Server-Rolle (service_role) gedacht, die der Versand-Job benutzt.
-- Nicht wiederholbar: ein zweiter Lauf bricht am ersten create table ab.

-- Erinnerungen sind standardmäßig an (Prototyp). Bestehende Einstellungen bleiben unverändert.
alter table popstop.notification_prefs alter column inactivity set default true;

create table popstop.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references popstop.profiles on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  tz_offset_min int not null default 0 check (tz_offset_min between -840 and 840),
  created_at timestamptz not null default now()
);
create index on popstop.push_subscriptions (user_id);
alter table popstop.push_subscriptions enable row level security;
grant select, insert, update, delete on popstop.push_subscriptions to authenticated;
create policy push_sub_read on popstop.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_sub_add on popstop.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy push_sub_change on popstop.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_sub_remove on popstop.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- Was schon geschickt wurde (nur der Server liest und schreibt). Grundlage für die 14-Tage- und Folgetag-Regel.
create table popstop.push_log (
  id bigserial primary key,
  user_id uuid not null references popstop.profiles on delete cascade,
  kind text not null check (kind in ('friend_request', 'friend_popcorn', 'inactivity')),
  sent_at timestamptz not null default now()
);
create index on popstop.push_log (user_id, sent_at desc);
alter table popstop.push_log enable row level security;  -- ohne Regel: für Nutzer unsichtbar

-- Wer bekommt heute eine Erinnerung? Eine Zeile je Abo. Der Tag zählt in der Zeitzone des Geräts (tz_offset_min).
create function popstop.reminder_candidates(p_now timestamptz default now())
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = popstop, pg_temp as $$
  with u as (
    select p.id,
           coalesce((select max(s.at) from popstop.sessions s where s.user_id = p.id), p.created_at) as last_active,
           (select s.tz_offset_min from popstop.push_subscriptions s where s.user_id = p.id order by s.created_at desc limit 1) as tz
    from popstop.profiles p
    where coalesce((select inactivity from popstop.notification_prefs n where n.user_id = p.id), true)
  ), d as (
    select u.*, floor(extract(epoch from p_now + make_interval(mins => coalesce(tz, 0))) / 86400)::bigint as today from u
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth
  from d
  join popstop.push_subscriptions s on s.user_id = d.id
  where p_now - d.last_active > interval '10 days'
    -- höchstens eine Erinnerung in 14 Tagen
    and not exists (select 1 from popstop.push_log l where l.user_id = d.id and l.kind = 'inactivity' and l.sent_at > p_now - interval '14 days')
    -- nie am selben Tag oder am Tag nach irgendeiner Mitteilung
    and not exists (
      select 1 from popstop.push_log l
      where l.user_id = d.id
        and floor(extract(epoch from l.sent_at + make_interval(mins => coalesce(d.tz, 0))) / 86400)::bigint in (d.today, d.today - 1)
    )
    -- zufällig verteilt: an jedem berechtigten Tag klappt es mit Wahrscheinlichkeit 1 zu 4 (fester Wurf je Nutzer und Tag)
    and abs(hashtext(d.id::text || '|' || d.today::text)) % 4 = 0
$$;

-- Abos der Freunde, die bei diesem Anlass benachrichtigt werden wollen. p_actor ist, wer die Anfrage schickt
-- oder Popcorn isst. Für friend_request ist p_target der Empfänger, für friend_popcorn alle Freunde von p_actor.
create function popstop.push_targets(p_kind text, p_actor uuid, p_target uuid default null)
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = popstop, pg_temp as $$
  select s.user_id, s.endpoint, s.p256dh, s.auth
  from popstop.push_subscriptions s
  where case p_kind
    when 'friend_request' then
      s.user_id = p_target
      and coalesce((select friend_request from popstop.notification_prefs n where n.user_id = s.user_id), true)
    when 'friend_popcorn' then
      exists (select 1 from popstop.friendships f where f.status = 'accepted' and ((f.a = p_actor and f.b = s.user_id) or (f.b = p_actor and f.a = s.user_id)))
      and coalesce((select friend_popcorn from popstop.notification_prefs n where n.user_id = s.user_id), true)
    else false end
  and not exists (select 1 from popstop.blocks b where (b.blocker = s.user_id and b.blocked = p_actor) or (b.blocker = p_actor and b.blocked = s.user_id))
$$;

create function popstop.log_push(p_user uuid, p_kind text) returns void
language sql security definer set search_path = popstop, pg_temp as $$
  insert into popstop.push_log (user_id, kind) values (p_user, p_kind);
$$;

-- Nur der Server darf die Versand-Funktionen aufrufen.
revoke all on function popstop.reminder_candidates(timestamptz), popstop.push_targets(text, uuid, uuid), popstop.log_push(uuid, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema popstop to service_role;
    grant execute on function popstop.reminder_candidates(timestamptz), popstop.push_targets(text, uuid, uuid), popstop.log_push(uuid, text) to service_role;
  end if;
end $$;
