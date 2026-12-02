import { describe, expect, it } from 'vitest';
import { canUndo, cooldownLeft, lateAllowed, RULES, shouldAsk } from '../rules';
import { badgeStatus, longestWeekStreak, newlyEarned } from '../badges';
import { noveltyOf, statsOf } from '../stats';
import { continentOf, currencyOf } from '../geo';
import { emptyDetails, type Session } from '../types';

const MIN = 60_000;
const NOW = new Date('2026-12-01T18:00:00').getTime();
let n = 0;
function s(p: Partial<Session> & { city?: string; cc?: string }): Session {
  const cc = p.cc ?? 'DE';
  const city = p.city ?? 'Berlin';
  return {
    id: String(n++), userId: 'me', at: p.at ?? NOW, createdAt: p.createdAt ?? p.at ?? NOW, late: p.late ?? false,
    place: p.place ?? { countryCode: cc, country: cc, region: city, city },
    details: { ...emptyDetails(), ...p.details },
  };
}

describe('Check-in-Regeln', () => {
  it('sperrt 20 Minuten nach einem Live-Check-in', () => {
    const x = [s({ createdAt: NOW - 5 * MIN })];
    expect(cooldownLeft(x, NOW)).toBe(15 * MIN);
    expect(shouldAsk({ sessions: x, prompt: {}, now: NOW, editing: false })).toBe(false);
    expect(shouldAsk({ sessions: x, prompt: {}, now: NOW + 15 * MIN, editing: false })).toBe(true);
  });
  it('Nachträge lösen keine Sperre aus', () => {
    expect(cooldownLeft([s({ late: true, createdAt: NOW - MIN })], NOW)).toBe(0);
  });
  it('fragt nach „Nein“ 2 Stunden nicht und nicht während der Bewertung', () => {
    expect(shouldAsk({ sessions: [], prompt: { noUntil: NOW + MIN }, now: NOW, editing: false })).toBe(false);
    expect(shouldAsk({ sessions: [], prompt: {}, now: NOW, editing: true })).toBe(false);
    expect(RULES.noPauseMin).toBe(120);
  });
  it('erlaubt Zurücknehmen 10 Minuten lang', () => {
    expect(canUndo(s({ createdAt: NOW - 9 * MIN }), NOW)).toBe(true);
    expect(canUndo(s({ createdAt: NOW - 11 * MIN }), NOW)).toBe(false);
  });
  it('erlaubt Nachtrag bis 24 Stunden', () => {
    expect(lateAllowed(NOW - 23 * 60 * MIN, NOW)).toBe(true);
    expect(lateAllowed(NOW - 25 * 60 * MIN, NOW)).toBe(false);
    expect(lateAllowed(NOW + MIN, NOW)).toBe(false);
  });
});

describe('Badges', () => {
  it('gibt es 33', () => expect(badgeStatus([])).toHaveLength(33));
  it('Erster Bissen nach dem 1. Plopp-Moment', () => {
    expect(newlyEarned([], [s({})]).map((b) => b.name)).toContain('Erster Bissen');
  });
  it('Nachträge zählen nicht für neue Länder', () => {
    const x = [s({ cc: 'DE' }), s({ cc: 'FR', late: true }), s({ cc: 'IT', late: true })];
    expect(badgeStatus(x).find((b) => b.id === 'border')!.value).toBe(1);
    const y = [s({ cc: 'DE' }), s({ cc: 'FR' }), s({ cc: 'IT' })];
    expect(badgeStatus(y).find((b) => b.id === 'border')!.earned).toBe(true);
  });
  it('Süß oder salzig braucht beides', () => {
    const x = [s({ details: { ...emptyDetails(), flavor: 'Süß' } })];
    expect(badgeStatus(x).find((b) => b.id === 'sweet-salty')!.earned).toBe(false);
    x.push(s({ details: { ...emptyDetails(), flavor: 'Salzig' } }));
    expect(badgeStatus(x).find((b) => b.id === 'sweet-salty')!.earned).toBe(true);
  });
  it('zählt die längste Wochenserie', () => {
    const W = 7 * 24 * 60 * MIN;
    expect(longestWeekStreak([s({ at: NOW }), s({ at: NOW - W }), s({ at: NOW - 2 * W }), s({ at: NOW - 4 * W })])).toBe(3);
  });
});

describe('Sammlung', () => {
  it('erkennt neue Städte und das n-te Popcorn hier', () => {
    const before = [s({ city: 'Berlin' }), s({ city: 'Berlin' })];
    expect(noveltyOf(before, s({ city: 'Berlin' }))).toMatchObject({ newCity: false, nthHere: 3 });
    expect(noveltyOf(before, s({ city: 'Lissabon', cc: 'PT' }))).toMatchObject({ newCity: true, newCountry: true });
  });
  it('rechnet Statistik', () => {
    const st = statsOf([
      s({ cc: 'DE', city: 'Berlin', details: { ...emptyDetails(), rating: 4, price: { amount: 5, currency: 'EUR' } } }),
      s({ cc: 'JP', city: 'Tokio', details: { ...emptyDetails(), rating: 2, price: { amount: 3, currency: 'EUR' } } }),
    ]);
    expect(st).toMatchObject({ sessions: 2, countries: 2, cities: 2, continents: 2, avgRating: 3 });
    expect(st.spent).toEqual([{ currency: 'EUR', amount: 8 }]);
  });
  it('kennt Kontinente und Währungen', () => {
    expect(continentOf('pt')).toBe('EU');
    expect(continentOf('BR')).toBe('SA');
    expect(currencyOf('PT')).toBe('EUR');
    expect(currencyOf('JP')).toBe('JPY');
  });
});
