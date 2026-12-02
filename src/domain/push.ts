// Wann Popstop eine Mitteilung schicken darf. Es gibt genau drei Anlässe:
//   friendRequest  jemand will dich als Freund hinzufügen
//   friendPopcorn  ein Freund isst gerade Popcorn
//   inactivity     du hast seit mehr als 10 Tagen nicht geploppt
// Die Erinnerung (inactivity) kommt höchstens einmal in 14 Tagen, an einem zufällig verteilten Tag,
// und nie am Tag nach einer anderen Mitteilung. Dieselbe Regel steht als SQL in Migration 0007.

export type PushKind = 'friendRequest' | 'friendPopcorn' | 'inactivity';
export type PushEntry = { kind: PushKind; at: number };

export const INACTIVE_DAYS = 10;
export const REMINDER_GAP_DAYS = 14;
/** Wahrscheinlichkeit pro berechtigtem Tag, damit die Erinnerung im Mittel nach etwa 4 Tagen kommt. */
export const REMINDER_ONE_IN = 4;
const DAY = 86_400_000;

/** Kalendertag als fortlaufende Zahl (Zeitzone über Minuten-Versatz). */
export function dayNumber(ms: number, tzOffsetMin = 0): number {
  return Math.floor((ms + tzOffsetMin * 60_000) / DAY);
}

/** Fester Zufall je Nutzer und Tag: dieselbe Antwort bei jedem Lauf, gleichmäßig verteilt. */
export function dayRoll(userKey: string, day: number): number {
  let h = 2166136261;
  for (const c of `${userKey}|${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h % REMINDER_ONE_IN;
}

export type ReminderInput = {
  userKey: string;
  now: number;
  lastPloppAt?: number; // wann zuletzt geploppt wurde; ohne Wert: Konto-Erstellung
  accountCreatedAt: number;
  pushes: PushEntry[]; // bisher gesendete Mitteilungen
  tzOffsetMin?: number;
};

/** Darf heute eine Erinnerung gehen? */
export function reminderDue(i: ReminderInput): boolean {
  const tz = i.tzOffsetMin ?? 0;
  const since = i.lastPloppAt ?? i.accountCreatedAt;
  if (i.now - since <= INACTIVE_DAYS * DAY) return false;
  const lastReminder = Math.max(0, ...i.pushes.filter((p) => p.kind === 'inactivity').map((p) => p.at));
  if (lastReminder && i.now - lastReminder < REMINDER_GAP_DAYS * DAY) return false;
  const today = dayNumber(i.now, tz);
  if (i.pushes.some((p) => dayNumber(p.at, tz) === today - 1)) return false; // nie am Tag nach einer Mitteilung
  if (i.pushes.some((p) => dayNumber(p.at, tz) === today)) return false; // höchstens eine Erinnerung pro Tag
  return dayRoll(i.userKey, today) === 0;
}
