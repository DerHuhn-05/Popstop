// Lädt die Karte erst, wenn sie gebraucht wird (MapLibre ist groß), mit Platzhalter und Rückfall ohne WebGL.
import { Component, lazy, Suspense, useMemo, type ReactNode } from 'react';
import type { CityEntry } from '../../domain/stats';
import type { CityPoint } from './WorldMap';

const WorldMap = lazy(() => import('./WorldMap'));

class MapErrorBoundary extends Component<{ children: ReactNode; height: number }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <div className="map-fallback" style={{ height: this.props.height }}>
          <p className="t-subhead muted">Die Karte kann auf diesem Gerät nicht angezeigt werden. Die Liste darunter zeigt alles.</p>
        </div>
      );
    return this.props.children;
  }
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function MapView({ cities, height = 320, label }: { cities: CityEntry[]; height?: number; label: string }) {
  const collected = useMemo(() => [...new Set(cities.map((c) => c.countryCode))], [cities]);
  const points = useMemo<CityPoint[]>(
    () =>
      cities
        .filter((c) => c.lat !== undefined && c.lon !== undefined)
        .map((c) => ({ key: c.key, city: c.city, country: c.country, sessions: c.sessions, lat: c.lat!, lon: c.lon! })),
    [cities],
  );
  const skeleton = <div className="map-skeleton" style={{ height }} aria-hidden="true" />;
  if (!webglAvailable())
    return (
      <div className="map-fallback" style={{ height }}>
        <p className="t-subhead muted">Die Karte braucht WebGL, das hier nicht verfügbar ist. Die Liste darunter zeigt alles.</p>
      </div>
    );
  return (
    <div className="map-frame">
      <MapErrorBoundary height={height}>
        <Suspense fallback={skeleton}>
          <WorldMap collected={collected} points={points} height={height} label={label} />
        </Suspense>
      </MapErrorBoundary>
    </div>
  );
}
