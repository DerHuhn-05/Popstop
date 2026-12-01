// Check-in-Regeln (aus Tresenschicht rules.ts übernommen und für Popstop angepasst).
// Dieselben Werte erzwingt der Server in supabase/migrations/0001_init.sql (check_in()).
import type { Session } from './types';

export const RULES = {
  /** Nach einem Check-in so lange keine neue Abfrage. */
  cooldownMin: 20,
  /** „Nein“ getippt: so lange nicht erneut fragen (außer man tippt selbst auf den Button). */
  noPauseMin: 120,
  /** Fehlklick: so lange lässt sich ein Check-in zurücknehmen. */
  undoMin: 10,
  /** Höchstens so ungenau darf die Ortung sein. */
  maxAccuracyM: 100,
  /** Nachtrag („Hatte vorhin Popcorn“) bis so viele Stunden später. */
  lateMaxH: 24,
} as const;

const MIN = 60_000;

/** Letzter Live-Check-in (Nachträge lösen keine Sperre aus). */
export function lastLive(sessions: Session[]): Session | undefined {
  let last: Session | undefined;
  for (const s of sessions) if (!s.late && (!last || s.createdAt > last.createdAt)) last = s;
  return last;
}

/** Millisekunden bis zum nächsten möglichen Check-in, 0 wenn frei. */
export function cooldownLeft(sessions: Session[], now: number): number {
  const last = lastLive(sessions);
  if (!last) return 0;
  return Math.max(0, last.createdAt + RULES.cooldownMin * MIN - now);
}

export type PromptState = { noUntil?: number };

/**
 * Soll die App beim Öffnen „Isst du gerade Popcorn?“ fragen?
 * Nein, solange eine Sperre läuft, eine Nein-Pause läuft oder gerade eine Bewertung ausgefüllt wird.
 */
export function shouldAsk(opts: {
  sessions: Session[];
  prompt: PromptState;
  now: number;
  editing: boolean;
}): boolean {
  if (opts.editing) return false;
  if (cooldownLeft(opts.sessions, opts.now) > 0) return false;
  if (opts.prompt.noUntil && opts.prompt.noUntil > opts.now) return false;
  return true;
}

export function noPauseUntil(now: number): number {
  return now + RULES.noPauseMin * MIN;
}

export function canUndo(s: Session, now: number): boolean {
  return now - s.createdAt <= RULES.undoMin * MIN;
}

export function accuracyOk(accuracy: number): boolean {
  return accuracy <= RULES.maxAccuracyM;
}

export function lateAllowed(at: number, now: number): boolean {
  return at <= now && now - at <= RULES.lateMaxH * 60 * MIN;
}

export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
