import { beforeEach, describe, expect, it, vi } from 'vitest';

// Nachgebauter Client: jeder Test setzt, was die Aufrufe liefern.
const c = {
  auth: {
    signUp: vi.fn(), resend: vi.fn(), verifyOtp: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn(),
    resetPasswordForEmail: vi.fn(), updateUser: vi.fn(), getSession: vi.fn(), onAuthStateChange: vi.fn(),
  },
  rpc: vi.fn(),
  from: vi.fn(),
  storage: { from: vi.fn() },
};
vi.mock('../supabase', () => ({
  AUTH_CONFIGURED: true,
  appUrl: () => 'https://app.test/Popstop/',
  getClient: vi.fn(async () => c),
}));

import * as auth from '../auth';
import { getClient } from '../supabase';

/** from('profiles').select(...).eq(...).maybeSingle() usw. */
function table(result: { data?: unknown; error?: unknown }) {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'update']) q[m] = vi.fn(() => q);
  q.maybeSingle = vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null }));
  q.then = (res: (v: unknown) => unknown) => res({ data: result.data ?? null, error: result.error ?? null }); // await auf update().eq()
  return q;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getClient).mockResolvedValue(c as never);
});

describe('mapError', () => {
  it.each([
    [{ code: 'over_email_send_rate_limit' }, 'rate_limit'],
    [{ status: 429, message: 'x' }, 'rate_limit'],
    [{ code: 'invalid_credentials' }, 'invalid_credentials'],
    [{ message: 'Invalid login credentials' }, 'invalid_credentials'],
    [{ code: 'email_not_confirmed' }, 'not_confirmed'],
    [{ code: 'otp_expired' }, 'bad_code'],
    [{ message: 'Token has expired or is invalid' }, 'bad_code'],
    [{ code: 'weak_password' }, 'weak_password'],
    [{ code: 'user_already_exists' }, 'exists'],
    [{ code: 'email_exists' }, 'exists'],
    [{ name: 'AuthRetryableFetchError', message: 'x' }, 'network'],
    [new TypeError('Failed to fetch'), 'network'],
    [{ message: 'too_young' }, 'too_young'],
    [{ message: 'not_authenticated' }, 'no_session'],
    [{ code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_key"' }, 'username_taken'],
    [{ code: '23514', message: 'new row violates check constraint "profiles_username_not_reserved"' }, 'invalid_username'],
    [{ message: 'not_configured' }, 'not_configured'],
    [{ message: 'etwas ganz anderes' }, 'unknown'],
    [null, 'unknown'],
  ])('%j → %s', (e, code) => {
    const r = auth.mapError(e);
    expect(r).toMatchObject({ ok: false, code });
    expect(r.message.length).toBeGreaterThan(5);
  });
});

describe('Registrierung', () => {
  it('meldet sich mit bereinigter E-Mail an und schickt den Link zurück zur App', async () => {
    c.auth.signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    expect(await auth.signUp('  Lea@Example.DE ', 'butterkorn7')).toEqual({ ok: true, verified: false });
    expect(c.auth.signUp).toHaveBeenCalledWith({ email: 'lea@example.de', password: 'butterkorn7', options: { emailRedirectTo: 'https://app.test/Popstop/' } });
  });

  it('erkennt „ist schon registriert“ (Konto ohne Identitäten, z. B. von Tresenschicht)', async () => {
    c.auth.signUp.mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null });
    expect(await auth.signUp('lea@example.de', 'butterkorn7')).toMatchObject({ ok: false, code: 'exists' });
  });

  it('kommt ohne Code aus, wenn das Projekt keine Bestätigung verlangt', async () => {
    c.auth.signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: { access_token: 'x' } }, error: null });
    expect(await auth.signUp('lea@example.de', 'butterkorn7')).toEqual({ ok: true, verified: true });
  });

  it('reicht Fehler weiter: Mail-Limit, Netz', async () => {
    c.auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error: { code: 'over_email_send_rate_limit', message: 'x' } });
    expect(await auth.signUp('a@b.de', 'butterkorn7')).toMatchObject({ code: 'rate_limit' });
    c.auth.signUp.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await auth.signUp('a@b.de', 'butterkorn7')).toMatchObject({ code: 'network' });
  });

  it('prüft den Code als „signup“, schneidet Leerzeichen ab und verlangt eine Sitzung', async () => {
    c.auth.verifyOtp.mockResolvedValue({ data: { session: { access_token: 'x' } }, error: null });
    expect(await auth.verifySignupCode('Lea@Example.de', ' 123456 ')).toEqual({ ok: true });
    expect(c.auth.verifyOtp).toHaveBeenCalledWith({ email: 'lea@example.de', token: '123456', type: 'signup' });
    c.auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: null });
    expect(await auth.verifySignupCode('a@b.de', '123456')).toMatchObject({ code: 'bad_code' });
    c.auth.verifyOtp.mockResolvedValue({ data: {}, error: { code: 'otp_expired', message: 'x' } });
    expect(await auth.verifySignupCode('a@b.de', '000000')).toMatchObject({ code: 'bad_code' });
  });

  it('schickt den Code erneut', async () => {
    c.auth.resend.mockResolvedValue({ error: null });
    expect(await auth.resendSignupCode('Lea@x.de')).toEqual({ ok: true });
    expect(c.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'lea@x.de', options: { emailRedirectTo: 'https://app.test/Popstop/' } });
  });

  it('Namensprüfung: frei, vergeben, und „unbekannt“ statt Blockade bei Fehlern', async () => {
    c.rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await auth.usernameAvailable('popfan')).toBe(true);
    expect(c.rpc).toHaveBeenCalledWith('username_available', { p_username: 'popfan' });
    c.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await auth.usernameAvailable('lea')).toBe(false);
    c.rpc.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    expect(await auth.usernameAvailable('x')).toBeNull();
    c.rpc.mockRejectedValueOnce(new Error('offline'));
    expect(await auth.usernameAvailable('x')).toBeNull();
  });
});

describe('Anmelden und Passwort vergessen', () => {
  it('meldet an, falsche Daten gehen nicht', async () => {
    c.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
    expect(await auth.signIn(' Lea@X.de', 'pw')).toEqual({ ok: true });
    expect(c.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'lea@x.de', password: 'pw' });
    c.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } });
    expect(await auth.signIn('a@b.de', 'falsch')).toMatchObject({ code: 'invalid_credentials' });
    c.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'email_not_confirmed', message: 'x' } });
    expect(await auth.signIn('a@b.de', 'pw')).toMatchObject({ code: 'not_confirmed' });
  });

  it('Abmelden wirft nie, auch offline', async () => {
    c.auth.signOut.mockRejectedValue(new Error('offline'));
    await expect(auth.signOut()).resolves.toBeUndefined();
  });

  it('Passwort zurücksetzen: erst Code als „recovery“ prüfen, dann neues Passwort setzen', async () => {
    c.auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
    c.auth.updateUser.mockResolvedValue({ error: null });
    expect(await auth.resetPasswordWithCode('Lea@x.de', '123456', 'neuesPasswort1')).toEqual({ ok: true });
    expect(c.auth.verifyOtp).toHaveBeenCalledWith({ email: 'lea@x.de', token: '123456', type: 'recovery' });
    expect(c.auth.updateUser).toHaveBeenCalledWith({ password: 'neuesPasswort1' });
  });

  it('Passwort zurücksetzen: bei falschem Code wird nichts geändert', async () => {
    c.auth.verifyOtp.mockResolvedValue({ data: {}, error: { code: 'otp_expired', message: 'x' } });
    expect(await auth.resetPasswordWithCode('a@b.de', '000000', 'neuesPasswort1')).toMatchObject({ code: 'bad_code' });
    expect(c.auth.updateUser).not.toHaveBeenCalled();
  });

  it('Passwort zurücksetzen: zu schwaches Passwort wird gemeldet', async () => {
    c.auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
    c.auth.updateUser.mockResolvedValue({ error: { code: 'weak_password', message: 'x' } });
    expect(await auth.resetPasswordWithCode('a@b.de', '123456', '123')).toMatchObject({ code: 'weak_password' });
  });

  it('Mail für „Passwort vergessen“ geht an die bereinigte Adresse', async () => {
    c.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    expect(await auth.requestPasswordReset(' LEA@x.de ')).toEqual({ ok: true });
    expect(c.auth.resetPasswordForEmail).toHaveBeenCalledWith('lea@x.de', { redirectTo: 'https://app.test/Popstop/' });
  });

  it('currentUser: angemeldet, nicht angemeldet, Fehler', async () => {
    c.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1', email: 'a@b.de' } } }, error: null });
    expect(await auth.currentUser()).toEqual({ ok: true, user: { id: 'u1', email: 'a@b.de' } });
    c.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await auth.currentUser()).toEqual({ ok: true, user: null });
    c.auth.getSession.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await auth.currentUser()).toMatchObject({ ok: false, code: 'network' });
  });
});

describe('Profil', () => {
  const row = { id: 'u1', username: 'popfan', first_name: 'Lea', last_name: 'B', city: 'Berlin', avatar_path: null };

  it('legt das Profil an und wandelt die Zeile in ein Profil um', async () => {
    c.rpc.mockResolvedValue({ data: row, error: null });
    const r = await auth.createProfile({ username: 'popfan', firstName: 'Lea', lastName: 'B', city: 'Berlin', birth: '2000-05-01' });
    expect(r).toEqual({ ok: true, profile: { id: 'u1', username: 'popfan', firstName: 'Lea', lastName: 'B', city: 'Berlin' } });
    expect(c.rpc).toHaveBeenCalledWith('create_profile', { p_username: 'popfan', p_first_name: 'Lea', p_last_name: 'B', p_city: 'Berlin', p_birth: '2000-05-01' });
  });

  it('meldet vergebenen Namen, zu jung, unerlaubten Namen', async () => {
    const p = { username: 'x', firstName: 'L', lastName: '', city: '', birth: '2000-01-01' };
    c.rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_key"' } });
    expect(await auth.createProfile(p)).toMatchObject({ code: 'username_taken' });
    c.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'too_young' } });
    expect(await auth.createProfile(p)).toMatchObject({ code: 'too_young' });
    c.rpc.mockResolvedValue({ data: null, error: { code: '23514', message: 'check constraint' } });
    expect(await auth.createProfile(p)).toMatchObject({ code: 'invalid_username' });
  });

  it('lädt das Profil, null wenn es noch keins gibt', async () => {
    c.from.mockReturnValue(table({ data: row }));
    expect(await auth.loadProfile('u1')).toEqual({ ok: true, profile: { id: 'u1', username: 'popfan', firstName: 'Lea', lastName: 'B', city: 'Berlin' } });
    expect(c.from).toHaveBeenCalledWith('profiles');
    c.from.mockReturnValue(table({ data: null }));
    expect(await auth.loadProfile('u2')).toEqual({ ok: true, profile: null });
  });

  it('lädt das Profil auch, wenn das Profilbild nicht geladen werden kann', async () => {
    c.from.mockReturnValue(table({ data: { ...row, avatar_path: 'u1/avatar.jpg' } }));
    c.storage.from.mockReturnValue({ download: vi.fn(async () => { throw new Error('offline'); }) });
    expect(await auth.loadProfile('u1')).toMatchObject({ ok: true, profile: { username: 'popfan' } });
    expect(c.storage.from).toHaveBeenCalledWith('popstop-avatars');
  });

  it('lädt das Profilbild in den eigenen Ordner und trägt den Pfad ein', async () => {
    const upload = vi.fn(async () => ({ error: null }));
    c.storage.from.mockReturnValue({ upload });
    const t = table({});
    c.from.mockReturnValue(t);
    vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['x'], { type: 'image/jpeg' }) })));
    expect(await auth.uploadAvatar('u1', 'data:image/jpeg;base64,eA==')).toEqual({ ok: true });
    expect(upload).toHaveBeenCalledWith('u1/avatar.jpg', expect.any(Blob), { upsert: true, contentType: 'image/jpeg' });
    expect(t.update).toHaveBeenCalledWith({ avatar_path: 'u1/avatar.jpg' });
    vi.unstubAllGlobals();
  });

  it('löscht die Popstop-Daten über delete_my_data', async () => {
    c.rpc.mockResolvedValue({ error: null });
    expect(await auth.deleteMyData()).toEqual({ ok: true });
    expect(c.rpc).toHaveBeenCalledWith('delete_my_data');
  });
});

describe('Ohne Einrichtung', () => {
  it('meldet „nicht eingerichtet“ statt zu werfen', async () => {
    vi.mocked(getClient).mockRejectedValue(new Error('not_configured'));
    expect(await auth.signIn('a@b.de', 'pw')).toMatchObject({ ok: false, code: 'not_configured' });
    expect(await auth.currentUser()).toMatchObject({ ok: false, code: 'not_configured' });
    expect(await auth.usernameAvailable('x')).toBeNull();
  });
});
