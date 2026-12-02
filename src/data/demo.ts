// Demo-Freunde und ihre Sessions für den Demo-Modus ohne Backend.
import type { Profile, Session } from '../domain/types';
import { emptyDetails } from '../domain/types';

export const DEMO_FRIENDS: Profile[] = [
  { id: 'f-lea', username: 'lea', firstName: 'Lea', lastName: 'Brandt', city: 'Hamburg' },
  { id: 'f-tim', username: 'tim.k', firstName: 'Tim', lastName: 'Kaya', city: 'Köln' },
  { id: 'f-ana', username: 'ana', firstName: 'Ana', lastName: 'Sousa', city: 'Lissabon' },
];

/** Beispielnutzer, die man in der Vorschau finden und anfragen kann (Mia hat dir schon eine Anfrage geschickt). */
export const DEMO_USERS: Profile[] = [
  { id: 'u-mia', username: 'mia', firstName: 'Mia', lastName: 'Okafor', city: 'Wien' },
  { id: 'u-jonas', username: 'jonas.m', firstName: 'Jonas', lastName: 'Meier', city: 'Zürich' },
  { id: 'u-ayse', username: 'ayse', firstName: 'Ayşe', lastName: 'Demir', city: 'Istanbul' },
  { id: 'u-noah', username: 'noah_b', firstName: 'Noah', lastName: 'Bakker', city: 'Amsterdam' },
];
export const ALL_DEMO_USERS: Profile[] = [...DEMO_FRIENDS, ...DEMO_USERS];

const H = 3_600_000;

/** Sessions aller Beispielnutzer. Wer Freund wird, bringt seine Sessions mit. */
export function allDemoSessions(now: number): Session[] {
  const mk = (id: string, userId: string, hoursAgo: number, place: Session['place'], d: Partial<Session['details']>): Session => ({
    id, userId, at: now - hoursAgo * H, createdAt: now - hoursAgo * H, late: false, place,
    details: { ...emptyDetails(), ...d },
  });
  const hh = { countryCode: 'DE', country: 'Deutschland', region: 'Hamburg', city: 'Hamburg', lat: 53.551, lon: 9.993 };
  const k = { countryCode: 'DE', country: 'Deutschland', region: 'Nordrhein-Westfalen', city: 'Köln', lat: 50.933, lon: 6.95 };
  const l = { countryCode: 'PT', country: 'Portugal', region: 'Lissabon', city: 'Lissabon', lat: 38.717, lon: -9.133 };
  const p = { countryCode: 'FR', country: 'Frankreich', region: 'Île-de-France', city: 'Paris', lat: 48.853, lon: 2.349 };
  const wien = { countryCode: 'AT', country: 'Österreich', region: 'Wien', city: 'Wien', lat: 48.208, lon: 16.373 };
  const zh = { countryCode: 'CH', country: 'Schweiz', region: 'Kanton Zürich', city: 'Zürich', lat: 47.377, lon: 8.54 };
  const ist = { countryCode: 'TR', country: 'Türkei', region: 'Istanbul', city: 'Istanbul', lat: 41.01, lon: 28.96 };
  const ams = { countryCode: 'NL', country: 'Niederlande', region: 'Nordholland', city: 'Amsterdam', lat: 52.374, lon: 4.89 };
  return [
    mk('d1', 'f-ana', 1.5, l, { vibes: ['Filmabend', 'Gemütlich'], placeType: 'Kino', flavor: 'Süß', rating: 4, occasion: 'Dune: Teil drei' }),
    mk('d2', 'f-tim', 5, k, { vibes: ['Sportfieber'], placeType: 'Stadion/Arena', flavor: 'Salzig', rating: 3, size: 'Groß', price: { amount: 6.5, currency: 'EUR' } }),
    mk('d3', 'f-lea', 26, hh, { vibes: ['Chillig'], placeType: 'Zuhause', flavor: 'Karamell', rating: 5, origin: 'selbst gemacht', note: 'Zum ersten Mal ohne Anbrennen.' }),
    mk('d4', 'f-ana', 52, p, { vibes: ['Romantisch'], placeType: 'Draußen', flavor: 'Gemischt', rating: 4 }),
    mk('d5', 'f-tim', 80, hh, { vibes: ['Party'], placeType: 'Konzert/Festival', flavor: 'Butter', rating: 2, duds: 'Viele' }),
    mk('d6', 'u-mia', 4, wien, { vibes: ['Gemütlich'], placeType: 'Zuhause', flavor: 'Karamell', rating: 5, note: 'Neues Rezept, null Blindgänger.' }),
    mk('d7', 'u-mia', 70, wien, { vibes: ['Filmabend'], placeType: 'Kino', flavor: 'Salzig', rating: 3 }),
    mk('d8', 'u-jonas', 9, zh, { vibes: ['Sportfieber'], placeType: 'Stadion/Arena', flavor: 'Salzig', rating: 4 }),
    mk('d9', 'u-ayse', 20, ist, { vibes: ['Familienzeit'], placeType: 'Bei Freunden', flavor: 'Süß', rating: 4 }),
    mk('d10', 'u-noah', 33, ams, { vibes: ['Chillig'], placeType: 'Unterwegs', flavor: 'Käse', rating: 3 }),
  ];
}

const FRIEND_IDS = new Set(DEMO_FRIENDS.map((f) => f.id));
export function demoFriendSessions(now: number): Session[] {
  return allDemoSessions(now).filter((s) => FRIEND_IDS.has(s.userId));
}
