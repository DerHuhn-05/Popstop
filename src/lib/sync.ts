// Datenabgleich mit Supabase (nur bei echten Konten, state.cloud). Die App schreibt zuerst lokal (damit nichts wartet),
// schickt dieselbe Änderung der Reihe nach zum Server und lädt danach Feed und Freunde neu. Fehler kommen als Meldung.
//   Abgeglichen:  Plopp-Momente (anlegen, Nachtrag, Details, löschen, zurücknehmen), „Nein“-Pause, Freunde, Anfragen, Sperren.
//                 Likes, Kommentare und Fotos (Dateien im Bucket popstop-photos, als JPEG höchstens 1600 px).
import type { Profile, Session, SessionDetails } from '../domain/types';
import { emptyDetails } from '../domain/types';
import { continentOf } from '../domain/geo';
import { applyRemote, addPeople, getState, setPhotoPaths, setPhotoSpace, type Comment } from '../data/store';
import { makeThumb } from './image';
import { getClient, type PopstopClient } from './supabase';

type FeedRow = {
  id: string; user_id: string; at: string; created_at: string; late: boolean; country_code: string; country: string;
  region: string; city: string; accuracy_m: number | null; details: Partial<SessionDetails> | null; lat: number | null; lon: number | null;
};
type CommentRow = { id: string; session_id: string; user_id: string; username: string; body: string; created_at: string };
type Person = { id: string; username: string; first_name?: string; last_name?: string; city?: string; avatar_path?: string | null };
type Overview = { friends: Person[]; incoming: Person[]; outgoing: Person[]; blocked: Person[] };

export const toProfile = (p: Person): Profile => ({
  id: p.id,
  username: p.username,
  firstName: p.first_name || p.username,
  lastName: p.last_name ?? '',
  city: p.city ?? '',
});

export const toSession = (r: FeedRow): Session => ({
  id: r.id,
  userId: r.user_id,
  at: Date.parse(r.at),
  createdAt: Date.parse(r.created_at),
  late: r.late,
  place: { countryCode: r.country_code, country: r.country, region: r.region, city: r.city, lat: r.lat ?? undefined, lon: r.lon ?? undefined },
  accuracy: r.accuracy_m ?? undefined,
  details: { ...emptyDetails(), ...(r.details ?? {}) }, // photos: [{ id, path, alt }] vom Server
});

const MESSAGES: Record<string, string> = {
  cooldown: 'Du hast gerade erst geploppt. Der nächste Plopp geht in 20 Minuten.',
  inaccurate: 'Der Standort ist zu ungenau.',
  late_window: 'Ein Nachtrag geht nur bis 24 Stunden danach.',
  late_too_close: 'Um diese Zeit hast du schon geploppt. Ein Nachtrag braucht 20 Minuten Abstand.',
  rate_limit: 'Langsam! Warte kurz, bevor du weiter kommentierst oder likest.',
  place_not_in_collection: 'Dieser Ort ist nicht in deiner Sammlung.',
  undo_window: 'Zurücknehmen geht nur in den ersten 10 Minuten.',
  user_not_found: 'Diesen Benutzernamen gibt es nicht.',
  too_many_requests: 'Du hast schon zu viele offene Anfragen.',
  no_profile: 'Dein Profil ist noch nicht angelegt.',
};

function report(e: unknown) {
  const err = e as { message?: string; code?: string; details?: string } | null;
  const key = String(err?.message ?? '');
  const detail = [err?.code, key].filter(Boolean).join(': ').slice(0, 140);
  const text =
    MESSAGES[key] ??
    (/failed to fetch|load failed|network/i.test(key)
      ? 'Keine Verbindung zum Server.'
      : `Das Speichern auf dem Server hat nicht geklappt${detail ? ` (${detail})` : ''}.`);
  console.error('[popstop sync]', e);
  window.dispatchEvent(new CustomEvent('popstop:sync-error', { detail: text }));
}

// ---------- Warteschlange: Änderungen gehen der Reihe nach raus, danach wird neu geladen ----------

let chain: Promise<void> = Promise.resolve();
let pending = 0;

function enqueue(job: (c: PopstopClient) => PromiseLike<unknown>) {
  pending++;
  chain = chain.then(async () => {
    try {
      const c = await getClient();
      const r = (await job(c)) as { error?: unknown } | undefined;
      if (r?.error) throw r.error;
    } catch (e) {
      report(e);
    } finally {
      pending--;
      if (pending === 0) refresh(true);
    }
  });
}

/** Feed und Freunde vom Server holen und den lokalen Stand angleichen. Wartet, solange noch Änderungen unterwegs sind. */
let lastRefresh = 0;
let bundled = true; // sync_all (Migration 0014) vorhanden? Sonst vier einzelne Aufrufe.
type Res = { data: unknown; error: { message?: string; code?: string } | null };

/** Stand vom Server holen. `force`: auch wenn gerade erst geladen wurde (sonst höchstens alle 20 s). */
export async function refresh(force = false): Promise<void> {
  const st = getState();
  if (!st.cloud || !st.account || pending > 0) return;
  if (!force && Date.now() - lastRefresh < 20_000) return;
  lastRefresh = Date.now();
  try {
    const c = await getClient();
    let feed: Res, ov: Res, soc: Res, cap: Res;
    const all = bundled ? await c.rpc('sync_all') : null;
    if (all && !all.error) {
      const d = all.data as { feed: unknown; overview: unknown; social: unknown; capacity: unknown };
      [feed, ov, soc, cap] = [{ data: d.feed, error: null }, { data: d.overview, error: null }, { data: d.social, error: null }, { data: d.capacity, error: null }];
    } else {
      if (all?.error) bundled = false; // Funktion fehlt noch: ab jetzt einzeln
      [feed, ov, soc, cap] = await Promise.all([c.rpc('feed'), c.rpc('friend_overview'), c.rpc('social'), c.rpc('photo_capacity')]);
    }
    const space = (cap.data as { remaining_photos?: number } | null)?.remaining_photos;
    if (typeof space === 'number') setPhotoSpace(space); // fehlt die Funktion (Migration 0010), bleibt es ohne Warnung
    if (feed.error) throw feed.error;
    if (ov.error) throw ov.error;
    if (soc.error) throw soc.error;
    const o = ov.data as Overview | null;
    if (!o || pending > 0) return;
    const me = st.account.id;
    const rows = (feed.data ?? []) as FeedRow[];
    const sc = (soc.data ?? { likes: [], comments: [] }) as { likes: { session_id: string; user_id: string }[]; comments: CommentRow[] };
    const likes: Record<string, string[]> = {};
    for (const l of sc.likes) (likes[l.session_id] ??= []).push(l.user_id);
    const comments: Record<string, Comment[]> = {};
    for (const x of sc.comments) (comments[x.session_id] ??= []).push({ id: x.id, userId: x.user_id, text: x.body, at: Date.parse(x.created_at) });
    applyRemote({
      likes,
      comments,
      commenters: sc.comments.map((x) => toProfile({ id: x.user_id, username: x.username })),
      sessions: rows.filter((r) => r.user_id === me).map(toSession),
      friendSessions: rows.filter((r) => r.user_id !== me).map(toSession),
      friends: o.friends.map(toProfile),
      incoming: o.incoming.map(toProfile),
      outgoing: o.outgoing.map(toProfile),
      blocked: o.blocked.map(toProfile),
    });
  } catch (e) {
    report(e);
  }
}

// ---------- Plopp-Momente ----------

export function pushCheckIn(s: Session) {
  enqueue(async (c) => {
    if (s.late) {
      return c.rpc('check_in_late_id', { p_id: s.id, at_time: new Date(s.at).toISOString(), country: s.place.countryCode, region_name: s.place.region, city_name: s.place.city });
    }
    const { place } = s;
    if (place.lat === undefined || place.lon === undefined) throw new Error('bad_position');
    return c.rpc('check_in_resolved', {
      p_id: s.id, p_country: place.countryCode, p_country_name: place.country, p_continent: continentOf(place.countryCode) ?? 'EU',
      p_region: place.region, p_city: place.city, p_lat: place.lat, p_lon: place.lon, p_accuracy: Math.round(s.accuracy ?? 50),
    });
  });
}

const BUCKET = 'popstop-photos';

/**
 * Details speichern. Neue Fotos gehen zuerst in den Bucket (Ordner = eigene ID, dann Session, dann Foto),
 * in der Datenbank steht nur der Pfad. Entfernte Fotos werden auch als Datei gelöscht.
 */
export function pushDetails(id: string, details: SessionDetails, removedPaths: string[] = []) {
  enqueue(async (c) => {
    const me = getState().account?.id;
    if (!me) return;
    const photos: { id: string; path: string }[] = [];
    const uploaded: Record<string, string> = {};
    for (const p of details.photos) {
      if (p.path) {
        photos.push({ id: p.id, path: p.path });
        continue;
      }
      if (!p.dataUrl) continue;
      const blob = await (await fetch(p.dataUrl)).blob();
      const path = `${me}/${id}/${p.id}.jpg`;
      // Das große Foto und daneben ein kleines Vorschaubild (…_s.jpg). Die Dateien ändern sich nie, der Browser darf sie ein Jahr behalten.
      const up = await c.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' });
      if (up.error) throw up.error;
      try {
        await c.storage.from(BUCKET).upload(thumbPath(path), await makeThumb(p.dataUrl), { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' });
      } catch (e) {
        console.error('[popstop sync] Vorschaubild', e); // ohne Vorschaubild zeigt die App das große Foto
      }
      photos.push({ id: p.id, path });
      uploaded[p.id] = path;
    }
    const { photos: _local, ...rest } = details;
    void _local;
    const res = await c.from('sessions').update({ details: { ...rest, photos } }).eq('id', id);
    if (res.error) throw res.error;
    if (Object.keys(uploaded).length) setPhotoPaths(id, uploaded);
    if (removedPaths.length) await c.storage.from(BUCKET).remove(withThumbs(removedPaths));
    return res;
  });
}

/** Pfad des Vorschaubilds zu einem Foto. */
export const thumbPath = (path: string) => path.replace(/\.jpg$/, '_s.jpg');
const withThumbs = (paths: string[]) => paths.flatMap((p) => [p, thumbPath(p)]);

const urls = new Map<string, { url: string; until: number }>();
const URL_KEY = 'popstop:photo-urls';
const URL_TTL = 2 * 86_400; // Sekunden: Adressen bleiben 2 Tage gleich, damit der Browser die Bilder aus dem Cache nimmt
const URL_RENEW = 12 * 3_600_000; // erneuern, wenn weniger als 12 Std. übrig sind
try {
  sessionStorage.removeItem(URL_KEY); // älterer Speicherort
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(URL_KEY) ?? '{}') as Record<string, { url: string; until: number }>)) if (v.until - URL_RENEW > Date.now()) urls.set(k, v);
} catch {
  /* ohne Zwischenspeicher weiter */
}
let saveTimer = 0;
function saveUrls() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      const entries = [...urls].filter(([, v]) => v.until - URL_RENEW > Date.now()).slice(-1500);
      localStorage.setItem(URL_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      /* voll: egal */
    }
  }, 300);
}

// Alle Anfragen eines Moments in einem Aufruf bündeln (ein Feed mit 20 Fotos = 1 Anfrage statt 20).
let queue: { path: string; done: (u: string | undefined) => void }[] = [];
let flushTimer = 0;
async function flush() {
  const batch = queue;
  queue = [];
  const paths = [...new Set(batch.map((q) => q.path))];
  const got = new Map<string, string>();
  try {
    const c = await getClient();
    const { data } = await c.storage.from(BUCKET).createSignedUrls(paths, URL_TTL);
    for (const d of data ?? []) {
      if (d.signedUrl && d.path && !d.error) {
        got.set(d.path, d.signedUrl);
        urls.set(d.path, { url: d.signedUrl, until: Date.now() + URL_TTL * 1000 });
      }
    }
    saveUrls();
  } catch {
    /* unten: undefined */
  }
  for (const q of batch) q.done(got.get(q.path));
}

/** Zeitlich begrenzte Adresse für ein gespeichertes Foto (eigene und die von Freunden). */
export function photoUrl(path: string): Promise<string | undefined> {
  const hit = urls.get(path);
  if (hit && hit.until - URL_RENEW > Date.now()) return Promise.resolve(hit.url);
  return new Promise((done) => {
    queue.push({ path, done });
    clearTimeout(flushTimer);
    flushTimer = window.setTimeout(flush, 30);
  });
}

export function pushUndo(id: string, paths: string[] = []) {
  enqueue(async (c) => {
    const r = await c.rpc('undo_check_in', { session_id: id });
    if (!r.error && paths.length) await c.storage.from(BUCKET).remove(withThumbs(paths));
    return r;
  });
}

export function pushDelete(id: string, paths: string[] = []) {
  enqueue(async (c) => {
    const r = await c.from('sessions').delete().eq('id', id);
    if (!r.error && paths.length) await c.storage.from(BUCKET).remove(withThumbs(paths));
    return r;
  });
}

// ---------- Likes und Kommentare ----------

export function pushLike(sessionId: string) {
  const me = getState().account?.id;
  enqueue((c) => c.from('likes').upsert({ session_id: sessionId, user_id: me }, { onConflict: 'session_id,user_id', ignoreDuplicates: true }));
}
export function pushUnlike(sessionId: string) {
  const me = getState().account?.id;
  enqueue((c) => c.from('likes').delete().eq('session_id', sessionId).eq('user_id', me));
}
export function pushComment(sessionId: string, c: Comment) {
  enqueue((cl) => cl.from('comments').insert({ id: c.id, session_id: sessionId, user_id: c.userId, body: c.text }));
}
export function pushDeleteComment(id: string) {
  enqueue((c) => c.from('comments').delete().eq('id', id));
}

export function pushSayNo() {
  enqueue((c) => c.rpc('say_no'));
}

// ---------- Freunde ----------

export function pushRequest(username: string) {
  enqueue((c) => c.rpc('request_friend', { p_username: username }));
}
export function pushRespond(requester: string, accept: boolean) {
  enqueue((c) => c.rpc('respond_friend', { requester, accept }));
}
export function pushCancel(target: string) {
  enqueue((c) => c.rpc('cancel_request', { target }));
}
export function pushEndFriendship(other: string) {
  enqueue((c) => c.rpc('end_friendship', { other }));
}
export function pushBlock(target: string) {
  enqueue((c) => c.rpc('block_user', { target }));
}
export function pushUnblock(target: string) {
  enqueue((c) => c.rpc('unblock_user', { target }));
}

const asked = new Set<string>();
/** Suche nach dem Anfang eines Benutzernamens beim Server. Die Treffer landen im lokalen Personen-Zwischenspeicher. */
export async function searchRemote(q: string): Promise<void> {
  if (asked.has(q)) return;
  asked.add(q);
  try {
    const c = await getClient();
    const { data, error } = await c.rpc('search_users', { q });
    if (error) throw error;
    addPeople(((data ?? []) as Person[]).map(toProfile));
  } catch (e) {
    asked.delete(q);
    report(e);
  }
}
