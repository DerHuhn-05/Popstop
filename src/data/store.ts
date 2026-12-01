// Lokaler Speicher für den Demo-Modus. Die Schnittstelle entspricht dem, was später Supabase liefert;
// alle Sperren gelten hier im Browser und werden mit Backend serverseitig erzwungen.
import { useSyncExternalStore } from 'react';
import type { Place, Profile, Session, SessionDetails } from '../domain/types';
import { emptyDetails } from '../domain/types';
import { cooldownLeft, noPauseUntil, canUndo, lateAllowed } from '../domain/rules';
import { newlyEarned, type BadgeDef } from '../domain/badges';
import { noveltyOf, type Novelty } from '../domain/stats';
import { uid } from '../lib/format';
import { DEMO_FRIENDS, demoFriendSessions } from './demo';

export type Theme = 'system' | 'light' | 'dark' | 'contrast';

export type NotificationPrefs = {
  friendRequest: boolean;
  requestAccepted: boolean;
  friendPopcorn: boolean;
  tagged: boolean;
  badge: boolean;
  movieNight: boolean;
  inactivity: boolean;
  social: boolean;
};

export type Comment = { id: string; userId: string; text: string; at: number };

export type State = {
  v: 1;
  account: Profile | null;
  demo: boolean;
  onboarded: boolean;
  sessions: Session[];
  prompt: { noUntil?: number };
  settings: { theme: Theme; notifications: NotificationPrefs };
  friends: Profile[];
  friendSessions: Session[];
  likes: Record<string, string[]>; // sessionId -> userIds
  reactions: Record<string, Record<string, string>>; // sessionId -> userId -> reaction
  comments: Record<string, Comment[]>;
  wishlist: { key: string; label: string }[];
  blocked: string[];
};

const KEY = 'popstop:v1';

const defaults = (): State => ({
  v: 1,
  account: null,
  demo: false,
  onboarded: false,
  sessions: [],
  prompt: {},
  settings: {
    theme: 'system',
    notifications: { friendRequest: true, requestAccepted: true, friendPopcorn: true, tagged: true, badge: true, movieNight: true, inactivity: false, social: true },
  },
  friends: [],
  friendSessions: [],
  likes: {},
  reactions: {},
  comments: {},
  wishlist: [],
  blocked: [],
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults(), ...JSON.parse(raw) };
  } catch {
    /* Speicher nicht verfügbar: mit leerem Zustand starten */
  }
  return defaults();
}

let state: State = load();
const listeners = new Set<() => void>();

export class StorageFullError extends Error {}

function set(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    listeners.forEach((l) => l());
    if ((e as DOMException)?.name === 'QuotaExceededError') throw new StorageFullError('Speicher voll');
    return;
  }
  listeners.forEach((l) => l());
}

export function getState(): State {
  return state;
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
  );
}

// ---------- Konto ----------

export function startDemo() {
  const now = Date.now();
  set({
    ...state,
    demo: true,
    account: { id: 'me', username: 'du', firstName: 'Demo', lastName: '', city: '' },
    friends: DEMO_FRIENDS,
    friendSessions: demoFriendSessions(now),
  });
}

/** Konto anlegen. Ohne Backend nur auf diesem Gerät; das Passwort wird nicht gespeichert. */
export function register(p: Omit<Profile, 'id'>, opts: { onboarded?: boolean } = {}) {
  set({
    ...state,
    demo: false,
    onboarded: opts.onboarded ?? state.onboarded,
    account: { ...p, id: 'me' },
    friends: DEMO_FRIENDS,
    friendSessions: demoFriendSessions(Date.now()),
  });
}

/** Benutzernamen, die schon vergeben sind (im Demo-Modus: die Beispiel-Freunde). */
export function takenUsernames(): string[] {
  return DEMO_FRIENDS.map((f) => f.username);
}

export function finishOnboarding() {
  set({ ...state, onboarded: true });
}

export function updateProfile(p: Partial<Profile>) {
  if (!state.account) return;
  set({ ...state, account: { ...state.account, ...p } });
}

export function logout() {
  set({ ...state, account: null });
}

/** Konto löschen: alle Daten sofort entfernen. */
export function deleteAccount() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  state = defaults();
  listeners.forEach((l) => l());
}

export function exportData(): string {
  const { account, sessions, wishlist, settings } = state;
  return JSON.stringify({ exportedAt: new Date().toISOString(), app: 'Popstop', account, sessions, wishlist, settings }, null, 2);
}

// ---------- Check-in ----------

export type CheckInResult =
  | { ok: true; session: Session; novelty: Novelty; badges: BadgeDef[] }
  | { ok: false; reason: 'cooldown' | 'late-window'; waitMs?: number };

export function checkIn(input: { place: Place; accuracy?: number; late?: boolean; at?: number }): CheckInResult {
  const now = Date.now();
  const late = !!input.late;
  const at = input.at ?? now;
  if (late) {
    if (!lateAllowed(at, now)) return { ok: false, reason: 'late-window' };
  } else {
    const wait = cooldownLeft(state.sessions, now);
    if (wait > 0) return { ok: false, reason: 'cooldown', waitMs: wait };
  }
  const session: Session = {
    id: uid(),
    userId: state.account?.id ?? 'me',
    at,
    createdAt: now,
    late,
    place: input.place,
    accuracy: late ? undefined : input.accuracy,
    details: emptyDetails(),
  };
  const before = state.sessions;
  const after = [session, ...before];
  set({ ...state, sessions: after, prompt: {} });
  return { ok: true, session, novelty: noveltyOf(before, session), badges: newlyEarned(before, after) };
}

export function updateDetails(id: string, details: SessionDetails): BadgeDef[] {
  const before = state.sessions;
  const after = before.map((s) => (s.id === id ? { ...s, details } : s));
  set({ ...state, sessions: after });
  return newlyEarned(before, after);
}

export function undoCheckIn(id: string): boolean {
  const s = state.sessions.find((x) => x.id === id);
  if (!s || !canUndo(s, Date.now())) return false;
  set({ ...state, sessions: state.sessions.filter((x) => x.id !== id) });
  return true;
}

export function deleteSession(id: string) {
  set({ ...state, sessions: state.sessions.filter((x) => x.id !== id) });
}

export function sayNo() {
  set({ ...state, prompt: { noUntil: noPauseUntil(Date.now()) } });
}

// ---------- Freunde & Feed ----------

export function toggleLike(sessionId: string) {
  const me = state.account?.id ?? 'me';
  const cur = state.likes[sessionId] ?? [];
  const next = cur.includes(me) ? cur.filter((x) => x !== me) : [...cur, me];
  set({ ...state, likes: { ...state.likes, [sessionId]: next } });
}

export function setReaction(sessionId: string, reaction: string | null) {
  const me = state.account?.id ?? 'me';
  const cur = { ...(state.reactions[sessionId] ?? {}) };
  if (reaction === null || cur[me] === reaction) delete cur[me];
  else cur[me] = reaction;
  set({ ...state, reactions: { ...state.reactions, [sessionId]: cur } });
}

export function addComment(sessionId: string, text: string) {
  const me = state.account?.id ?? 'me';
  const c: Comment = { id: uid(), userId: me, text: text.slice(0, 500), at: Date.now() };
  set({ ...state, comments: { ...state.comments, [sessionId]: [...(state.comments[sessionId] ?? []), c] } });
}

export function deleteComment(sessionId: string, commentId: string) {
  set({ ...state, comments: { ...state.comments, [sessionId]: (state.comments[sessionId] ?? []).filter((c) => c.id !== commentId) } });
}

export function removeFriend(id: string) {
  set({ ...state, friends: state.friends.filter((f) => f.id !== id), friendSessions: state.friendSessions.filter((s) => s.userId !== id) });
}

export function blockUser(id: string) {
  removeFriend(id);
  set({ ...state, blocked: [...new Set([...state.blocked, id])] });
}

export function unblockUser(id: string) {
  set({ ...state, blocked: state.blocked.filter((x) => x !== id) });
}

// ---------- Merkliste & Einstellungen ----------

export function toggleWish(key: string, label: string) {
  const has = state.wishlist.some((w) => w.key === key);
  set({ ...state, wishlist: has ? state.wishlist.filter((w) => w.key !== key) : [...state.wishlist, { key, label }] });
}

export function setTheme(theme: Theme) {
  set({ ...state, settings: { ...state.settings, theme } });
}

export function setNotification(k: keyof NotificationPrefs, v: boolean) {
  set({ ...state, settings: { ...state.settings, notifications: { ...state.settings.notifications, [k]: v } } });
}
