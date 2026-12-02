import { describe, expect, it } from 'vitest';
import { REMINDER_ONE_IN, dayNumber, dayRoll, reminderDue } from '../push';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 12);

/** Findet einen Tag, an dem der Würfel für diesen Nutzer auf „ja“ steht. */
function yesDay(userKey: string, from: number): number {
  for (let d = dayNumber(from); ; d++) if (dayRoll(userKey, d) === 0) return d;
}
const base = { userKey: 'lea', accountCreatedAt: T0 - 100 * DAY, pushes: [] as { kind: 'inactivity' | 'friendRequest' | 'friendPopcorn'; at: number }[] };

describe('Erinnerung', () => {
  it('verteilt die Tage gleichmäßig', () => {
    const hits = Array.from({ length: 4000 }, (_, d) => dayRoll('lea', d)).filter((r) => r === 0).length;
    expect(hits).toBeGreaterThan(4000 / REMINDER_ONE_IN - 250);
    expect(hits).toBeLessThan(4000 / REMINDER_ONE_IN + 250);
  });
  it('kommt nicht, solange man höchstens 10 Tage weg ist', () => {
    const day = yesDay('lea', T0 + 30 * DAY);
    const now = day * DAY + 12 * 3_600_000;
    expect(reminderDue({ ...base, now, lastPloppAt: now - 10 * DAY })).toBe(false);
    expect(reminderDue({ ...base, now, lastPloppAt: now - 11 * DAY })).toBe(true);
  });
  it('kommt höchstens einmal in 14 Tagen', () => {
    const day = yesDay('lea', T0 + 30 * DAY);
    const now = day * DAY + 12 * 3_600_000;
    const last = now - 13 * DAY;
    expect(reminderDue({ ...base, now, lastPloppAt: now - 20 * DAY, pushes: [{ kind: 'inactivity', at: last }] })).toBe(false);
    expect(reminderDue({ ...base, now, lastPloppAt: now - 20 * DAY, pushes: [{ kind: 'inactivity', at: now - 14 * DAY }] })).toBe(true);
  });
  it('kommt nie am Tag nach einer anderen Mitteilung', () => {
    const day = yesDay('lea', T0 + 30 * DAY);
    const now = day * DAY + 12 * 3_600_000;
    for (const kind of ['friendRequest', 'friendPopcorn'] as const)
      expect(reminderDue({ ...base, now, lastPloppAt: now - 20 * DAY, pushes: [{ kind, at: now - DAY }] })).toBe(false);
    expect(reminderDue({ ...base, now, lastPloppAt: now - 20 * DAY, pushes: [{ kind: 'friendRequest', at: now - 2 * DAY }] })).toBe(true);
  });
  it('zählt ohne Plopp ab dem Anlegen des Kontos', () => {
    const day = yesDay('lea', T0 + 30 * DAY);
    const now = day * DAY + 12 * 3_600_000;
    expect(reminderDue({ ...base, now, accountCreatedAt: now - 5 * DAY })).toBe(false);
    expect(reminderDue({ ...base, now, accountCreatedAt: now - 11 * DAY })).toBe(true);
  });
  it('kommt nur an Tagen, an denen der Zufall „ja“ sagt, und holt es verlässlich nach', () => {
    const start = T0 + 30 * DAY;
    let sent = 0;
    let days = 0;
    for (let d = 0; d < 60 && !sent; d++) {
      const now = start + d * DAY;
      if (reminderDue({ ...base, now, lastPloppAt: start - 30 * DAY })) sent = d + 1;
      days++;
    }
    expect(sent).toBeGreaterThan(0);
    expect(days).toBeLessThan(60);
  });
});
