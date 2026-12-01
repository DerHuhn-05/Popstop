// Erzeugt public/data/countries.geojson für die Karte im Popstop-Skin:
// Natural Earth 1:50m, vereinfacht, nur ISO-Code und deutscher Name. Keine Kachel-Server nötig.
// Aufruf: node scripts/build-map-data.mjs
import { mkdirSync, existsSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import mapshaper from 'mapshaper';

const SRC = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
const cache = new URL('../.cache/ne_50m_admin_0_countries.geojson', import.meta.url);
const out = new URL('../public/data/countries.geojson', import.meta.url);

mkdirSync(new URL('../.cache/', import.meta.url), { recursive: true });
if (!existsSync(cache)) {
  console.log('Lade Natural Earth 1:50m …');
  const res = await fetch(SRC);
  if (!res.ok) throw new Error(`Download fehlgeschlagen: ${res.status}`);
  writeFileSync(cache, Buffer.from(await res.arrayBuffer()));
}

// ISO-Code: erster echter Zwei-Buchstaben-Code aus ISO_A2 / ISO_A2_EH (Frankreich, Norwegen, Kosovo, Taiwan).
const raw = JSON.parse(readFileSync(cache, 'utf8'));
for (const f of raw.features) {
  const p = f.properties;
  const code = [p.ISO_A2, p.ISO_A2_EH].find((c) => /^[A-Z]{2}$/.test(c ?? '')) ?? null;
  f.properties = { code, name: p.NAME_DE || p.NAME };
}
raw.features = raw.features.filter((f) => f.properties.code);

const result = await mapshaper.applyCommands(
  '-i in.json -dissolve2 code copy-fields=name -simplify 12% keep-shapes -o out.json format=geojson precision=0.01',
  { 'in.json': JSON.stringify(raw) },
);
writeFileSync(out, result['out.json']);
console.log(`countries.geojson: ${(statSync(out).size / 1024).toFixed(0)} KB, ${raw.features.length} Gebiete`);
