// 33 Popstop-Badges in fünf Gruppen, innerhalb jeder Gruppe von leicht nach schwer.
// Regel: keine Badges für reine Menge pro Tag.
import type { Session } from './types';
import { continentOf } from './geo';
import { FLAVORS, PLACE_TYPES } from './options';

export type BadgeGroup = 'Sammeln' | 'Reisen' | 'Orte' | 'Geschmack' | 'Momente';

export type BadgeDef = {
  id: string;
  group: BadgeGroup;
  name: string;
  condition: string;
  goal: number;
  progress: (sessions: Session[]) => number;
};

const count = (xs: Session[], f: (s: Session) => boolean) => xs.filter(f).length;
const distinct = (xs: Session[], f: (s: Session) => string | undefined) => {
  const set = new Set<string>();
  for (const s of xs) {
    const v = f(s);
    if (v) set.add(v);
  }
  return set.size;
};
/** Nachträge zählen nicht für neue Länder (und damit Kontinente). */
const live = (xs: Session[]) => xs.filter((s) => !s.late);
const cityKey = (s: Session) => `${s.place.countryCode}|${s.place.region}|${s.place.city}`;

function maxPerCity(xs: Session[]): number {
  const m = new Map<string, number>();
  let best = 0;
  for (const s of xs) {
    const n = (m.get(cityKey(s)) ?? 0) + 1;
    m.set(cityKey(s), n);
    best = Math.max(best, n);
  }
  return best;
}

/** ISO-Wochennummer als fortlaufender Index (Montag als Wochenstart). */
export function weekIndex(ms: number): number {
  const d = new Date(ms);
  const day = (d.getDay() + 6) % 7; // Mo=0
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  return Math.round(monday.getTime() / (7 * 86_400_000));
}

export function longestWeekStreak(xs: Session[]): number {
  const weeks = [...new Set(xs.map((s) => weekIndex(s.at)))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < weeks.length; i++) {
    run = i > 0 && weeks[i] === weeks[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

const hasAllRatings = (s: Session) => {
  const r = s.details.ratings;
  return !!r && [r.crisp, r.fresh, r.taste, r.butter, r.value].every((v) => typeof v === 'number');
};

export const BADGES: BadgeDef[] = [
  // Innerhalb jeder Gruppe von leicht nach schwer sortiert.
  { id: 'first-bite', group: 'Sammeln', name: 'Erster Bissen', condition: '1. Plopp-Moment', goal: 1, progress: (x) => x.length },
  { id: 'snacker', group: 'Sammeln', name: 'Snacker', condition: '10 Plopp-Momente', goal: 10, progress: (x) => x.length },
  { id: 'pro', group: 'Sammeln', name: 'Popcorn-Profi', condition: '50 Plopp-Momente', goal: 50, progress: (x) => x.length },
  { id: 'legend', group: 'Sammeln', name: 'Popcorn-Legende', condition: '150 Plopp-Momente', goal: 150, progress: (x) => x.length },
  { id: 'god', group: 'Sammeln', name: 'Popcorn-Gott', condition: '500 Plopp-Momente', goal: 500, progress: (x) => x.length },

  { id: 'border', group: 'Reisen', name: 'Grenzgänger', condition: '3 Länder', goal: 3, progress: (x) => distinct(live(x), (s) => s.place.countryCode) },
  { id: 'city-tour', group: 'Reisen', name: 'Städtetour', condition: '5 Städte', goal: 5, progress: (x) => distinct(x, cityKey) },
  { id: 'on-the-road', group: 'Reisen', name: 'Auf Achse', condition: 'Ort-Art „Unterwegs“ 5-mal', goal: 5, progress: (x) => count(x, (s) => s.details.placeType === 'Unterwegs') },
  { id: 'continental', group: 'Reisen', name: 'Kontinentalkorn', condition: '3 Kontinente', goal: 3, progress: (x) => distinct(live(x), (s) => continentOf(s.place.countryCode)) },
  { id: 'globetrotter', group: 'Reisen', name: 'Weltenbummler', condition: '10 Länder', goal: 10, progress: (x) => distinct(live(x), (s) => s.place.countryCode) },
  { id: 'metropolis', group: 'Reisen', name: 'Metropolen-Mampfer', condition: '25 Städte', goal: 25, progress: (x) => distinct(x, cityKey) },
  { id: 'nomad', group: 'Reisen', name: 'Dauerreisender', condition: 'Ort-Art „Unterwegs“ 25-mal', goal: 25, progress: (x) => count(x, (s) => s.details.placeType === 'Unterwegs') },
  { id: 'globe', group: 'Reisen', name: 'Globetrotter', condition: '30 Länder', goal: 30, progress: (x) => distinct(live(x), (s) => s.place.countryCode) },
  { id: 'around-world', group: 'Reisen', name: 'Rund um die Welt', condition: '6 Kontinente', goal: 6, progress: (x) => distinct(live(x), (s) => continentOf(s.place.countryCode)) },
  { id: 'world-city', group: 'Reisen', name: 'Weltstadt-Kenner', condition: '100 Städte', goal: 100, progress: (x) => distinct(x, cityKey) },

  { id: 'stadium', group: 'Orte', name: 'Stadionsnack', condition: '3 Plopp-Momente im Stadion', goal: 3, progress: (x) => count(x, (s) => s.details.placeType === 'Stadion/Arena') },
  { id: 'fair', group: 'Orte', name: 'Rummelkind', condition: '3 Plopp-Momente auf Kirmes oder im Freizeitpark', goal: 3, progress: (x) => count(x, (s) => s.details.placeType === 'Kirmes/Jahrmarkt' || s.details.placeType === 'Freizeitpark') },
  { id: 'home-town', group: 'Orte', name: 'Stammstadt', condition: '10 Plopp-Momente in derselben Stadt', goal: 10, progress: maxPerCity },
  { id: 'cinema', group: 'Orte', name: 'Kinofan', condition: '10 Plopp-Momente mit Ort-Art Kino', goal: 10, progress: (x) => count(x, (s) => s.details.placeType === 'Kino') },
  { id: 'sofa', group: 'Orte', name: 'Sofakino', condition: '10 Plopp-Momente zuhause', goal: 10, progress: (x) => count(x, (s) => s.details.placeType === 'Zuhause') },
  { id: 'cinema-pro', group: 'Orte', name: 'Kinoprofi', condition: '50 Plopp-Momente mit Ort-Art Kino', goal: 50, progress: (x) => count(x, (s) => s.details.placeType === 'Kino') },
  { id: 'allrounder', group: 'Orte', name: 'Allrounder', condition: `alle ${PLACE_TYPES.length} Ort-Arten`, goal: PLACE_TYPES.length, progress: (x) => distinct(x, (s) => s.details.placeType) },

  { id: 'sweet-salty', group: 'Geschmack', name: 'Süß oder salzig?', condition: 'beides probiert', goal: 2, progress: (x) => distinct(x, (s) => (s.details.flavor === 'Süß' || s.details.flavor === 'Salzig' ? s.details.flavor : undefined)) },
  { id: 'taster', group: 'Geschmack', name: 'Geschmackstester', condition: '6 verschiedene Sorten', goal: 6, progress: (x) => distinct(x, (s) => s.details.flavor) },
  { id: 'homemade', group: 'Geschmack', name: 'Selbermacher', condition: '10 selbst gemachte Plopp-Momente', goal: 10, progress: (x) => count(x, (s) => s.details.origin === 'selbst gemacht') },
  { id: 'flavor-expert', group: 'Geschmack', name: 'Sorten-Experte', condition: `alle ${FLAVORS.length} Sorten`, goal: FLAVORS.length, progress: (x) => distinct(x, (s) => s.details.flavor) },
  { id: 'critic', group: 'Geschmack', name: 'Kritiker', condition: '50 Plopp-Momente mit allen Detailbewertungen', goal: 50, progress: (x) => count(x, hasAllRatings) },

  { id: 'midnight', group: 'Momente', name: 'Mitternachtssnack', condition: 'Plopp zwischen 0 und 4 Uhr', goal: 1, progress: (x) => count(x, (s) => new Date(s.at).getHours() < 4) },
  { id: 'party', group: 'Momente', name: 'Popcorn-Party', condition: 'Plopp-Moment mit 3 markierten Freunden', goal: 1, progress: (x) => count(x, (s) => s.details.friends.length >= 3) },
  { id: 'streak', group: 'Momente', name: 'Dranbleiber', condition: '4 Wochen in Folge mindestens 1 Plopp-Moment', goal: 4, progress: longestWeekStreak },
  { id: 'photographer', group: 'Momente', name: 'Fotograf', condition: '10 Plopp-Momente mit Foto', goal: 10, progress: (x) => count(x, (s) => s.details.photos.length > 0) },
  { id: 'streak-long', group: 'Momente', name: 'Dauerläufer', condition: '12 Wochen in Folge mindestens 1 Plopp-Moment', goal: 12, progress: longestWeekStreak },
  { id: 'photo-album', group: 'Momente', name: 'Fotoalbum', condition: '50 Plopp-Momente mit Foto', goal: 50, progress: (x) => count(x, (s) => s.details.photos.length > 0) },
];

export type BadgeStatus = BadgeDef & { value: number; earned: boolean };

export function badgeStatus(sessions: Session[]): BadgeStatus[] {
  return BADGES.map((b) => {
    const value = Math.min(b.goal, b.progress(sessions));
    return { ...b, value, earned: value >= b.goal };
  });
}

/** Badges, die durch die neue Session (gegenüber vorher) erreicht wurden. */
export function newlyEarned(before: Session[], after: Session[]): BadgeDef[] {
  const had = new Set(badgeStatus(before).filter((b) => b.earned).map((b) => b.id));
  return badgeStatus(after).filter((b) => b.earned && !had.has(b.id));
}
