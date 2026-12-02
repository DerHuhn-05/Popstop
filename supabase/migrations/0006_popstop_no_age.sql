-- Popstop 0006: Kein Mindestalter mehr. Das Geburtsdatum wird nicht mehr abgefragt.
-- Läuft nach 0001 bis 0005 und fasst nur das Schema "popstop" an (Tresenschicht bleibt unberührt).
-- Die Funktion behält den Parameter p_birth (optional, wird ignoriert), damit ältere Aufrufe weiter laufen.

alter table popstop.profile_private alter column birth_date drop not null;

create or replace function popstop.create_profile(p_username text, p_first_name text, p_last_name text, p_city text, p_birth date default null)
returns popstop.profiles language plpgsql security definer set search_path = popstop, pg_temp as $$
declare p popstop.profiles;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into popstop.profiles (id, username, first_name, last_name, city)
  values (auth.uid(), lower(p_username), trim(p_first_name), trim(coalesce(p_last_name, '')), trim(coalesce(p_city, '')))
  returning * into p;
  return p;
end $$;
