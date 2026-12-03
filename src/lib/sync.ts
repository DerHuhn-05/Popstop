// Datenabgleich mit Supabase (nur bei echten Konten, state.cloud). Die App schreibt zuerst lokal (damit nichts wartet),
// schickt dieselbe Änderung der Reihe nach zum Server und lädt danach Feed und Freunde neu. Fehler kommen als Meldung.
//   Abgeglichen:  Plopp-Momente (anlegen, Nachtrag, Details, löschen, zurücknehmen), „Nein“-Pause, Freunde, Anfragen, Sperren.
//   Noch lokal:   Likes, Reaktionen, Kommentare, Markierungen, Wunschliste, Fotos (die Foto-Dateien bleiben auf dem Gerät).
import type { Profile, Session, SessionDetails } from '../domain/types';
import { emptyDetails } from '../domain/types';
import { continentOf } from '../domain/geo';
import { applyRemote, addPeople, getState } from '../data/store';
import { getClient, type PopstopClient } from './supabase';

type FeedRow = {
  id: string; user_id: string; at: string; created_at: string; late: boolean; country_code: string; country: string;
  region: string; city: string; accuracy_m: number | null; details: Partial<SessionDetails> | null; lat: number | null; lon: number | null;
};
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
  details: { ...emptyDetails(), ...(r.details ?? {}), photos: [] }, // Fotos bleiben vorerst auf dem Gerät
});

const MESSAGES: Record<string, string> = {
  cooldown: 'Du hast gerade erst geploppt. Der nächste Plopp geht in 20 Minuten.',
  inaccurate: 'Der Standort ist zu ungenau.',
  late_window: 'Ein Nachtrag geht nur bis 24 Stunden danach.',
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
      if (pending === 0) refresh();
    }
  });
}

/** Feed und Freunde vom Server holen und den lokalen Stand angleichen. Wartet, solange noch Änderungen unterwegs sind. */
export async function refresh(): Promise<void> {
  const st = getState();
  if (!st.cloud || !st.account || pending > 0) return;
  try {
    const c = await getClient();
    const [feed, ov] = await Promise.all([c.rpc('feed'), c.rpc('friend_overview')]);
    if (feed.error) throw feed.error;
    if (ov.error) throw ov.error;
    const o = ov.data as Overview | null;
    if (!o || pending > 0) return;
    const me = st.account.id;
    const rows = (feed.data ?? []) as FeedRow[];
    applyRemote({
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

/** Details ohne Foto-Dateien (die liegen noch auf dem Gerät). */
export function pushDetails(id: string, details: SessionDetails) {
  const { photos: _photos, ...rest } = details;
  void _photos;
  enqueue((c) => c.from('sessions').update({ details: rest }).eq('id', id));
}

export function pushUndo(id: string) {
  enqueue((c) => c.rpc('undo_check_in', { session_id: id }));
}

export function pushDelete(id: string) {
  enqueue((c) => c.from('sessions').delete().eq('id', id));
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
