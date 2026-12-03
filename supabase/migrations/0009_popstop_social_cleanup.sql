-- Popstop 0009: Likes und Kommentare werden mit der App abgeglichen. Reaktionen, Markierungen und Wunschliste
-- fallen komplett weg. Nur Schema "popstop". Läuft nach 0001 bis 0008. Entfernt dauerhaft Daten der drei Funktionen.

-- Freundschaft beenden und Sperren ohne die Markierungs-Tabelle.
create or replace function popstop.end_friendship(other uuid) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
begin
  delete from popstop.friendships
  where status = 'accepted' and ((a = auth.uid() and b = other) or (a = other and b = auth.uid()));
  if not found then raise exception 'not_friends'; end if;
end $$;

create or replace function popstop.block_user(target uuid) returns void
language plpgsql security definer set search_path = popstop, pg_temp as $$
begin
  if auth.uid() is null or not popstop.has_profile() then raise exception 'no_profile'; end if;
  if target = auth.uid() or not exists (select 1 from popstop.profiles where id = target) then raise exception 'user_not_found'; end if;
  insert into popstop.blocks (blocker, blocked) values (auth.uid(), target) on conflict do nothing;
  delete from popstop.friendships where (a = auth.uid() and b = target) or (a = target and b = auth.uid());
end $$;

-- Markierungen, Reaktionen, Wunschliste entfernen.
drop function if exists popstop.tag_friends(uuid, uuid[]);
drop function if exists popstop.respond_tag(uuid, boolean);
drop table if exists popstop.session_tags cascade;
drop table if exists popstop.reactions cascade;
drop table if exists popstop.wishlist cascade;
alter table popstop.sessions drop column if exists shared_from cascade;

-- Likes und Kommentare zu allen Sessions, die ich sehen darf (eigene und die von Freunden), in einem Aufruf.
-- Kommentare tragen den Benutzernamen mit, weil Kommentierende nicht alle meine Freunde sein müssen.
create or replace function popstop.social() returns jsonb
language sql stable security definer set search_path = popstop, pg_temp as $$
  with vis as (
    select s.id from popstop.sessions s
    where auth.uid() is not null
      and (s.user_id = auth.uid() or popstop.are_friends(s.user_id, auth.uid()))
      and not popstop.is_blocked(s.user_id, auth.uid())
  )
  select jsonb_build_object(
    'likes', coalesce((
      select jsonb_agg(jsonb_build_object('session_id', l.session_id, 'user_id', l.user_id))
      from (select l.* from popstop.likes l join vis on vis.id = l.session_id
            where not popstop.is_blocked(l.user_id, auth.uid()) order by l.created_at desc limit 5000) l), '[]'::jsonb),
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'session_id', c.session_id, 'user_id', c.user_id, 'username', p.username,
                                          'body', c.body, 'created_at', c.created_at) order by c.created_at)
      from (select c.* from popstop.comments c join vis on vis.id = c.session_id
            where not popstop.is_blocked(c.user_id, auth.uid()) order by c.created_at desc limit 5000) c
      join popstop.profiles p on p.id = c.user_id), '[]'::jsonb)
  );
$$;

revoke all on function popstop.social() from public, anon;
grant execute on function popstop.social() to authenticated;
