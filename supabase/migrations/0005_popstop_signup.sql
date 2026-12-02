-- Popstop, Teil 5: Registrierung mit echter Anmeldung. Nach 0001 bis 0004 ausführen.
-- Nur Schema popstop. Nicht wiederholbar: ein zweiter Lauf bricht am ersten Befehl ab, ohne etwas zu ändern.

do $$ begin
  if to_regclass('popstop.session_tags') is null then raise exception 'Zuerst 0001 bis 0004 ausführen.'; end if;
end $$;

-- Reservierte Namen gelten auch auf dem Server, nicht nur in der App.
create function popstop.reserved_username(p text) returns boolean
language sql immutable as $$
  select lower(p) = any (array['admin', 'popstop', 'support', 'hilfe', 'help', 'root', 'moderator', 'team', 'du']);
$$;
alter table popstop.profiles add constraint profiles_username_not_reserved check (not popstop.reserved_username(username));
alter table popstop.profiles add constraint profiles_username_edges check (username !~ '^[._]|[._]$');

-- Ist der Benutzername frei? Die App fragt das schon im ersten Schritt der Registrierung, also bevor man angemeldet ist.
-- Dafür darf auch anon diese eine Funktion aufrufen. Sie verrät nur „frei“ oder „nicht frei“.
create function popstop.username_available(p_username text) returns boolean
language sql stable security definer set search_path = popstop, pg_temp as $$
  with n as (select lower(trim(both '@' from trim(coalesce(p_username, '')))) as v)
  select n.v ~ '^[a-z0-9._]{3,24}$'
     and n.v !~ '^[._]|[._]$'
     and not popstop.reserved_username(n.v)
     and not exists (select 1 from popstop.profiles p where p.username = n.v)
  from n;
$$;

grant usage on schema popstop to anon;   -- anon hat keine Tabellenrechte, nur diese eine Funktion:
revoke all on function popstop.username_available(text) from public;
grant execute on function popstop.username_available(text) to anon, authenticated;
revoke all on function popstop.reserved_username(text) from public;
grant execute on function popstop.reserved_username(text) to authenticated;   -- Constraints laufen mit den Rechten des Schreibenden
