// Sammlung und Statistik (aus statsOf() in Tresenschicht erweitert).
import type { Session } from './types';
import { continentOf, type ContinentCode } from './geo';
import { longestWeekStreak } from './badges';

export const cityKey = (s: Session) => `${s.place.countryCode}|${s.place.region}|${s.place.city}`;
export const regionKey = (s: Session) => `${s.place.countryCode}|${s.place.region}`;

export type CityEntry = {
  key: string;
  city: string;
  region: string;
  countryCode: string;
  country: string;
  sessions: number;
  first: number;
  last: number;
  lat?: number;
  lon?: number;
};

export type CountryEntry = { countryCode: string; country: string; continent?: ContinentCode; sessions: number; first: number };

function topBy<T>(xs: T[], f: (x: T) => string | undefined): string | undefined {
  const m = new Map<string, number>();
  for (const x of xs) {
    const k = f(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  let best: string | undefined;
  let n = 0;
  for (const [k, v] of m) if (v > n) [best, n] = [k, v];
  return best;
}

export function cities(sessions: Session[]): CityEntry[] {
  const m = new Map<string, CityEntry>();
  for (const s of sessions) {
    const k = cityKey(s);
    const e = m.get(k);
    if (e) {
      e.sessions++;
      e.first = Math.min(e.first, s.at);
      e.last = Math.max(e.last, s.at);
      if (e.lat === undefined && s.place.lat !== undefined) [e.lat, e.lon] = [s.place.lat, s.place.lon];
    } else {
      m.set(k, {
        key: k, city: s.place.city, region: s.place.region, countryCode: s.place.countryCode, country: s.place.country,
        sessions: 1, first: s.at, last: s.at, lat: s.place.lat, lon: s.place.lon,
      });
    }
  }
  return [...m.values()].sort((a, b) => b.sessions - a.sessions || b.last - a.last);
}

export function countries(sessions: Session[]): CountryEntry[] {
  const m = new Map<string, CountryEntry>();
  for (const s of [...sessions].sort((a, b) => a.at - b.at)) {
    const e = m.get(s.place.countryCode);
    if (e) e.sessions++;
    else m.set(s.place.countryCode, { countryCode: s.place.countryCode, country: s.place.country, continent: continentOf(s.place.countryCode), sessions: 1, first: s.at });
  }
  return [...m.values()].sort((a, b) => b.sessions - a.sessions);
}

export type Stats = ReturnType<typeof statsOf>;

export function statsOf(sessions: Session[]) {
  const rated = sessions.filter((s) => typeof s.details.rating === 'number');
  const avgRating = rated.length ? rated.reduce((a, s) => a + (s.details.rating ?? 0), 0) / rated.length : undefined;
  const best = rated.length ? [...rated].sort((a, b) => (b.details.rating ?? 0) - (a.details.rating ?? 0) || b.at - a.at)[0] : undefined;

  const spent = new Map<string, number>();
  for (const s of sessions) if (s.details.price) spent.set(s.details.price.currency, (spent.get(s.details.price.currency) ?? 0) + s.details.price.amount);

  const byWeekday = Array(7).fill(0) as number[]; // Mo..So
  const byHour = Array(24).fill(0) as number[];
  for (const s of sessions) {
    const d = new Date(s.at);
    byWeekday[(d.getDay() + 6) % 7]++;
    byHour[d.getHours()]++;
  }

  const cityList = cities(sessions);
  return {
    sessions: sessions.length,
    countries: new Set(sessions.map((s) => s.place.countryCode)).size,
    regions: new Set(sessions.map(regionKey)).size,
    cities: cityList.length,
    continents: new Set(sessions.map((s) => continentOf(s.place.countryCode)).filter(Boolean)).size,
    placeTypes: new Set(sessions.map((s) => s.details.placeType).filter(Boolean)).size,
    favoriteFlavor: topBy(sessions, (s) => s.details.flavor),
    favoritePlaceType: topBy(sessions, (s) => s.details.placeType),
    homeCity: cityList[0],
    topCities: cityList.slice(0, 5),
    avgRating,
    best,
    spent: [...spent.entries()].map(([currency, amount]) => ({ currency, amount })),
    byWeekday,
    byHour,
    longestWeekStreak: longestWeekStreak(sessions),
  };
}

export type Novelty = { newCountry: boolean; newRegion: boolean; newCity: boolean; nthHere: number };

/** Was die neue Session zur Sammlung beiträgt („Neu in deiner Sammlung“ / „Dein 3. Popcorn hier“). */
export function noveltyOf(before: Session[], s: Session): Novelty {
  return {
    newCountry: !before.some((b) => b.place.countryCode === s.place.countryCode),
    newRegion: !before.some((b) => regionKey(b) === regionKey(s)),
    newCity: !before.some((b) => cityKey(b) === cityKey(s)),
    nthHere: before.filter((b) => cityKey(b) === cityKey(s)).length + 1,
  };
}

/** Wie oft welche Gesamtnote (1 bis 5) vergeben wurde, plus Durchschnitt. */
export function ratingCounts(sessions: Session[]): { counts: [number, number, number, number, number]; total: number; avg?: number } {
  const counts: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let sum = 0;
  let total = 0;
  for (const s of sessions) {
    const r = s.details.rating;
    if (typeof r === 'number' && r >= 1 && r <= 5) {
      counts[r - 1]++;
      sum += r;
      total++;
    }
  }
  return { counts, total, avg: total ? sum / total : undefined };
}
