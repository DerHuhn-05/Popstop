// Standort bestimmen und in Stadt, Region und Land auflösen.
// Demo-Modus: im Browser über Photon (komoot). Mit Backend: die Position geht an den Server,
// wird dort aufgelöst und verworfen; gespeichert werden nur Land, Region, Stadt, Zeitpunkt und Genauigkeit.
import type { Place } from '../domain/types';
import { countryName } from '../domain/geo';
import { RULES } from '../domain/rules';

export type LocateResult =
  | { ok: true; place: Place; accuracy: number }
  | { ok: false; reason: 'unsupported' | 'denied' | 'timeout' | 'inaccurate' | 'resolve'; accuracy?: number };

export function getPosition(timeoutMs = 15_000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject({ code: -1 });
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 });
  });
}

export async function reverseGeocode(lat: number, lon: number): Promise<Place | undefined> {
  const url = `https://photon.komoot.io/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&lang=de&limit=1`;
  const res = await fetch(url);
  if (!res.ok) return undefined;
  const json = await res.json();
  const p = json?.features?.[0]?.properties;
  if (!p?.countrycode) return undefined;
  const cc = String(p.countrycode).toUpperCase();
  const city = p.city || p.town || p.village || p.county || p.name || p.state;
  return {
    countryCode: cc,
    country: countryName(cc, p.country),
    region: p.state || p.county || city || '',
    city: city || p.country,
  };
}

/**
 * Mittelpunkt der Stadt für die Karte. Gespeichert wird nur dieser Punkt, nie die eigene Position.
 * Mit Backend kommt er aus popstop.places; im Demo-Modus aus einer Photon-Suche nach der Stadt.
 * Klappt das nicht, auf etwa 5 km gerundet.
 */
export async function cityCenter(place: Place, lat: number, lon: number): Promise<{ lat: number; lon: number }> {
  const round = (v: number) => Math.round(v * 20) / 20;
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(place.city)}&lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&limit=1&lang=de&osm_tag=place`;
    const res = await fetch(url);
    const p = (await res.json())?.features?.[0];
    const [clon, clat] = p?.geometry?.coordinates ?? [];
    if (typeof clat === 'number' && String(p.properties?.countrycode).toUpperCase() === place.countryCode) return { lat: clat, lon: clon };
  } catch {
    /* gerundet weiter */
  }
  return { lat: round(lat), lon: round(lon) };
}

export async function locate(): Promise<LocateResult> {
  if (!('geolocation' in navigator)) return { ok: false, reason: 'unsupported' };
  let pos: GeolocationPosition;
  try {
    pos = await getPosition();
  } catch (e) {
    const code = (e as GeolocationPositionError)?.code;
    return { ok: false, reason: code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unsupported' };
  }
  const accuracy = Math.round(pos.coords.accuracy);
  if (accuracy > RULES.maxAccuracyM) return { ok: false, reason: 'inaccurate', accuracy };
  try {
    const place = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
    if (!place) return { ok: false, reason: 'resolve', accuracy };
    const center = await cityCenter(place, pos.coords.latitude, pos.coords.longitude);
    return { ok: true, place: { ...place, ...center }, accuracy };
  } catch {
    return { ok: false, reason: 'resolve', accuracy };
  }
}

export const LOCATE_ERRORS: Record<Exclude<LocateResult, { ok: true }>['reason'], string> = {
  unsupported: 'Dein Gerät kann den Standort nicht bestimmen. Ohne Standort gibt es keinen Check-in.',
  denied: 'Popstop darf deinen Standort nicht sehen. Erlaube ihn in den Einstellungen, sonst gibt es keinen Check-in.',
  timeout: 'Der Standort hat zu lange gebraucht. Versuch es gleich noch mal, am besten draußen oder am Fenster.',
  inaccurate: `Der Standort ist zu ungenau (mehr als ${RULES.maxAccuracyM} m). Versuch es gleich noch mal.`,
  resolve: 'Wir konnten den Ort nicht auflösen. Prüf deine Verbindung und versuch es noch mal.',
};
