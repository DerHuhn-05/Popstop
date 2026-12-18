// Anmeldung, Registrierung und Profil gegen Supabase. Jede Funktion liefert { ok: true, … } oder
// { ok: false, code, message } mit deutscher Meldung, wirft nie.
import type { Profile } from '../domain/types';
import { getState } from '../data/store';
import { appUrl, getClient, type PopstopClient } from './supabase';

export type AuthCode =
  | 'exists' | 'invalid_credentials' | 'not_confirmed' | 'bad_code' | 'rate_limit' | 'weak_password'
  | 'username_taken' | 'signup_blocked' | 'mail_failed' | 'invalid_username' | 'no_session' | 'signup_unavailable' | 'disposable' | 'captcha' | 'network' | 'not_configured' | 'unknown';

export type AuthFailure = { ok: false; code: AuthCode; message: string };
export type Result<T extends object = object> = ({ ok: true } & T) | AuthFailure;

const MESSAGES: Record<AuthCode, string> = {
  exists: 'Mit dieser E-Mail gibt es schon ein Konto, vielleicht bei einer anderen App im selben Projekt. Melde dich damit an.',
  invalid_credentials: 'E-Mail oder Passwort stimmt nicht.',
  not_confirmed: 'Diese E-Mail ist noch nicht bestätigt.',
  bad_code: 'Der Code stimmt nicht oder ist abgelaufen. Fordere einen neuen an.',
  rate_limit: 'Zu viele Anfragen. Warte ein paar Minuten und versuch es dann noch mal.',
  weak_password: 'Dieses Passwort ist zu schwach. Nimm ein längeres oder weniger häufiges.',
  username_taken: 'Dieser Benutzername ist schon vergeben.',
  mail_failed: 'Die Bestätigungs-Mail konnte nicht verschickt werden. Der Mailversand (SMTP) in Supabase ist nicht richtig eingerichtet oder wird vom Anbieter abgelehnt.',
  signup_blocked: 'Das Konto konnte nicht angelegt werden: Beim Speichern des neuen Kontos schlägt in der Datenbank eine Regel fehl (vermutlich ein Trigger auf auth.users aus einer anderen App im selben Projekt). Das muss in Supabase behoben werden.',
  disposable: 'Wegwerf-Adressen sind nicht erlaubt. Nimm bitte deine normale E-Mail-Adresse.',
  captcha: 'Die Sicherheitsprüfung hat nicht geklappt (vom Server abgelehnt, evtl. abgelaufen). Versuch es noch mal.',
  invalid_username: 'Dieser Benutzername ist nicht erlaubt.',
  no_session: 'Du bist nicht angemeldet. Melde dich noch mal an.',
  network: 'Keine Verbindung zum Server. Prüf dein Netz und versuch es noch mal.',
  not_configured: 'Die Anmeldung ist in dieser Version nicht eingerichtet.',
  signup_unavailable: 'Das Anlegen eines Kontos ist noch nicht eingerichtet (die Funktion popstop-signup fehlt im Projekt). Bitte später noch mal versuchen.',
  unknown: 'Das hat nicht geklappt. Versuch es noch mal.',
};

export const fail = (code: AuthCode): AuthFailure => ({ ok: false, code, message: MESSAGES[code] });

/** Supabase-Fehler (Auth, Datenbank, Netz) auf unsere Codes abbilden. */
/** Kurze technische Angabe für die Fehlersuche (ohne Schlüssel): Art des Fehlers und Adresse des Servers. */
function detail(e: unknown): string {
  const err = e as { name?: string; message?: string; status?: number } | null;
  let host = '';
  try {
    host = new URL(import.meta.env.VITE_SUPABASE_URL as string).host;
  } catch {
    host = 'Adresse ungültig: ' + String(import.meta.env.VITE_SUPABASE_URL ?? '').slice(0, 40);
  }
  return `${err?.name ?? 'Fehler'}: ${String(err?.message ?? '').slice(0, 100)}${err?.status ? ` (Status ${err.status})` : ''}, Server: ${host}`;
}

export function mapError(e: unknown): AuthFailure {
  const f = mapErrorBase(e);
  if (f.code === 'network' || f.code === 'unknown') {
    console.error('[popstop auth]', e);
    return { ...f, message: `${f.message} (${detail(e)})` };
  }
  return f;
}

function mapErrorBase(e: unknown): AuthFailure {
  const err = e as { code?: string; status?: number; name?: string; message?: string } | null;
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '');
  if (msg === 'not_configured') return fail('not_configured');
  if (/database error saving new user/i.test(msg)) return fail('signup_blocked');
  if (/error sending (confirmation|recovery|magic link|email)/i.test(msg)) return fail('mail_failed');
  if (err?.name === 'AuthRetryableFetchError' || e instanceof TypeError || err?.status === 0 || /failed to fetch|networkerror|load failed/i.test(msg)) return fail('network');
  // Datenbank-Fehler aus create_profile() und den Regeln
  if (msg === 'not_authenticated') return fail('no_session');
  if (code === '23505' && /username/.test(msg)) return fail('username_taken');
  if (code === '23514' || code === '22P02') return fail('invalid_username');
  switch (code) {
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return fail('rate_limit');
    case 'invalid_credentials': return fail('invalid_credentials');
    case 'email_not_confirmed': return fail('not_confirmed');
    case 'otp_expired': return fail('bad_code');
    case 'weak_password': return fail('weak_password');
    case 'user_already_exists':
    case 'email_exists':
      return fail('exists');
  }
  if (err?.status === 429 || /rate limit/i.test(msg)) return fail('rate_limit');
  if (/invalid login credentials/i.test(msg)) return fail('invalid_credentials');
  if (/token has expired or is invalid|invalid token/i.test(msg)) return fail('bad_code');
  if (/email not confirmed/i.test(msg)) return fail('not_confirmed');
  return fail('unknown');
}

/** Führt einen Aufruf aus und macht aus jeder Ausnahme einen Fehler-Wert. */
async function guarded<T extends object>(run: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await run();
  } catch (e) {
    return mapError(e);
  }
}

export const normalizeEmail = (v: string) => v.trim().toLowerCase();

// ---------- Registrierung ----------

/** Ist der Benutzername frei? null, wenn es sich nicht klären lässt (dann nicht blockieren, der Server prüft beim Anlegen). */
export async function usernameAvailable(name: string): Promise<boolean | null> {
  try {
    const c = await getClient();
    const { data, error } = await c.rpc('username_available', { p_username: name });
    return error || typeof data !== 'boolean' ? null : data;
  } catch {
    return null;
  }
}

/**
 * Konto anlegen: Supabase schickt den Code per E-Mail. `verified: true`, wenn das Projekt keine Bestätigung verlangt
 * (dann gibt es keine Mail und keinen Code). Gibt es die E-Mail schon (auch von einer anderen App im Projekt),
 * meldet Supabase aus Datenschutzgründen keinen Fehler, sondern ein Konto ohne Identitäten: Das erkennen wir.
 */
export function signUp(email: string, password: string): Promise<Result<{ verified: boolean }>> {
  return guarded(async () => {
    const c = await getClient();
    const { data, error } = await c.auth.signUp({ email: normalizeEmail(email), password, options: { emailRedirectTo: appUrl(), data: { app: 'popstop' } } });
    if (error) return mapError(error);
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return fail('exists');
    return { ok: true, verified: Boolean(data.session) };
  });
}

/**
 * Konto ohne Bestätigungs-Mail: Die Edge Function „popstop-signup“ legt es schon als bestätigt an, danach melden wir uns an.
 * Gibt es die Funktion nicht oder schlägt sie fehl, meldet die App die Ursache, statt einen Code zu verlangen.
 */
/**
 * Adresse der Funktion. Im Editor angelegte Funktionen bekommen von Supabase einen eigenen Kurznamen in der Adresse
 * (zum Beispiel clever-server), der vom angezeigten Namen abweicht. Darum lässt sich die Adresse über die Variable
 * VITE_SIGNUP_FUNCTION einstellen: entweder die ganze Adresse (aus der Liste kopiert) oder nur der Kurzname.
 */
export function signupUrl(base: string): string {
  const v = String(import.meta.env.VITE_SIGNUP_FUNCTION ?? '').trim();
  if (/^https?:\/\//.test(v)) return v;
  return `${base}/functions/v1/${v || 'clever-service'}`; // Kurzname, den Supabase der Funktion popstop-signup gegeben hat
}

export function signUpInstant(email: string, password: string, extra: { captcha?: string; hp?: string; ms?: number } = {}): Promise<Result<{ verified: boolean }>> {
  return guarded(async () => {
    const url = import.meta.env.VITE_SUPABASE_URL as string;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
    let res: Response | null = null;
    let netErr = '';
    try {
      res = await fetch(signupUrl(url), {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: key, authorization: `Bearer ${key}` },
        body: JSON.stringify({ email: normalizeEmail(email), password, ...extra }),
      });
    } catch (e) {
      netErr = String((e as Error)?.message ?? e).slice(0, 80);
    }
    // Die Meldung nennt die echte Ursache, damit man sie im Supabase-Dashboard findet.
    const unavailable = (why: string): AuthFailure => ({ ...fail('signup_unavailable'), message: `Das Anlegen eines Kontos klappt gerade nicht (${why}).` });
    if (!res) {
      console.error('[popstop signup] nicht erreichbar', netErr);
      return unavailable(`Funktion nicht erreichbar: ${netErr || 'Netzwerk oder CORS'}. In Supabase muss „Verify JWT“ der Funktion aus sein`);
    }
    if (res.status === 404) return unavailable('Status 404: Unter dieser Adresse gibt es keine Funktion. Die Adresse steht in Supabase in der Liste der Edge Functions und kommt in die GitHub-Variable VITE_SIGNUP_FUNCTION');
    if (res.status === 401) return unavailable('Status 401: In Supabase muss „Verify JWT“ der Funktion aus sein');
    if (res.status === 403) return unavailable('Status 403: Die Adresse dieser Seite ist in der Funktion nicht erlaubt (POPSTOP_ALLOWED_ORIGINS)');
    if (res.status >= 500) {
      const raw = (await res.text().catch(() => '')).slice(0, 200);
      let detail = raw;
      try {
        detail = (JSON.parse(raw) as { detail?: string; message?: string }).detail ?? (JSON.parse(raw) as { message?: string }).message ?? raw;
      } catch {
        /* Text bleibt, wie er ist */
      }
      console.error('[popstop signup] Serverfehler', res.status, raw);
      return unavailable(`Status ${res.status}: ${detail || 'Fehler in der Funktion, siehe Logs der Funktion in Supabase'}`);
    }
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 409) return fail('exists');
    if (res.status === 429) return fail('rate_limit');
    if (res.status === 400) return fail(body.error === 'weak_password' ? 'weak_password' : body.error === 'disposable' ? 'disposable' : body.error === 'captcha' ? 'captcha' : 'unknown');
    if (!res.ok) return fail('unknown');
    const signed = await signIn(email, password);
    if (!signed.ok) return signed;
    return { ok: true, verified: true };
  });
}

export function resendSignupCode(email: string): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const { error } = await c.auth.resend({ type: 'signup', email: normalizeEmail(email), options: { emailRedirectTo: appUrl() } });
    return error ? mapError(error) : { ok: true };
  });
}

/** Code aus der Bestätigungs-Mail prüfen. Danach ist man angemeldet. */
export function verifySignupCode(email: string, token: string): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const { data, error } = await c.auth.verifyOtp({ email: normalizeEmail(email), token: token.trim(), type: 'signup' });
    if (error) return mapError(error);
    return data.session ? { ok: true } : fail('bad_code');
  });
}

// ---------- Anmelden, Abmelden, Passwort vergessen ----------

export function signIn(email: string, password: string): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const { error } = await c.auth.signInWithPassword({ email: normalizeEmail(email), password });
    return error ? mapError(error) : { ok: true };
  });
}

export async function signOut(): Promise<void> {
  try {
    const c = await getClient();
    await c.auth.signOut();
  } catch {
    /* offline: die lokale Sitzung wird trotzdem gelöscht */
  }
}

/** Schickt eine Mail mit Code. Supabase antwortet auch bei unbekannter Adresse mit Erfolg (kein Rückschluss auf Konten). */
export function requestPasswordReset(email: string): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const { error } = await c.auth.resetPasswordForEmail(normalizeEmail(email), { redirectTo: appUrl() });
    return error ? mapError(error) : { ok: true };
  });
}

/** Code aus der Mail „Passwort zurücksetzen“ prüfen und das neue Passwort setzen. Danach ist man angemeldet. */
export function resetPasswordWithCode(email: string, token: string, newPassword: string): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const verified = await c.auth.verifyOtp({ email: normalizeEmail(email), token: token.trim(), type: 'recovery' });
    if (verified.error) return mapError(verified.error);
    const { error } = await c.auth.updateUser({ password: newPassword });
    return error ? mapError(error) : { ok: true };
  });
}

/** Wer ist gerade angemeldet? null: niemand. */
export async function currentUser(): Promise<Result<{ user: { id: string; email: string } | null }>> {
  return guarded(async () => {
    const c = await getClient();
    const { data, error } = await c.auth.getSession();
    if (error) return mapError(error);
    const u = data.session?.user;
    return { ok: true, user: u ? { id: u.id, email: u.email ?? '' } : null };
  });
}

/** Meldet, wenn die Sitzung endet (abgelaufen, in einem anderen Tab abgemeldet). Gibt die Abmelde-Funktion zurück. */
export async function onSignedOut(cb: () => void): Promise<() => void> {
  try {
    const c = await getClient();
    const { data } = c.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') cb();
    });
    return () => data.subscription.unsubscribe();
  } catch {
    return () => {};
  }
}

// ---------- Profil ----------

type ProfileRow = { id: string; username: string; first_name: string; last_name: string; city: string; avatar_path: string | null };
const toProfile = (r: ProfileRow): Profile => ({ id: r.id, username: r.username, firstName: r.first_name, lastName: r.last_name, city: r.city });

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

/** Eigenes Profil laden, samt Profilbild (falls vorhanden). null: noch kein Popstop-Profil. */
export function loadProfile(userId: string): Promise<Result<{ profile: Profile | null }>> {
  return guarded(async () => {
    const c = await getClient();
    const { data, error } = await c.from('profiles').select('id, username, first_name, last_name, city, avatar_path').eq('id', userId).maybeSingle();
    if (error) return mapError(error);
    if (!data) return { ok: true, profile: null };
    const profile = toProfile(data as ProfileRow);
    const path = (data as ProfileRow).avatar_path;
    const cached = getState().account;
    if (path && cached?.id === userId && cached.avatarPath === path && cached.avatar) {
      profile.avatar = cached.avatar; // unverändert: nicht noch mal laden
      profile.avatarPath = path;
    } else if (path) {
      try {
        const file = await c.storage.from('popstop-avatars').download(path);
        if (file.data) {
          profile.avatar = await blobToDataUrl(file.data);
          profile.avatarPath = path;
        }
      } catch {
        /* ohne Bild weiter */
      }
    }
    return { ok: true, profile };
  });
}

export type NewProfile = { username: string; firstName: string; lastName: string; city: string };

/** Popstop-Profil anlegen (Funktion create_profile(), prüft den Namen auf dem Server). */
export function createProfile(p: NewProfile): Promise<Result<{ profile: Profile }>> {
  return guarded(async () => {
    const c = await getClient();
    const { data, error } = await c.rpc('create_profile', {
      p_username: p.username, p_first_name: p.firstName, p_last_name: p.lastName, p_city: p.city,
    });
    if (error) return mapError(error);
    return { ok: true, profile: toProfile(data as ProfileRow) };
  });
}

/** Profilbild hochladen (Ordner = eigene ID) und im Profil eintragen. */
export function uploadAvatar(userId: string, dataUrl: string): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const blob = await (await fetch(dataUrl)).blob();
    const path = `${userId}/avatar.jpg`;
    const up = await c.storage.from('popstop-avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
    if (up.error) return mapError(up.error);
    const { error } = await c.from('profiles').update({ avatar_path: path }).eq('id', userId);
    return error ? mapError(error) : { ok: true };
  });
}

export function saveProfile(userId: string, p: { firstName: string; lastName: string; city: string }): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const { error } = await c.from('profiles').update({ first_name: p.firstName, last_name: p.lastName, city: p.city }).eq('id', userId);
    return error ? mapError(error) : { ok: true };
  });
}

/** Alle Popstop-Daten löschen (nicht das Anmeldekonto, das auch andere Apps im Projekt nutzen können). */
export function deleteMyData(): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const { error } = await c.rpc('delete_my_data');
    return error ? mapError(error) : { ok: true };
  });
}

// ---------- Mitteilungen ----------

/** Push-Abo dieses Geräts beim Server ablegen (damit der Versand-Job es findet). Der Tag zählt in der Zeitzone des Geräts. */
export function savePushSubscription(userId: string, sub: PushSubscriptionJSON): Promise<Result> {
  return guarded(async () => {
    const keys = sub.keys;
    if (!sub.endpoint || !keys?.p256dh || !keys.auth) return fail('unknown');
    const c = await getClient();
    const { error } = await c.from('push_subscriptions').upsert(
      { user_id: userId, endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth, tz_offset_min: -new Date().getTimezoneOffset() },
      { onConflict: 'endpoint' },
    );
    return error ? mapError(error) : { ok: true };
  });
}

/** Die drei Schalter (Anfrage, Freund isst Popcorn, Erinnerung) beim Server speichern. */
export function saveNotificationPrefs(userId: string, p: { friendRequest: boolean; friendPopcorn: boolean; inactivity: boolean }): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    const { error } = await c.from('notification_prefs').upsert(
      { user_id: userId, friend_request: p.friendRequest, friend_popcorn: p.friendPopcorn, inactivity: p.inactivity },
      { onConflict: 'user_id' },
    );
    return error ? mapError(error) : { ok: true };
  });
}

// ---------- Konto löschen: Dateien ----------

/** Alle Dateien unter einem Ordner löschen (auch in Unterordnern). SQL löscht keine Dateien, das muss die App tun. */
async function removeFolder(c: PopstopClient, bucket: string, prefix: string): Promise<void> {
  let last = '';
  for (let page = 0; page < 20; page++) {
    const { data, error } = await c.storage.from(bucket).list(prefix, { limit: 1000 });
    if (error) throw error;
    if (!data?.length) return;
    const files: string[] = [];
    for (const item of data) {
      if (item.id === null) await removeFolder(c, bucket, `${prefix}/${item.name}`); // Unterordner (eine Session)
      else files.push(`${prefix}/${item.name}`);
    }
    if (!files.length) return;
    // Dieselben Dateien noch da, obwohl sie gelöscht sein sollten: abbrechen, damit nichts halb gelöscht wird.
    if (files.join('|') === last) throw new Error('Dateien ließen sich nicht entfernen');
    last = files.join('|');
    const r = await c.storage.from(bucket).remove(files);
    if (r.error) throw r.error;
  }
}

/** Fotos und Profilbild dieses Kontos aus dem Speicher entfernen. Danach erst die Daten löschen (deleteMyData). */
export function deleteMyFiles(userId: string): Promise<Result> {
  return guarded(async () => {
    const c = await getClient();
    await removeFolder(c, 'popstop-photos', userId);
    await removeFolder(c, 'popstop-avatars', userId);
    return { ok: true };
  });
}
