// Erzeugt scripts/data/regions.json: GeoNames-Regionsschlüssel (z. B. "FR.11") → Regionsname.
//
// Warum räumlich: Natural Earth gliedert manche Länder feiner als GeoNames (FR Départements statt Regionen,
// IT/ES Provinzen, GB Grafschaften), und gleiche Schlüssel meinen dort Verschiedenes (GeoNames FR.11 =
// Île-de-France, Natural Earth FR.11 = Aude). Deshalb wird jede Stadt in ihr Natural-Earth-Gebiet einsortiert;
// je GeoNames-Region gewinnt der häufigste Name (bei feinerer Gliederung die übergeordnete Region).
// Unter 60 % Übereinstimmung bleibt die Region leer (der Import nimmt dann den Landesnamen), außer bei OVERRIDES.
//
// Braucht eine leere lokale Postgres-Datenbank mit PostGIS, nur zum Rechnen:
//   REGIONS_DB=postgresql://postgres@localhost:5432/geo node scripts/build-regions.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pg = require('pg');
const cities = require('all-the-cities');

const OVERRIDES = {
  'GB.ENG': 'England', 'GB.SCT': 'Schottland', 'GB.WLS': 'Wales', 'GB.NIR': 'Nordirland',
  'IE.L': 'Leinster', 'IE.M': 'Munster', 'IE.C': 'Connacht', 'IE.U': 'Ulster',
  'RS.VO': 'Vojvodina',
};

const db = new pg.Client({ connectionString: process.env.REGIONS_DB });
await db.connect();
await db.query('create extension if not exists postgis');
await db.query('drop table if exists _a1, _ct');
await db.query('create table _a1 (iso text, gn text, name text, name_de text, region text, geom geometry)');
const a1 = JSON.parse(readFileSync(new URL('../.cache/ne_10m_admin_1_states_provinces.geojson', import.meta.url), 'utf8'));
for (const f of a1.features) {
  if (!f.geometry) continue;
  const p = f.properties;
  await db.query(
    'insert into _a1 values ($1, $2, $3, $4, $5, st_makevalid(st_setsrid(st_geomfromgeojson($6), 4326)))',
    [p.iso_a2, p.gn_a1_code, p.name, p.name_de, p.region, JSON.stringify(f.geometry)],
  );
}
await db.query('create index on _a1 using gist (geom)');
await db.query('create table _ct (country text, admin text, geom geometry)');
for (let i = 0; i < cities.length; i += 5000) {
  const rows = cities.slice(i, i + 5000).map((c) => ({ country: c.country, admin: c.adminCode, lon: c.loc.coordinates[0], lat: c.loc.coordinates[1] }));
  await db.query(
    `insert into _ct select x.country, x.admin, st_setsrid(st_makepoint(x.lon, x.lat), 4326)
     from jsonb_to_recordset($1::jsonb) x(country text, admin text, lon float8, lat float8)`,
    [JSON.stringify(rows)],
  );
}
const { rows } = await db.query(`
  with lbl as (
    select ct.country, ct.admin,
      case when a.gn = ct.country || '.' || ct.admin then coalesce(nullif(a.name_de, ''), a.name)
           else coalesce(nullif(a.region, ''), nullif(a.name_de, ''), a.name) end as label
    from _ct ct join lateral (select * from _a1 a where a.iso = ct.country and st_covers(a.geom, ct.geom) limit 1) a on true
    where ct.admin <> ''
  ), votes as (
    select country, admin, label, count(*) n, sum(count(*)) over (partition by country, admin) total from lbl group by 1, 2, 3
  )
  select distinct on (country, admin) country || '.' || admin as gn, label, n, total from votes order by country, admin, n desc`);
await db.query('drop table _a1, _ct');
await db.end();

const out = {};
let unsure = 0;
for (const r of rows) {
  if (OVERRIDES[r.gn]) out[r.gn] = OVERRIDES[r.gn];
  else if (Number(r.n) / Number(r.total) >= 0.6) out[r.gn] = r.label;
  else unsure++;
}
for (const [k, v] of Object.entries(OVERRIDES)) out[k] = v;
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(new URL('./data/regions.json', import.meta.url), JSON.stringify(sorted, null, 0).replace(/,"/g, ',\n"') + '\n');
console.log(`regions.json: ${Object.keys(sorted).length} Regionen, ${unsure} unsicher (→ Landesname)`);
