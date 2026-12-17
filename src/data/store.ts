// Lokaler Speicher für den Demo-Modus. Die Schnittstelle entspricht dem, was später Supabase liefert;
// alle Sperren gelten hier im Browser und werden mit Backend serverseitig erzwungen.
import { useSyncExternalStore } from 'react';
import type { Place, Profile, Session, SessionDetails } from '../domain/types';
import { emptyDetails } from '../domain/types';
import { cooldownLeft, noPauseUntil, canUndo, lateAllowed, RULES } from '../domain/rules';
import { newlyEarned, type BadgeDef } from '../domain/badges';
import { noveltyOf, type Novelty } from '../domain/stats';
import { uid } from '../lib/format';
import { ALL_DEMO_USERS, DEMO_FRIENDS, allDemoSessions, demoFriendSessions } from './demo';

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

/** „friends“, „pending_out“ (ich habe angefragt), „pending_in“ (er/sie hat mich angefragt) oder „none“. */
export type Relation = 'none' | 'pending_out' | 'pending_in' | 'friends';

/** Wird true, sobald die App an Supabase hängt. Bis dahin gibt es nur Beispielnutzer. */
export const HAS_BACKEND = false;

export type State = {
  v: 1;
  account: Profile | null;
  /** true: Das Konto liegt in der Datenbank (echte Anmeldung). Sessions, Freunde und Fotos liegen noch nur lokal. */
  cloud: boolean;
  demo: boolean;
  onboarded: boolean;
  sessions: Session[];
  prompt: { noUntil?: number };
  settings: { theme: Theme; notifications: NotificationPrefs; haptics?: boolean };
  friends: Profile[];
  friendSessions: Session[];
  likes: Record<string, string[]>; // sessionId -> userIds
  comments: Record<string, Comment[]>;
  blocked: string[];
  requestsIn: string[]; // Nutzer-IDs, die mich angefragt haben
  requestsOut: string[]; // Nutzer-IDs, die ich angefragt habe
  /** Bekannte Nutzer bei echten Konten: Freunde, Anfragende, Suchtreffer (Namen für Anzeige und Suche). */
  people: Profile[];
  /** Wie viele Fotos noch in den Speicher passen (vom Server, nur bei echten Konten). */
  photoSpace?: number;
};

const KEY = 'popstop:v1';

const defaults = (): State => ({
  v: 1,
  account: null,
  cloud: false,
  demo: false,
  onboarded: false,
  sessions: [],
  prompt: {},
  settings: {
    theme: 'system',
    notifications: { friendRequest: true, requestAccepted: true, friendPopcorn: true, tagged: true, badge: true, movieNight: true, inactivity: true, social: true },
  },
  friends: [],
  friendSessions: [],
  likes: {},
  comments: {},
  blocked: [],
  requestsIn: [],
  requestsOut: [],
  people: [],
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

/** Bei echten Konten: Änderung auch zum Server schicken (Modul wird erst bei Bedarf geladen). */
function remote(run: (m: typeof import('../lib/sync')) => void) {
  if (!state.cloud) return;
  import('../lib/sync').then(run);
}

export type RemoteData = {
  sessions: Session[]; friendSessions: Session[]; friends: Profile[]; incoming: Profile[]; outgoing: Profile[]; blocked: Profile[];
  likes: Record<string, string[]>; comments: Record<string, Comment[]>; commenters: Profile[];
};

const mergePeople = (...lists: Profile[][]): Profile[] => [...new Map(lists.flat().map((p) => [p.id, p])).values()];

/** Stand vom Server übernehmen. Foto-Dateien bleiben vom Gerät (sie liegen noch nicht auf dem Server). */
export function applyRemote(r: RemoteData) {
  if (!state.cloud) return;
  // Fotos, die auf dem Gerät noch als Datei vorliegen, bleiben so lange sichtbar (schnell, ohne neuen Abruf).
  const local = new Map(state.sessions.flatMap((s) => s.details.photos.map((p) => [p.id, p.dataUrl] as const)));
  const sessions = r.sessions.map((s) => ({ ...s, details: { ...s.details, photos: s.details.photos.map((p) => ({ ...p, dataUrl: local.get(p.id) })) } }));
  set({
    ...state,
    sessions,
    friendSessions: r.friendSessions,
    friends: r.friends,
    requestsIn: r.incoming.map((p) => p.id),
    requestsOut: r.outgoing.map((p) => p.id),
    blocked: r.blocked.map((p) => p.id),
    likes: r.likes,
    comments: r.comments,
    people: mergePeople(r.friends, r.incoming, r.outgoing, r.blocked, r.commenters, state.people),
  });
}

/** Platz für Fotos merken (vom Server). */
export function setPhotoSpace(n: number) {
  if (state.photoSpace !== n) set({ ...state, photoSpace: n });
}

/** Nach dem Hochladen: Pfad der Datei an den lokalen Fotos merken. */
export function setPhotoPaths(sessionId: string, paths: Record<string, string>) {
  set({
    ...state,
    sessions: state.sessions.map((s) =>
      s.id === sessionId ? { ...s, details: { ...s.details, photos: s.details.photos.map((p) => (paths[p.id] ? { ...p, path: paths[p.id] } : p)) } } : s,
    ),
  });
}

/** Suchtreffer und andere bekannte Nutzer merken. */
export function addPeople(list: Profile[]) {
  if (!state.cloud || !list.length) return;
  set({ ...state, people: mergePeople(list, state.people) });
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

/** Beispieldaten für die Vorschau: drei Freunde und eine offene Anfrage von Mia. */
function seedSocial(now: number): Pick<State, 'friends' | 'friendSessions' | 'requestsIn' | 'requestsOut'> {
  return {
    friends: DEMO_FRIENDS,
    friendSessions: demoFriendSessions(now),
    requestsIn: ['u-mia'],
    requestsOut: [],
  };
}

export function startDemo() {
  set({
    ...state,
    demo: true,
    account: { id: 'me', username: 'du', firstName: 'Demo', lastName: '', city: '' },
    ...seedSocial(Date.now()),
  });
}

/** Konto anlegen. Ohne Backend nur auf diesem Gerät; das Passwort wird nicht gespeichert. */
export function register(p: Omit<Profile, 'id'>, opts: { onboarded?: boolean } = {}) {
  set({
    ...state,
    demo: false,
    onboarded: opts.onboarded ?? state.onboarded,
    account: { ...p, id: 'me' },
    ...seedSocial(Date.now()),
  });
}

/** Benutzernamen, die schon vergeben sind (in der Vorschau: die Beispielnutzer). */
export function takenUsernames(): string[] {
  return ALL_DEMO_USERS.map((u) => u.username);
}

export function finishOnboarding() {
  set({ ...state, onboarded: true });
}

/** Nach dem Anlegen eines echten Kontos: Schritt 5 („Los geht's“) noch zeigen. */
export function showOnboarding() {
  set({ ...state, onboarded: false });
}

export function updateProfile(p: Partial<Profile>) {
  if (!state.account) return;
  set({ ...state, account: { ...state.account, ...p } });
}

export function logout() {
  set({ ...state, account: null });
}

/**
 * Nach einer echten Anmeldung (Supabase). Gehört der lokale Speicher einer anderen Person (oder nur der Vorschau),
 * wird er nicht übernommen: Beispieldaten und fremde Sessions haben in einem echten Konto nichts verloren.
 */
export function signInCloud(profile: Profile, email: string) {
  const same = state.cloud && state.account?.id === profile.id;
  const base: State = same ? state : { ...defaults(), settings: state.settings };
  set({ ...base, cloud: true, demo: false, onboarded: true, account: { ...profile, email } });
}

/** Abmelden bei einem echten Konto: alle persönlichen Daten vom Gerät entfernen (nur die Ansicht bleibt). */
export function signOutCloud() {
  set({ ...defaults(), settings: state.settings });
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
  const { account, sessions, settings } = state;
  return JSON.stringify({ exportedAt: new Date().toISOString(), app: 'Popstop', account, sessions, settings }, null, 2);
}

// ---------- Check-in ----------

export type CheckInResult =
  | { ok: true; session: Session; novelty: Novelty; badges: BadgeDef[] }
  | { ok: false; reason: 'cooldown' | 'late-window' | 'late-close'; waitMs?: number };

type CheckInInput = { place: Place; accuracy?: number; late?: boolean; at?: number };

function build(input: CheckInInput): { ok: true; session: Session } | { ok: false; reason: 'cooldown' | 'late-window' | 'late-close'; waitMs?: number } {
  const now = Date.now();
  const late = !!input.late;
  const at = input.at ?? now;
  if (late) {
    if (!lateAllowed(at, now)) return { ok: false, reason: 'late-window' };
    if (state.sessions.some((s) => Math.abs(s.at - at) < RULES.cooldownMin * 60_000)) return { ok: false, reason: 'late-close' };
  } else {
    const wait = cooldownLeft(state.sessions, now);
    if (wait > 0) return { ok: false, reason: 'cooldown', waitMs: wait };
  }
  return {
    ok: true,
    session: {
      id: state.cloud ? crypto.randomUUID() : uid(),
      userId: state.account?.id ?? 'me',
      at,
      createdAt: now,
      late,
      place: input.place,
      accuracy: late ? undefined : input.accuracy,
      details: emptyDetails(),
    },
  };
}

/** Nur ansehen, was ein Plopp bringen würde (neu? Badges?), ohne etwas zu speichern. Die Sperre für den nächsten Plopp startet erst mit `checkIn`. */
export function previewCheckIn(input: CheckInInput): CheckInResult {
  const b = build(input);
  if (!b.ok) return b;
  return { ok: true, session: b.session, novelty: noveltyOf(state.sessions, b.session), badges: newlyEarned(state.sessions, [b.session, ...state.sessions]) };
}

/** Probe-Plopp für die Tour: ein Beispiel-Ergebnis, das nie gespeichert wird und keine Sperre auslöst. */
export function practiceResult(): Extract<CheckInResult, { ok: true }> {
  const session: Session = {
    id: 'practice',
    userId: state.account?.id ?? 'me',
    at: Date.now(),
    createdAt: Date.now(),
    late: false,
    place: { countryCode: 'DE', country: 'Popcornland', region: 'Probe', city: 'Probestadt', lat: 0, lon: 0 },
    details: emptyDetails(),
  };
  return { ok: true, session, novelty: noveltyOf([], session), badges: [] };
}

export function checkIn(input: CheckInInput): CheckInResult {
  const b = build(input);
  if (!b.ok) return b;
  const session = b.session;
  const before = state.sessions;
  const after = [session, ...before];
  set({ ...state, sessions: after, prompt: {} });
  remote((m) => m.pushCheckIn(session));
  return { ok: true, session, novelty: noveltyOf(before, session), badges: newlyEarned(before, after) };
}

export function updateDetails(id: string, details: SessionDetails): BadgeDef[] {
  const before = state.sessions;
  const after = before.map((s) => (s.id === id ? { ...s, details } : s));
  set({ ...state, sessions: after });
  const keep = new Set(details.photos.map((p) => p.id));
  const removed = (before.find((x) => x.id === id)?.details.photos ?? []).filter((p) => p.path && !keep.has(p.id)).map((p) => p.path!);
  remote((m) => m.pushDetails(id, details, removed));
  return newlyEarned(before, after);
}

export function undoCheckIn(id: string): boolean {
  const s = state.sessions.find((x) => x.id === id);
  if (!s || !canUndo(s, Date.now())) return false;
  set({ ...state, sessions: state.sessions.filter((x) => x.id !== id) });
  remote((m) => m.pushUndo(id, s.details.photos.flatMap((p) => (p.path ? [p.path] : []))));
  return true;
}

export function deleteSession(id: string) {
  const paths = (state.sessions.find((x) => x.id === id)?.details.photos ?? []).flatMap((p) => (p.path ? [p.path] : []));
  set({ ...state, sessions: state.sessions.filter((x) => x.id !== id) });
  remote((m) => m.pushDelete(id, paths));
}

export function sayNo() {
  set({ ...state, prompt: { noUntil: noPauseUntil(Date.now()) } });
  remote((m) => m.pushSayNo());
}

// ---------- Freunde & Feed ----------

export function toggleLike(sessionId: string) {
  const me = state.account?.id ?? 'me';
  const cur = state.likes[sessionId] ?? [];
  const next = cur.includes(me) ? cur.filter((x) => x !== me) : [...cur, me];
  set({ ...state, likes: { ...state.likes, [sessionId]: next } });
  remote((m) => (cur.includes(me) ? m.pushUnlike(sessionId) : m.pushLike(sessionId)));
}

export function addComment(sessionId: string, text: string) {
  const me = state.account?.id ?? 'me';
  const c: Comment = { id: state.cloud ? crypto.randomUUID() : uid(), userId: me, text: text.slice(0, 500), at: Date.now() };
  set({ ...state, comments: { ...state.comments, [sessionId]: [...(state.comments[sessionId] ?? []), c] } });
  remote((m) => m.pushComment(sessionId, c));
}

export function deleteComment(sessionId: string, commentId: string) {
  set({ ...state, comments: { ...state.comments, [sessionId]: (state.comments[sessionId] ?? []).filter((c) => c.id !== commentId) } });
  remote((m) => m.pushDeleteComment(commentId));
}

/** Freundschaft beenden, ohne Benachrichtigung. */
export function removeFriend(id: string) {
  remote((m) => m.pushEndFriendship(id));
  set({
    ...state,
    friends: state.friends.filter((f) => f.id !== id),
    friendSessions: state.friendSessions.filter((s) => s.userId !== id),
  });
}

export function blockUser(id: string) {
  remote((m) => m.pushBlock(id));
  set({
    ...state,
    friends: state.friends.filter((f) => f.id !== id),
    friendSessions: state.friendSessions.filter((s) => s.userId !== id),
  });
  set({
    ...state,
    blocked: [...new Set([...state.blocked, id])],
    requestsIn: state.requestsIn.filter((x) => x !== id),
    requestsOut: state.requestsOut.filter((x) => x !== id),
  });
}

// ---------- Freunde finden und Anfragen ----------

const MAX_PENDING_REQUESTS = 50;
const normalizeName = (v: string) => v.trim().replace(/^@/, '').toLowerCase();

export const userById = (id: string): Profile | undefined => state.people.find((u) => u.id === id) ?? ALL_DEMO_USERS.find((u) => u.id === id);

/** Alle, die ich finden darf: nicht ich selbst, nicht gesperrt. */
function findable(): Profile[] {
  const pool = state.cloud ? state.people : ALL_DEMO_USERS; // Beispielnutzer gibt es nur in der Vorschau
  return pool.filter((u) => u.username !== state.account?.username && !state.blocked.includes(u.id));
}

export function relationOf(id: string): Relation {
  if (state.friends.some((f) => f.id === id)) return 'friends';
  if (state.requestsOut.includes(id)) return 'pending_out';
  if (state.requestsIn.includes(id)) return 'pending_in';
  return 'none';
}

/** Genau ein Benutzername, z. B. aus dem Einladungslink. */
export function findUser(name: string): Profile | undefined {
  const n = normalizeName(name);
  if (state.cloud && n.length >= 3) remote((m) => void m.searchRemote(n));
  return findable().find((u) => u.username === n);
}

/** Suche nach dem Anfang eines Benutzernamens: mindestens 3 Zeichen, höchstens 20 Treffer. */
export function searchUsers(q: string): { user: Profile; relation: Relation }[] {
  const t = normalizeName(q);
  if (t.length < 3) return [];
  if (state.cloud) remote((m) => void m.searchRemote(t)); // Treffer kommen vom Server und füllen den Zwischenspeicher
  return findable()
    .filter((u) => u.username.startsWith(t))
    .sort((a, b) => Number(b.username === t) - Number(a.username === t) || a.username.localeCompare(b.username))
    .slice(0, 20)
    .map((user) => ({ user, relation: relationOf(user.id) }));
}

function addFriend(id: string) {
  const u = userById(id);
  if (!u) return;
  const have = new Set(state.friendSessions.map((s) => s.id));
  set({
    ...state,
    friends: [...state.friends.filter((f) => f.id !== id), u],
    friendSessions: [...state.friendSessions, ...allDemoSessions(Date.now()).filter((s) => s.userId === id && !have.has(s.id))],
    requestsIn: state.requestsIn.filter((x) => x !== id),
    requestsOut: state.requestsOut.filter((x) => x !== id),
  });
}

export type RequestResult = { ok: true; relation: Relation } | { ok: false; reason: 'not_found' | 'self' | 'too_many' };

/** Anfrage per Benutzername. Hat die andere Seite schon angefragt, sind beide Freunde. */
export function requestFriend(username: string): RequestResult {
  const n = normalizeName(username);
  if (n === state.account?.username) return { ok: false, reason: 'self' };
  const u = findUser(n);
  if (!u) return { ok: false, reason: 'not_found' };
  const rel = relationOf(u.id);
  if (rel === 'friends' || rel === 'pending_out') return { ok: true, relation: rel };
  if (rel === 'pending_in') {
    addFriend(u.id);
    remote((m) => m.pushRequest(u.username));
    return { ok: true, relation: 'friends' };
  }
  if (state.requestsOut.length >= MAX_PENDING_REQUESTS) return { ok: false, reason: 'too_many' };
  set({ ...state, requestsOut: [...state.requestsOut, u.id] });
  remote((m) => m.pushRequest(u.username));
  return { ok: true, relation: 'pending_out' };
}

/** Eine Anfrage an mich annehmen oder ablehnen. */
export function respondFriend(id: string, accept: boolean) {
  if (!state.requestsIn.includes(id)) return;
  remote((m) => m.pushRespond(id, accept));
  if (accept) addFriend(id);
  else set({ ...state, requestsIn: state.requestsIn.filter((x) => x !== id) });
}

/** Eigene Anfrage zurückziehen. */
export function cancelRequest(id: string) {
  remote((m) => m.pushCancel(id));
  set({ ...state, requestsOut: state.requestsOut.filter((x) => x !== id) });
}

export function unblockUser(id: string) {
  remote((m) => m.pushUnblock(id));
  set({ ...state, blocked: state.blocked.filter((x) => x !== id) });
}

// ---------- Einstellungen ----------

export function setTheme(theme: Theme) {
  set({ ...state, settings: { ...state.settings, theme } });
}

export function setHaptics(on: boolean) {
  set({ ...state, settings: { ...state.settings, haptics: on } });
}

export function setNotification(k: keyof NotificationPrefs, v: boolean) {
  set({ ...state, settings: { ...state.settings, notifications: { ...state.settings.notifications, [k]: v } } });
}
