// Importiert Länder und Städte in popstop.countries und popstop.places (Supabase).
//
//   Länder:  Natural Earth 1:10m (Grenzen, deutscher Name)
//   Regionen: scripts/data/regions.json (aus scripts/build-regions.mjs, räumlich zugeordnet)
//   Städte:  GeoNames über das npm-Paket all-the-cities (Orte ab 1000 Einwohnern),
//            deutscher Name aus Natural Earth, wo es einen gibt
//
// Aufruf:
//   node scripts/import-places.mjs --dry-run              nur Daten aufbereiten und Zahlen zeigen
//   DATABASE_URL=postgresql://… node scripts/import-places.mjs
//
// DATABASE_URL: Supabase → Connect → Session pooler (Port 5432). Läuft nur in popstop.*,
// lässt sich wiederholen (Upsert) und löscht keine Orte, auf die Sessions verweisen könnten.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { continentOf } from '../src/domain/geo.ts';

const require = createRequire(import.meta.url);
const DRY = process.argv.includes('--dry-run');
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const CACHE = new URL('../.cache/', import.meta.url);

async function naturalEarth(name) {
  mkdirSync(CACHE, { recursive: true });
  const file = new URL(`${name}.geojson`, CACHE);
  if (!existsSync(file)) {
    console.log(`Lade ${name} …`);
    const res = await fetch(NE + name + '.geojson');
    if (!res.ok) throw new Error(`Download ${name} fehlgeschlagen: ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

const NE_CONTINENT = { Africa: 'AF', Asia: 'AS', Europe: 'EU', 'North America': 'NA', 'South America': 'SA', Oceania: 'OC', Antarctica: 'AN' };
// Erster echter Zwei-Buchstaben-Code: ISO_A2, sonst ISO_A2_EH (Frankreich, Norwegen, Kosovo; Taiwan steht als CN-TW).
const isoOf = (p) => [p.ISO_A2, p.ISO_A2_EH].find((c) => /^[A-Z]{2}$/.test(c ?? '')) ?? null;

// ---------- Länder ----------
const admin0 = await naturalEarth('ne_10m_admin_0_countries');
const countryMap = new Map(); // code -> { name, continent, polygons[] }
for (const f of admin0.features) {
  const code = isoOf(f.properties);
  if (!code || !f.geometry) continue;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const main = f.properties.ISO_A2 === code;
  const e = countryMap.get(code);
  const name = f.properties.NAME_DE || f.properties.NAME;
  const continent = continentOf(code) ?? NE_CONTINENT[f.properties.CONTINENT] ?? 'AN';
  if (!e) countryMap.set(code, { name, continent, polygons: [...polys], main });
  else {
    e.polygons.push(...polys);
    if (main && !e.main) Object.assign(e, { name, main });
  }
}

// ---------- Regionen ----------
const regionByGn = new Map(Object.entries(JSON.parse(readFileSync(new URL('./data/regions.json', import.meta.url), 'utf8'))));

// ---------- Städte ----------
const populated = await naturalEarth('ne_10m_populated_places');
const germanName = new Map();
for (const f of populated.features) {
  const p = f.properties;
  if (p.GEONAMESID > 0 && p.NAME_DE) germanName.set(p.GEONAMESID, p.NAME_DE);
}

const cities = require('all-the-cities');
const stats = { cities: cities.length, noCountry: 0, regionFallback: 0, german: 0, duplicates: 0 };
const places = new Map(); // country|region|city -> place
for (const c of cities) {
  const country = countryMap.get(c.country);
  if (!country) {
    stats.noCountry++;
    continue;
  }
  let region = regionByGn.get(`${c.country}.${c.adminCode}`);
  if (!region) {
    stats.regionFallback++;
    region = country.name;
  }
  const de = germanName.get(c.cityId);
  if (de) stats.german++;
  const city = de || c.name;
  const key = `${c.country}|${region}|${city}`;
  const prev = places.get(key);
  if (prev) {
    stats.duplicates++;
    if (prev.population >= c.population) continue;
  }
  const [lon, lat] = c.loc.coordinates;
  places.set(key, { country: c.country, region, city, lon, lat, population: c.population });
}

console.log(`Länder: ${countryMap.size}`);
console.log(
  `Städte: ${places.size} von ${stats.cities} (ohne Land in Natural Earth: ${stats.noCountry}, gleicher Name in derselben Region: ${stats.duplicates})`,
);
console.log(`  Region gefunden: ${(((stats.cities - stats.noCountry - stats.regionFallback) / (stats.cities - stats.noCountry)) * 100).toFixed(1)} %, sonst Landesname`);
console.log(`  deutscher Name aus Natural Earth: ${stats.german}`);
for (const probe of ['PT|Lissabon|Lissabon', 'DE|Berlin|Berlin', 'FR|Île-de-France|Paris', 'IT|Lazio|Rom', 'JP|Tokio|Tokio', 'GB|England|London'])
  console.log(`  Stichprobe ${probe}: ${places.has(probe) ? 'ok' : 'fehlt'}`);

if (DRY) process.exit(0);

// ---------- In die Datenbank ----------
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL fehlt. Mit --dry-run nur prüfen.');
  process.exit(1);
}
const pg = require('pg');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete('sslmode');
const local = ['localhost', '127.0.0.1', ''].includes(url.hostname) || url.hostname.startsWith('/');
// Supabase signiert mit eigener CA: Zertifikat unter Database → Settings → SSL Configuration herunterladen
// und den Pfad in SUPABASE_CA angeben (Standard: supabase/prod-ca-2021.crt). Die Verbindung wird damit geprüft.
let ssl = false;
if (!local) {
  const caPath = process.env.SUPABASE_CA || fileURLToPath(new URL('../supabase/prod-ca-2021.crt', import.meta.url));
  if (!existsSync(caPath)) {
    console.error(`CA-Zertifikat fehlt (${caPath}). In Supabase unter Database → Settings → SSL Configuration herunterladen.`);
    process.exit(1);
  }
  ssl = { ca: readFileSync(caPath, 'utf8') };
}
const client = new pg.Client({ connectionString: url.toString(), ssl });
await client.connect();
try {
  await client.query('begin');
  await client.query('set local search_path = popstop, extensions, public');
  const has = await client.query(`select to_regclass('popstop.places') is not null as ok`);
  if (!has.rows[0].ok) throw new Error('popstop.places fehlt. Zuerst die Migrationen 0001 bis 0003 ausführen.');
  const pop = await client.query(`select 1 from information_schema.columns where table_schema = 'popstop' and table_name = 'places' and column_name = 'population'`);
  if (!pop.rowCount) throw new Error('Spalte popstop.places.population fehlt. Zuerst die Migration 0003 ausführen.');

  let n = 0;
  for (const [code, c] of countryMap) {
    const geom = JSON.stringify({ type: 'MultiPolygon', coordinates: c.polygons });
    await client.query(
      `insert into popstop.countries (code, name_de, continent, geom)
       values ($1, $2, $3, st_multi(st_collectionextract(st_makevalid(st_setsrid(st_geomfromgeojson($4), 4326)), 3))::geography)
       on conflict (code) do update set name_de = excluded.name_de, continent = excluded.continent, geom = excluded.geom`,
      [code, c.name, c.continent, geom],
    );
    if (++n % 50 === 0) process.stdout.write(`\rLänder ${n}/${countryMap.size}`);
  }
  console.log(`\rLänder ${n}/${countryMap.size} geschrieben`);

  const rows = [...places.values()];
  const BATCH = 2000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    await client.query(
      `insert into popstop.places (country_code, region, city, geom, population)
       select x.country, x.region, x.city, st_setsrid(st_makepoint(x.lon, x.lat), 4326)::geography, coalesce(x.population, 0)
       from jsonb_to_recordset($1::jsonb) as x(country text, region text, city text, lon float8, lat float8, population int)
       on conflict (country_code, region, city) do update set geom = excluded.geom, population = excluded.population`,
      [JSON.stringify(chunk)],
    );
    process.stdout.write(`\rStädte ${Math.min(i + BATCH, rows.length)}/${rows.length}`);
  }
  console.log(' geschrieben');
  await client.query('analyze popstop.places');
  await client.query('commit');
  console.log('Fertig.');
} catch (e) {
  await client.query('rollback');
  console.error('\nAbgebrochen, nichts geändert:', e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
