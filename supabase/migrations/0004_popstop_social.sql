-- Popstop, Teil 4: Freunde finden, Likes, Reaktionen, Kommentare, Merkliste, Markierungen (gemeinsame Session),
-- Meldungen, Mitteilungseinstellungen und Speicher für Fotos und Profilbilder. Nach 0001 bis 0003 ausführen.
--
-- Wie die Teile davor: alles im Schema popstop. Einzige Ausnahme sind zwei Buckets und ihre Zugriffsregeln im
-- Schema storage (Namen mit Präfix popstop-/popstop_; die Regeln gelten nur für diese beiden Buckets und ändern
-- nichts an bestehenden). Nicht wiederholbar: ein zweiter Lauf bricht am ersten Befehl ab, ohne etwas zu ändern.

do $$ begin
  if to_regclass('popstop.sessions') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'popstop' and table_name = 'sessions' and column_name = 'place_id') then
    raise exception 'Zuerst 0001 bis 0003 ausführen.';
  end if;
end $$;

-- ---------- Sperren ----------

create table popstop.blocks (
  blocker uuid not null references popstop.profiles on delete cascade,
  blocked uuid not null references popstop.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table popstop.blocks enable row level security;
grant select on popstop.blocks to authenticated;
create policy blocks_read on popstop.blocks for select to authenticated using (blocker = auth.uid());

-- ---------- Hilfsfunktionen (fragen nur nach Beziehungen, an denen man selbst beteiligt ist) ----------

create function popstop.has_profile() returns boolean
language sql stable security definer set search_path = popstop, pg_temp as $$
  select exists (select 1 from popstop.profiles where id = auth.uid());
$$;

-- Vorher konnte man damit Freundschaften beliebiger Dritter abfragen. Jetzt nur noch eigene.
create or replace function popstop.are_friends(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = popstop, pg_temp as $$
  select (x = auth.uid() or y = auth.uid()) and exists (
    select 1 from popstop.friendships
    where status = 'accepted' and ((a = x and b = y) or (a = y and b = x))
  );
$$;

create function popstop.is_blocked(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = popstop, pg_temp as $$
  select (x = auth.uid() or y = auth.uid()) and exists (
    select 1 from popstop.blocks where (blocker = x and blocked = y) or (blocker = y and blocked = x)
  );
$$;

-- „friends“, „pending_out“ (ich habe angefragt), „pending_in“ (er/sie hat mich angefragt) oder „none“.
create function popstop.relation_to(other uuid) returns text
language sql stable security definer set search_path = popstop, pg_temp as $$
  select case
    when exists (select 1 from popstop.friendships where status = 'accepted' and ((a = auth.uid() and b = other) or (a = other and b = auth.uid()))) then 'friends'
    when exists (select 1 from popstop.friendships where status = 'pending' and a = auth.uid() and b = other) then 'pending_out'
    when exists (select 1 from popstop.friendships where status = 'pending' and a = other and b = auth.uid()) then 'pending_in'
    else 'none'
  end;
$$;

-- Alle Angemeldeten mit Popstop-Profil sehen Benutzername und Profilbild, wie in den Anforderungen.
-- Wer nur ein Tresenschicht-Konto hat (kein Popstop-Profil), sieht nichts.
create or replace view popstop.public_profiles as
  select id, username, avatar_path from popstop.profiles
  where exists (select 1 from popstop.profiles me where me.id = auth.uid());

-- ---------- Freunde finden, anfragen, annehmen ----------

-- Direktes Schreiben in friendships entfällt: Anfragen laufen über die Funktionen unten (prüfen Sperren und Limits).
drop policy friendships_request on popstop.friendships;
drop policy friendships_accept on popstop.friendships;
drop policy friendships_end on popstop.friendships;
revoke insert, update, delete on popstop.friendships from authenticated;

-- Suche nach Benutzernamen (Anfang des Namens, mindestens 2 Zeichen, höchstens 20 Treffer).
-- Gesperrte Nutzer (in beide Richtungen) tauchen nicht auf.
create function popstop.search_users(q text)
returns table (id uuid, username text, avatar_path text, relation text)
language sql stable security definer set search_path = popstop, pg_temp as $$
  with t as (select trim(both '@' from lower(trim(coalesce(q, '')))) as term)
  select p.id, p.username, p.avatar_path, popstop.relation_to(p.id)
  from popstop.profiles p, t
  where popstop.has_profile()
    and char_length(t.term) >= 2
    and p.username like replace(replace(replace(t.term, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    and p.id <> auth.uid()
    and not popstop.is_blocked(p.id, auth.uid())
  order by (p.username = t.term) desc, p.username
  limit 20;
$$;

-- Anfrage per Benutzername (auch vom Link „Füg mich hinzu“). Hat die andere Seite schon angefragt, sind beide Freunde.
-- Antwort: „pending_out“ oder „friends“.
create function popstop.request_friend(p_username text) returns text
language plpgsql security definer set search_path = popstop, pg_temp as $$
declare me uuid := auth.uid(); other uuid; rel text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not popstop.has_profile() then raise exception 'no_profile'; end if;
  select id into other from popstop.profiles where username = trim(both '@' from lower(trim(coalesce(p_username, ''))));
  -- Gesperrt und nicht vorhanden sehen gleich aus: so verrät die Fehlermeldung keine Sperre.
  if other is null or popstop.is_blocked(me, other) then raise exception 'user_not_found'; end if;
  if other = me then raise exception 'self'; end if;
  rel := popstop.relation_to(other);
  if rel = 'friends' or rel = 'pending_out' then return rel; end if;
  if rel = 'pending_in' then
    update popstop.friendships set status = 'accepted' where a = other and b = me;
    return 'friends';
  end if;
  if (select count(*) from popstop.friendships where a = me and status = 'pending') >= 50 then raise exception 'too_many_requests'; end if;
  insert into popstop.friendships (a, b, status) values (me, other, 'pending');
  return 'pending_out';
end $$;

-- Anfrage annehmen oder ablehnen (nur der Empfänger).
create function popstop.respond_friend(requester uuid, accept boolean) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
begin
  if accept then
    update popstop.friendships set status = 'accepted' where a = requester and b = auth.uid() and status = 'pending';
  else
    delete from popstop.friendships where a = requester and b = auth.uid() and status = 'pending';
  end if;
  if not found then raise exception 'no_request'; end if;
end $$;

-- Eigene Anfrage zurückziehen.
create function popstop.cancel_request(target uuid) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
begin
  delete from popstop.friendships where a = auth.uid() and b = target and status = 'pending';
  if not found then raise exception 'no_request'; end if;
end $$;

-- Freundschaft beenden, ohne Benachrichtigung. Offene Markierungen zwischen beiden verfallen.
create function popstop.end_friendship(other uuid) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
begin
  delete from popstop.friendships
  where status = 'accepted' and ((a = auth.uid() and b = other) or (a = other and b = auth.uid()));
  if not found then raise exception 'not_friends'; end if;
  delete from popstop.session_tags t using popstop.sessions s
  where t.session_id = s.id and t.status = 'pending'
    and ((s.user_id = auth.uid() and t.user_id = other) or (s.user_id = other and t.user_id = auth.uid()));
end $$;

create function popstop.block_user(target uuid) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
begin
  if auth.uid() is null or not popstop.has_profile() then raise exception 'no_profile'; end if;
  if target = auth.uid() or not exists (select 1 from popstop.profiles where id = target) then raise exception 'user_not_found'; end if;
  insert into popstop.blocks (blocker, blocked) values (auth.uid(), target) on conflict do nothing;
  delete from popstop.friendships where (a = auth.uid() and b = target) or (a = target and b = auth.uid());
  delete from popstop.session_tags t using popstop.sessions s
  where t.session_id = s.id and t.status = 'pending'
    and ((s.user_id = auth.uid() and t.user_id = target) or (s.user_id = target and t.user_id = auth.uid()));
end $$;

create function popstop.unblock_user(target uuid) returns void
language sql security definer set search_path = popstop, pg_temp as $$
  delete from popstop.blocks where blocker = auth.uid() and blocked = target;
$$;

-- ---------- Gemeinsame Session: Freunde markieren ----------

alter table popstop.sessions add column shared_from uuid references popstop.sessions on delete set null;
create unique index sessions_shared_once on popstop.sessions (user_id, shared_from) where shared_from is not null;

-- Höchstens 3 Fotos und 280 Zeichen Notiz, auch wenn jemand die API direkt anspricht.
alter table popstop.sessions add constraint sessions_details_valid check (
  jsonb_typeof(details) = 'object'
  and (details -> 'photos' is null or (jsonb_typeof(details -> 'photos') = 'array' and jsonb_array_length(details -> 'photos') <= 3))
  and char_length(coalesce(details ->> 'note', '')) <= 280
);

create table popstop.session_tags (
  session_id uuid not null references popstop.sessions on delete cascade,
  user_id uuid not null references popstop.profiles on delete cascade,   -- der markierte Freund
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (session_id, user_id)
);
create index on popstop.session_tags (user_id, status);
alter table popstop.session_tags enable row level security;
grant select, delete on popstop.session_tags to authenticated;
-- Markierte sehen ihre Anfrage; Freunde sehen nur bestätigte Markierungen.
create policy tags_read on popstop.session_tags for select to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from popstop.sessions s where s.id = session_id and s.user_id = auth.uid())
  or (status = 'accepted' and exists (select 1 from popstop.sessions s where s.id = session_id))
);
-- Der Markierte kann sich selbst entfernen, der Besitzer kann Markierungen zurücknehmen.
create policy tags_delete on popstop.session_tags for delete to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from popstop.sessions s where s.id = session_id and s.user_id = auth.uid())
);

-- Freunde markieren: nur eigene Session, nur Freunde, höchstens 10, nur bis 24 Std. nach dem Popcorn
-- (so lange kann der Freund übernehmen). Antwort: Zahl der neu angefragten Freunde.
create function popstop.tag_friends(p_session uuid, p_friends uuid[]) returns int
language plpgsql security definer set search_path = popstop, pg_temp as $$
declare me uuid := auth.uid(); s popstop.sessions; f uuid; n int := 0; c int;
begin
  select * into s from popstop.sessions where id = p_session and user_id = me;
  if not found then raise exception 'session_not_found'; end if;
  if now() - s.at > interval '24 hours' then raise exception 'tag_window'; end if;
  foreach f in array coalesce(p_friends, '{}') loop
    if f = me or not popstop.are_friends(me, f) then raise exception 'not_friend'; end if;
    select count(*) into c from popstop.session_tags where session_id = p_session;
    if c >= 10 then raise exception 'too_many_tags'; end if;
    insert into popstop.session_tags (session_id, user_id) values (p_session, f) on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Markierung annehmen: legt die Session als Nachtrag für den Freund an (Ort und Zeit des Originals, ohne GPS,
-- ohne Badge-Wertung für neue Länder, löst keine Sperre aus). Ablehnen: Antwort null.
create function popstop.respond_tag(p_session uuid, p_accept boolean) returns popstop.sessions
language plpgsql security definer set search_path = popstop, pg_temp as $$
declare me uuid := auth.uid(); src popstop.sessions; s popstop.sessions;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  perform 1 from popstop.session_tags where session_id = p_session and user_id = me and status = 'pending' for update;
  if not found then raise exception 'no_pending_tag'; end if;
  if not p_accept then
    update popstop.session_tags set status = 'declined', responded_at = now() where session_id = p_session and user_id = me;
    return null;
  end if;
  select * into src from popstop.sessions where id = p_session;
  if src.id is null or not popstop.are_friends(src.user_id, me) then raise exception 'no_pending_tag'; end if;
  if now() - src.at > interval '24 hours' then raise exception 'tag_expired'; end if;
  insert into popstop.sessions (user_id, at, late, country_code, region, city, place_id, shared_from)
  values (me, src.at, true, src.country_code, src.region, src.city, src.place_id, src.id)
  returning * into s;
  update popstop.session_tags set status = 'accepted', responded_at = now() where session_id = p_session and user_id = me;
  return s;
end $$;

-- ---------- Likes, Reaktionen, Kommentare ----------

create table popstop.likes (
  session_id uuid not null references popstop.sessions on delete cascade,
  user_id uuid not null references popstop.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table popstop.likes enable row level security;
grant select, insert, delete on popstop.likes to authenticated;
create policy likes_read on popstop.likes for select to authenticated using (exists (select 1 from popstop.sessions s where s.id = session_id));
create policy likes_add on popstop.likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from popstop.sessions s where s.id = session_id));
create policy likes_remove on popstop.likes for delete to authenticated using (user_id = auth.uid());

create table popstop.reactions (
  session_id uuid not null references popstop.sessions on delete cascade,
  user_id uuid not null references popstop.profiles on delete cascade,
  reaction text not null check (reaction in ('lecker', 'neidisch', 'lustig', 'will ich auch')),
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)                  -- eine Reaktion je Person und Session
);
alter table popstop.reactions enable row level security;
grant select, insert, delete on popstop.reactions to authenticated;
grant update (reaction) on popstop.reactions to authenticated;
create policy reactions_read on popstop.reactions for select to authenticated using (exists (select 1 from popstop.sessions s where s.id = session_id));
create policy reactions_add on popstop.reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from popstop.sessions s where s.id = session_id));
create policy reactions_change on popstop.reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy reactions_remove on popstop.reactions for delete to authenticated using (user_id = auth.uid());

create table popstop.comments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references popstop.sessions on delete cascade,
  user_id uuid not null references popstop.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index on popstop.comments (session_id, created_at);
alter table popstop.comments enable row level security;
grant select, insert, delete on popstop.comments to authenticated;
create policy comments_read on popstop.comments for select to authenticated using (exists (select 1 from popstop.sessions s where s.id = session_id));
create policy comments_add on popstop.comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from popstop.sessions s where s.id = session_id));
-- Löschen: die eigenen Kommentare und alle unter den eigenen Sessions.
create policy comments_remove on popstop.comments for delete to authenticated using (
  user_id = auth.uid() or exists (select 1 from popstop.sessions s where s.id = session_id and s.user_id = auth.uid())
);

-- ---------- Merkliste und Mitteilungseinstellungen ----------

create table popstop.wishlist (
  user_id uuid not null references popstop.profiles on delete cascade,
  key text not null check (char_length(key) between 1 and 120),      -- z. B. „PT|Lissabon|Lissabon“ oder „PT“
  label text not null check (char_length(label) between 1 and 120),
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table popstop.wishlist enable row level security;
grant select, insert, delete on popstop.wishlist to authenticated;
create policy wishlist_own_read on popstop.wishlist for select to authenticated using (user_id = auth.uid());
create policy wishlist_own_add on popstop.wishlist for insert to authenticated with check (user_id = auth.uid());
create policy wishlist_own_remove on popstop.wishlist for delete to authenticated using (user_id = auth.uid());

create table popstop.notification_prefs (
  user_id uuid primary key references popstop.profiles on delete cascade,
  friend_request boolean not null default true,
  request_accepted boolean not null default true,
  friend_popcorn boolean not null default true,
  tagged boolean not null default true,
  badge boolean not null default true,
  movie_night boolean not null default true,
  inactivity boolean not null default false,
  social boolean not null default true
);
alter table popstop.notification_prefs enable row level security;
grant select, insert, update on popstop.notification_prefs to authenticated;
create policy prefs_read on popstop.notification_prefs for select to authenticated using (user_id = auth.uid());
create policy prefs_add on popstop.notification_prefs for insert to authenticated with check (user_id = auth.uid());
create policy prefs_change on popstop.notification_prefs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Meldungen und Prüfbereich ----------

create table popstop.admins (user_id uuid primary key references auth.users on delete cascade);
alter table popstop.admins enable row level security;   -- kein Recht, keine Policy: nur im SQL Editor pflegbar

create function popstop.is_admin() returns boolean
language sql stable security definer set search_path = popstop, pg_temp as $$
  select exists (select 1 from popstop.admins where user_id = auth.uid());
$$;

create table popstop.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references popstop.profiles on delete cascade,
  target_type text not null check (target_type in ('session', 'comment')),   -- Fotos und Texte einer Session: „session“
  target_id uuid not null,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  created_at timestamptz not null default now(),
  handled_by uuid references auth.users on delete set null,
  handled_at timestamptz,
  unique (reporter, target_type, target_id)
);
alter table popstop.reports enable row level security;   -- nur über die Funktionen unten

-- Melden: nur, was man selbst sehen darf, und nicht die eigenen Inhalte.
create function popstop.report_content(p_type text, p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = popstop, pg_temp as $$
declare me uuid := auth.uid(); author uuid; sess uuid; rid uuid;
begin
  if me is null or not popstop.has_profile() then raise exception 'no_profile'; end if;
  if p_type = 'session' then
    select user_id, id into author, sess from popstop.sessions where id = p_id;
  elsif p_type = 'comment' then
    select c.user_id, c.session_id into author, sess from popstop.comments c where c.id = p_id;
  else
    raise exception 'bad_type';
  end if;
  if author is null then raise exception 'not_found'; end if;
  -- sichtbar? Besitzer der Session oder Freund des Besitzers
  if not exists (select 1 from popstop.sessions s where s.id = sess and (s.user_id = me or popstop.are_friends(s.user_id, me))) then
    raise exception 'not_found';
  end if;
  if author = me then raise exception 'own_content'; end if;
  insert into popstop.reports (reporter, target_type, target_id, reason) values (me, p_type, p_id, btrim(p_reason))
  on conflict (reporter, target_type, target_id) do nothing
  returning id into rid;
  if rid is null then
    select id into rid from popstop.reports where reporter = me and target_type = p_type and target_id = p_id;
  end if;
  return rid;
end $$;

-- Prüfbereich (nur Admins): offene Meldungen mit Vorschau. Die Foto-Pfade zeigen, welche Dateien beim Entfernen
-- zusätzlich im Storage gelöscht werden müssen (SQL löscht nur den Verweis, nicht die Datei).
create function popstop.admin_reports()
returns table (id uuid, target_type text, target_id uuid, reason text, created_at timestamptz, reporter_username text, author_username text, preview text, photo_paths jsonb)
language plpgsql stable security definer set search_path = popstop, pg_temp as $$
begin
  if not popstop.is_admin() then raise exception 'not_admin'; end if;
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.created_at, rp.username, ap.username,
         case r.target_type when 'comment' then c.body else concat_ws(' · ', s.details ->> 'occasion', s.details ->> 'note') end,
         case r.target_type when 'session' then coalesce(s.details -> 'photos', '[]'::jsonb) else '[]'::jsonb end
  from popstop.reports r
  join popstop.profiles rp on rp.id = r.reporter
  left join popstop.comments c on r.target_type = 'comment' and c.id = r.target_id
  left join popstop.sessions s on r.target_type = 'session' and s.id = r.target_id
  left join popstop.profiles ap on ap.id = coalesce(c.user_id, s.user_id)
  where r.status = 'open'
  order by r.created_at;
end $$;

-- „Inhalt entfernen“ oder „Meldung verwerfen“. Eine Session bleibt in der Sammlung, nur Fotos, Notiz und Anlass gehen.
create function popstop.resolve_report(p_id uuid, p_remove boolean) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
declare r popstop.reports;
begin
  if not popstop.is_admin() then raise exception 'not_admin'; end if;
  select * into r from popstop.reports where id = p_id and status = 'open' for update;
  if not found then raise exception 'not_found'; end if;
  if p_remove then
    if r.target_type = 'comment' then
      delete from popstop.comments where id = r.target_id;
    else
      update popstop.sessions set details = details - 'photos' - 'note' - 'occasion' where id = r.target_id;
    end if;
  end if;
  update popstop.reports
  set status = case when p_remove then 'removed' else 'dismissed' end, handled_by = auth.uid(), handled_at = now()
  where id = p_id;
end $$;

-- ---------- Fotos und Profilbilder (Supabase Storage) ----------
-- Ordner = Besitzer: <user-id>/<session-id>/<datei> für Fotos, <user-id>/avatar.jpg für Profilbilder.

alter table popstop.profiles add constraint profiles_avatar_own_folder
  check (avatar_path is null or avatar_path like id::text || '/%');

-- Darf ich Dateien aus diesem Ordner sehen? Eigene und die von Freunden. Sicher gegen Ordnernamen, die keine UUID sind.
create function popstop.can_see_folder(folder text) returns boolean
language plpgsql stable security definer set search_path = popstop, pg_temp as $$
declare owner uuid;
begin
  begin owner := folder::uuid; exception when others then return false; end;
  return owner = auth.uid() or popstop.are_friends(owner, auth.uid());
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('popstop-photos', 'popstop-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('popstop-avatars', 'popstop-avatars', false, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy popstop_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'popstop-photos' and popstop.can_see_folder((storage.foldername(name))[1]));
-- Profilbilder sehen alle mit Popstop-Profil.
create policy popstop_avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'popstop-avatars' and popstop.has_profile());
create policy popstop_write on storage.objects for insert to authenticated
  with check (bucket_id in ('popstop-photos', 'popstop-avatars') and popstop.has_profile() and (storage.foldername(name))[1] = auth.uid()::text);
create policy popstop_change on storage.objects for update to authenticated
  using (bucket_id in ('popstop-photos', 'popstop-avatars') and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id in ('popstop-photos', 'popstop-avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy popstop_remove on storage.objects for delete to authenticated
  using (bucket_id in ('popstop-photos', 'popstop-avatars') and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Rechte auf Funktionen: nur Angemeldete, nie anon ----------

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'popstop'::regnamespace loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
