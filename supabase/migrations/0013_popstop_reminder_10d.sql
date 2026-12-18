-- Popstop, Teil 13: Erinnerung alle 10 Tage. Nach 0012 ausführen. Nur Schema "popstop".
-- Wer seit über 10 Tagen nicht geploppt hat, bekommt eine Erinnerung, danach frühestens wieder nach 10 Tagen.
-- Kein Zufall mehr. Weiterhin nie am selben Tag oder am Tag nach einer anderen Mitteilung.
create or replace function popstop.reminder_candidates(p_now timestamptz default now())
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
    and not exists (select 1 from popstop.push_log l where l.user_id = d.id and l.kind = 'inactivity' and l.sent_at > p_now - interval '10 days' + interval '1 hour')
    and not exists (
      select 1 from popstop.push_log l
      where l.user_id = d.id
        and floor(extract(epoch from l.sent_at + make_interval(mins => coalesce(d.tz, 0))) / 86400)::bigint in (d.today, d.today - 1)
    )
$$;
revoke all on function popstop.reminder_candidates(timestamptz) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function popstop.reminder_candidates(timestamptz) to service_role;
  end if;
end $$;
