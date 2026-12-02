import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const H = 3_600_000;

/** Frischer Store mit leerem Speicher und Demo-Daten (Beispielnutzer, Anfrage von Mia, Markierung von Ana). */
async function fresh() {
  vi.resetModules();
  localStorage.clear();
  const store = await import('../store');
  store.startDemo();
  return store;
}

describe('Freunde finden', () => {
  it('sucht nach dem Namensanfang, ab 2 Zeichen', async () => {
    const s = await fresh();
    expect(s.searchUsers('m')).toEqual([]);
    expect(s.searchUsers('')).toEqual([]);
    expect(s.searchUsers('jo').map((r) => r.user.username)).toEqual(['jonas.m']);
    expect(s.searchUsers('@MIA').map((r) => r.user.username)).toEqual(['mia']);
    expect(s.searchUsers('ia')).toEqual([]); // nur Anfang, nicht Mitte
  });

  it('findet weder sich selbst noch Namen oder Städte', async () => {
    const s = await fresh();
    expect(s.searchUsers('du')).toEqual([]);
    expect(s.searchUsers('wien')).toEqual([]);
    expect(s.searchUsers('Mia Okafor')).toEqual([]);
  });

  it('zeigt die Beziehung zu jedem Treffer', async () => {
    const s = await fresh();
    expect(s.searchUsers('mia')[0].relation).toBe('pending_in'); // Mia hat angefragt
    expect(s.searchUsers('ana')[0].relation).toBe('friends');
    expect(s.searchUsers('jonas')[0].relation).toBe('none');
  });

  it('nennt vergebene Benutzernamen für die Registrierung', async () => {
    const s = await fresh();
    expect(s.takenUsernames()).toEqual(expect.arrayContaining(['ana', 'mia', 'jonas.m']));
  });
});

describe('Anfragen', () => {
  it('schickt eine Anfrage und merkt sie sich, auch doppelt', async () => {
    const s = await fresh();
    expect(s.requestFriend('Jonas.M')).toEqual({ ok: true, relation: 'pending_out' });
    expect(s.requestFriend('jonas.m')).toEqual({ ok: true, relation: 'pending_out' });
    expect(s.getState().requestsOut).toEqual(['u-jonas']);
  });

  it('wird zur Freundschaft, wenn die andere Seite schon angefragt hat', async () => {
    const s = await fresh();
    expect(s.requestFriend('mia')).toEqual({ ok: true, relation: 'friends' });
    expect(s.getState().friends.map((f) => f.username)).toContain('mia');
    expect(s.getState().requestsIn).toEqual([]);
  });

  it('bringt die Sessions neuer Freunde mit, ohne Doppelte', async () => {
    const s = await fresh();
    s.respondFriend('u-mia', true);
    const mine = s.getState().friendSessions.filter((x) => x.userId === 'u-mia');
    expect(mine.length).toBe(2);
    s.respondFriend('u-mia', true); // zweites Annehmen ändert nichts
    expect(s.getState().friendSessions.filter((x) => x.userId === 'u-mia').length).toBe(2);
  });

  it('lehnt ab, zieht zurück und beendet Freundschaften', async () => {
    const s = await fresh();
    s.respondFriend('u-mia', false);
    expect(s.getState().requestsIn).toEqual([]);
    expect(s.getState().friends.map((f) => f.username)).not.toContain('mia');
    s.requestFriend('ayse');
    s.cancelRequest('u-ayse');
    expect(s.getState().requestsOut).toEqual([]);
    s.removeFriend('f-tim');
    expect(s.getState().friends.map((f) => f.id)).not.toContain('f-tim');
    expect(s.getState().friendSessions.some((x) => x.userId === 'f-tim')).toBe(false);
  });

  it('meldet Unbekannte und sich selbst', async () => {
    const s = await fresh();
    expect(s.requestFriend('niemand')).toEqual({ ok: false, reason: 'not_found' });
    expect(s.requestFriend('du')).toEqual({ ok: false, reason: 'self' });
  });

  it('Gesperrte sind weder zu finden noch anzufragen, die offene Anfrage verschwindet', async () => {
    const s = await fresh();
    s.blockUser('u-mia');
    expect(s.getState().requestsIn).toEqual([]);
    expect(s.searchUsers('mia')).toEqual([]);
    expect(s.requestFriend('mia')).toEqual({ ok: false, reason: 'not_found' });
    s.unblockUser('u-mia');
    expect(s.searchUsers('mia').length).toBe(1);
  });

  it('merkt sich Anfragen über ein Neuladen', async () => {
    const s = await fresh();
    s.requestFriend('noah_b');
    vi.resetModules();
    const again = await import('../store');
    expect(again.getState().requestsOut).toEqual(['u-noah']);
  });
});

describe('Gemeinsame Session (Markierung)', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('Annehmen legt die Session als Nachtrag an, ohne Sperre', async () => {
    const s = await fresh();
    const r = s.respondTag('d1', true);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session).toMatchObject({ late: true, place: { city: 'Lissabon', countryCode: 'PT' }, userId: 'me' });
    expect(r.session!.details.vibes).toEqual([]); // Vibe und Bewertung bleiben freiwillig und leer
    expect(s.getState().sessions).toHaveLength(1);
    expect(s.getState().tags[0].status).toBe('accepted');
    const { cooldownLeft } = await import('../../domain/rules');
    expect(cooldownLeft(s.getState().sessions, Date.now())).toBe(0);
  });

  it('wertet für neue Länder keine Badges, aber die Menge zählt', async () => {
    const s = await fresh();
    const r = s.respondTag('d1', true);
    if (!r.ok) throw new Error('erwartet ok');
    expect(r.badges.map((b) => b.name)).toContain('Erster Bissen');
    expect(r.badges.map((b) => b.name)).not.toContain('Grenzgänger');
    const { badgeStatus } = await import('../../domain/badges');
    expect(badgeStatus(s.getState().sessions).find((b) => b.id === 'border')!.value).toBe(0);
  });

  it('zweites Annehmen und unbekannte Sessions gehen nicht', async () => {
    const s = await fresh();
    s.respondTag('d1', true);
    expect(s.respondTag('d1', true)).toEqual({ ok: false, reason: 'none' });
    expect(s.respondTag('gibt-es-nicht', true)).toEqual({ ok: false, reason: 'none' });
    expect(s.getState().sessions).toHaveLength(1);
  });

  it('Ablehnen legt nichts an', async () => {
    const s = await fresh();
    expect(s.respondTag('d1', false)).toEqual({ ok: true, badges: [] });
    expect(s.getState().sessions).toHaveLength(0);
    expect(s.getState().tags[0].status).toBe('declined');
  });

  it('nach 24 Stunden ist es zu spät', async () => {
    const s = await fresh();
    vi.setSystemTime(Date.now() + 25 * H);
    expect(s.respondTag('d1', true)).toEqual({ ok: false, reason: 'expired' });
    expect(s.getState().sessions).toHaveLength(0);
  });

  it('nimmt keine Markierung von jemandem an, der kein Freund (mehr) ist, auch bei altem Speicherstand', async () => {
    const s = await fresh();
    const stale = { ...s.getState(), friends: s.getState().friends.filter((f) => f.id !== 'f-ana') }; // Tag bleibt stehen
    localStorage.setItem('popstop:v1', JSON.stringify(stale));
    vi.resetModules();
    const again = await import('../store');
    expect(again.getState().tags[0].status).toBe('pending');
    expect(again.respondTag('d1', true)).toEqual({ ok: false, reason: 'none' });
    expect(again.getState().sessions).toHaveLength(0);
  });

  it('Freundschaft beenden oder sperren lässt offene Markierungen verfallen', async () => {
    const a = await fresh();
    a.removeFriend('f-ana');
    expect(a.getState().tags.filter((t) => t.status === 'pending')).toEqual([]);
    const b = await fresh();
    b.blockUser('f-ana');
    expect(b.respondTag('d1', true)).toEqual({ ok: false, reason: 'none' });
  });
});
