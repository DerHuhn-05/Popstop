-- Ortsauflösung mit echten Daten: nach 0001–0003 und scripts/import-places.mjs in einer Test-Datenbank ausführen.
-- Erwartet: Paris am Eiffelturm, Konstanz in DE, Kreuzlingen in CH, Strand → nächste Stadt, offenes Meer → unresolved.
insert into auth.users values ('11111111-1111-1111-1111-111111111111') on conflict do nothing;
set role authenticated; set request.jwt.sub = '11111111-1111-1111-1111-111111111111';
select count(*) from popstop.create_profile('lea', 'Lea', '', 'X', date '2000-01-01');
reset role;
create temp table probes (label text, lat float8, lon float8);
insert into probes values
 ('Lissabon, Praça do Comércio', 38.7075, -9.1364),
 ('Lissabon-Belém, am Tejo-Ufer', 38.6916, -9.2160),
 ('Paris, Eiffelturm', 48.8584, 2.2945),
 ('Berlin, Alexanderplatz', 52.5219, 13.4132),
 ('Konstanz (Grenze CH)', 47.6603, 9.1758),
 ('Kreuzlingen (CH)', 47.6505, 9.1747),
 ('Copacabana-Strand', -22.9711, -43.1822),
 ('Sylt, Westerland Strand', 54.9079, 8.2965),
 ('Tokio, Shibuya', 35.6595, 139.7005),
 ('New York, Times Square', 40.7580, -73.9855),
 ('Kleines Dorf: Hallstatt', 47.5622, 13.6493),
 ('Neuilly-sur-Seine, Zentrum', 48.8846, 2.2697),
 ('Weil am Rhein (DE) bei Basel', 47.5937, 7.6211),
 ('Mitten im Atlantik', 38.0, -30.0),
 ('Nordsee, 50 km vor der Küste', 54.5, 7.0);
create temp table res (label text, result text);
grant all on res, probes to authenticated;
do $$ declare r record; s popstop.sessions; begin
  for r in select * from probes loop
    update popstop.sessions set created_at = now() - interval '1 hour';  -- Sperre für den Test aufheben
    begin
      perform set_config('role', 'authenticated', true);
      s := popstop.check_in(r.lat, r.lon, 20);
      insert into res values (r.label, s.city || ' · ' || s.region || ' · ' || s.country_code);
    exception when others then insert into res values (r.label, 'Fehler: ' || sqlerrm); end;
    perform set_config('role', 'postgres', true);
  end loop; end $$;
select rpad(label, 32) || ' → ' || result from res;
set role authenticated;
select 'Kartenpunkte: ' || count(*) || ' Städte' from popstop.city_points();
