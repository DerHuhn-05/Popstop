// Weltkarte im Popstop-Skin: eigene Ländergrenzen (Natural Earth), keine fremden Kacheln.
// Gesammelte Länder in butter (butter-soft war auf hellem Grund heller als ungesammeltes Land und las sich wie ein Loch),
// Städte als ultra-Punkte, beim Herauszoomen zusammengefasst.
import { useEffect, useRef } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MLMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { countryName } from '../../domain/geo';

export type CityPoint = { key: string; city: string; country: string; sessions: number; lat: number; lon: number };

type Props = {
  collected: string[]; // ISO-Codes
  points: CityPoint[];
  height?: number;
  label: string;
};

type Palette = { ocean: string; land: string; border: string; got: string; gotLine: string; dot: string; dotLine: string; onDot: string };

/** Farben aus den Tokens, je nach Ansicht (hell, dunkel, hoher Kontrast). */
function palette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim();
  const contrast = document.documentElement.dataset.theme === 'contrast';
  return {
    ocean: v('--kernel'),
    land: contrast ? v('--surface') : v('--line'),
    border: contrast ? v('--ink') : v('--kernel'),
    got: v('--butter'),
    gotLine: contrast ? v('--ink') : v('--butter'),
    dot: v('--ultra'),
    dotLine: v('--kernel'),
    onDot: v('--on-ultra'),
  };
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const dataUrl = () => new URL('data/countries.geojson', document.baseURI).toString();

function pointsGeoJSON(points: CityPoint[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: points.map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      properties: { city: p.city, country: p.country, sessions: p.sessions },
    })),
  };
}

export default function WorldMap({ collected, points, height = 320, label }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef(new Map<number, maplibregl.Marker>());
  const latest = useRef({ collected, points });
  latest.current = { collected, points };

  // Karte einmal anlegen.
  useEffect(() => {
    if (!el.current) return;
    const p = palette();
    const m = new maplibregl.Map({
      container: el.current,
      style: {
        version: 8,
        sources: {
          countries: { type: 'geojson', data: dataUrl(), attribution: 'Grenzen: Natural Earth' },
          cities: { type: 'geojson', data: pointsGeoJSON(latest.current.points), cluster: true, clusterRadius: 36, clusterMaxZoom: 5, clusterProperties: { sessions: ['+', ['get', 'sessions']] } },
        },
        layers: [
          { id: 'ocean', type: 'background', paint: { 'background-color': p.ocean } },
          { id: 'land', type: 'fill', source: 'countries', paint: { 'fill-color': p.land } },
          { id: 'got', type: 'fill', source: 'countries', filter: ['in', ['get', 'code'], ['literal', latest.current.collected]], paint: { 'fill-color': p.got } },
          { id: 'border', type: 'line', source: 'countries', paint: { 'line-color': p.border, 'line-width': 0.6 } },
          { id: 'got-line', type: 'line', source: 'countries', filter: ['in', ['get', 'code'], ['literal', latest.current.collected]], paint: { 'line-color': p.gotLine, 'line-width': 1.5 } },
          { id: 'clusters', type: 'circle', source: 'cities', filter: ['has', 'point_count'], paint: { 'circle-color': p.dot, 'circle-radius': ['step', ['get', 'sessions'], 13, 10, 16, 50, 20], 'circle-stroke-color': p.dotLine, 'circle-stroke-width': 2 } },
          { id: 'city', type: 'circle', source: 'cities', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': p.dot, 'circle-radius': ['interpolate', ['linear'], ['get', 'sessions'], 1, 6, 10, 10], 'circle-stroke-color': p.dotLine, 'circle-stroke-width': 2 } },
        ],
      },
      center: [10, 25],
      zoom: -0.6,
      minZoom: -1,
      maxZoom: 9,
      renderWorldCopies: false,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      cooperativeGestures: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.current = m;

    // Zahl in den zusammengefassten Kreisen als HTML (keine Schrift-Kacheln nötig).
    const syncClusterLabels = () => {
      const seen = new Set<number>();
      for (const f of m.querySourceFeatures('cities', { filter: ['has', 'point_count'] })) {
        const id = f.properties?.cluster_id as number;
        if (seen.has(id)) continue;
        seen.add(id);
        if (!markers.current.has(id)) {
          const div = document.createElement('div');
          div.className = 'map-count';
          div.textContent = String(f.properties?.sessions ?? f.properties?.point_count);
          div.setAttribute('aria-hidden', 'true');
          markers.current.set(id, new maplibregl.Marker({ element: div }).setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).addTo(m));
        }
      }
      for (const [id, mk] of markers.current) if (!seen.has(id)) (mk.remove(), markers.current.delete(id));
    };
    m.on('render', () => {
      if (m.isSourceLoaded('cities')) syncClusterLabels();
    });

    // Antippen: Land oder Stadt anzeigen, zusammengefasste Kreise aufzoomen.
    const popup = new maplibregl.Popup({ closeButton: false, className: 'map-popup', offset: 10 });
    m.on('click', 'clusters', async (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const zoom = await (m.getSource('cities') as GeoJSONSource).getClusterExpansionZoom(f.properties?.cluster_id);
      m.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom, animate: !reducedMotion() });
    });
    m.on('click', (e) => {
      const city = m.queryRenderedFeatures(e.point, { layers: ['city'] })[0];
      if (city) {
        const n = city.properties?.sessions;
        popup.setLngLat(e.lngLat).setHTML(`<strong></strong><span></span>`).addTo(m);
        const node = popup.getElement();
        node.querySelector('strong')!.textContent = city.properties?.city;
        node.querySelector('span')!.textContent = ` · ${n} ${n === 1 ? 'Plopp-Moment' : 'Plopp-Momente'}`;
        return;
      }
      if (m.queryRenderedFeatures(e.point, { layers: ['clusters'] }).length) return;
      const land = m.queryRenderedFeatures(e.point, { layers: ['land'] })[0];
      if (!land) return popup.remove();
      const code = land.properties?.code as string;
      popup.setLngLat(e.lngLat).setHTML(`<strong></strong><span></span>`).addTo(m);
      const node = popup.getElement();
      node.querySelector('strong')!.textContent = countryName(code, land.properties?.name);
      node.querySelector('span')!.textContent = latest.current.collected.includes(code) ? ' · gesammelt' : ' · noch nicht gesammelt';
    });
    for (const layer of ['clusters', 'city', 'land']) {
      m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
    }

    // Auf die eigenen Städte zoomen, sobald die Länder geladen sind.
    m.once('load', () => fitToPoints(m, latest.current.points));

    // Farben bei Wechsel der Ansicht nachziehen.
    const repaint = () => {
      const q = palette();
      m.setPaintProperty('ocean', 'background-color', q.ocean);
      m.setPaintProperty('land', 'fill-color', q.land);
      m.setPaintProperty('border', 'line-color', q.border);
      m.setPaintProperty('got', 'fill-color', q.got);
      m.setPaintProperty('got-line', 'line-color', q.gotLine);
      for (const l of ['clusters', 'city']) {
        m.setPaintProperty(l, 'circle-color', q.dot);
        m.setPaintProperty(l, 'circle-stroke-color', q.dotLine);
      }
    };
    const mo = new MutationObserver(() => m.isStyleLoaded() && repaint());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => m.isStyleLoaded() && repaint();
    mq.addEventListener('change', onScheme);

    return () => {
      mo.disconnect();
      mq.removeEventListener('change', onScheme);
      markers.current.forEach((mk) => mk.remove());
      markers.current.clear();
      m.remove();
      map.current = null;
    };
  }, []);

  // Daten nachziehen, wenn sich Sammlung oder Städte ändern.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => {
      const filter: maplibregl.FilterSpecification = ['in', ['get', 'code'], ['literal', collected]];
      m.setFilter('got', filter);
      m.setFilter('got-line', filter);
      (m.getSource('cities') as GeoJSONSource | undefined)?.setData(pointsGeoJSON(points));
    };
    if (m.isStyleLoaded()) apply();
    else m.once('load', apply);
  }, [collected, points]);

  const summary = `${label}: ${collected.length} ${collected.length === 1 ? 'Land' : 'Länder'}, ${points.length} ${points.length === 1 ? 'Stadt' : 'Städte'}`;
  return <div ref={el} className="world-map" style={{ height }} role="img" aria-label={summary} />;
}

function fitToPoints(m: MLMap, points: CityPoint[]) {
  if (!points.length) return;
  if (points.length === 1) {
    m.jumpTo({ center: [points[0].lon, points[0].lat], zoom: 4 });
    return;
  }
  const b = new maplibregl.LngLatBounds();
  for (const p of points) b.extend([p.lon, p.lat]);
  m.fitBounds(b, { padding: { top: 40, bottom: 40, left: 32, right: 64 }, maxZoom: 5, animate: false });
}
