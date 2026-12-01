// Demo-Freunde und ihre Sessions für den Demo-Modus ohne Backend.
import type { Profile, Session } from '../domain/types';
import { emptyDetails } from '../domain/types';

export const DEMO_FRIENDS: Profile[] = [
  { id: 'f-lea', username: 'lea', firstName: 'Lea', lastName: 'Brandt', city: 'Hamburg' },
  { id: 'f-tim', username: 'tim.k', firstName: 'Tim', lastName: 'Kaya', city: 'Köln' },
  { id: 'f-ana', username: 'ana', firstName: 'Ana', lastName: 'Sousa', city: 'Lissabon' },
];

const H = 3_600_000;

export function demoFriendSessions(now: number): Session[] {
  const mk = (id: string, userId: string, hoursAgo: number, place: Session['place'], d: Partial<Session['details']>): Session => ({
    id, userId, at: now - hoursAgo * H, createdAt: now - hoursAgo * H, late: false, place,
    details: { ...emptyDetails(), ...d },
  });
  const hh = { countryCode: 'DE', country: 'Deutschland', region: 'Hamburg', city: 'Hamburg', lat: 53.551, lon: 9.993 };
  const k = { countryCode: 'DE', country: 'Deutschland', region: 'Nordrhein-Westfalen', city: 'Köln', lat: 50.933, lon: 6.95 };
  const l = { countryCode: 'PT', country: 'Portugal', region: 'Lissabon', city: 'Lissabon', lat: 38.717, lon: -9.133 };
  const p = { countryCode: 'FR', country: 'Frankreich', region: 'Île-de-France', city: 'Paris', lat: 48.853, lon: 2.349 };
  return [
    mk('d1', 'f-ana', 1.5, l, { vibes: ['Filmabend', 'Gemütlich'], placeType: 'Kino', flavor: 'Süß', rating: 4, occasion: 'Dune: Teil drei' }),
    mk('d2', 'f-tim', 5, k, { vibes: ['Sportfieber'], placeType: 'Stadion/Arena', flavor: 'Salzig', rating: 3, size: 'Groß', price: { amount: 6.5, currency: 'EUR' } }),
    mk('d3', 'f-lea', 26, hh, { vibes: ['Chillig'], placeType: 'Zuhause', flavor: 'Karamell', rating: 5, origin: 'selbst gemacht', note: 'Zum ersten Mal ohne Anbrennen.' }),
    mk('d4', 'f-ana', 52, p, { vibes: ['Romantisch'], placeType: 'Draußen', flavor: 'Gemischt', rating: 4 }),
    mk('d5', 'f-tim', 80, hh, { vibes: ['Party'], placeType: 'Konzert/Festival', flavor: 'Butter', rating: 2, duds: 'Viele' }),
  ];
}
