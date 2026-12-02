// Popstop: Konto ohne E-Mail-Bestätigung anlegen (Supabase Edge Function, Deno).
// Die Projekteinstellung „Confirm email“ bleibt an (für Tresenschicht). Diese Funktion legt das Konto dagegen schon
// als bestätigt an. Die App meldet sich danach mit E-Mail und Passwort an. Bereitstellen ohne JWT-Prüfung:
//   supabase functions deploy popstop-signup --no-verify-jwt
// Achtung: Jeder kann damit ein bestätigtes Konto mit beliebiger Adresse anlegen (auch für Tresenschicht, die Anmeldung
// ist geteilt). Das Limit unten ist nur ein Notbehelf. Für den Dauerbetrieb ein Captcha (Cloudflare Turnstile) davor setzen.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const origins = (Deno.env.get('POPSTOP_ALLOWED_ORIGINS') ?? 'https://derhuhn-05.github.io,http://localhost:5173,http://127.0.0.1:4173').split(',');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Notbehelf gegen Missbrauch: höchstens 5 neue Konten je Adresse des Aufrufers und Stunde (gilt je Instanz).
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const cors = {
    'access-control-allow-origin': origins.includes(origin) ? origin : origins[0],
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
  const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: cors });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (origin && !origins.includes(origin)) return reply(403, { error: 'origin' });

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (limited(ip)) return reply(429, { error: 'rate_limit' });

  const { email, password } = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  if (typeof email !== 'string' || !EMAIL.test(email.trim())) return reply(400, { error: 'bad_email' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) return reply(400, { error: 'weak_password' });

  const { error } = await admin.auth.admin.createUser({
    email: email.trim().toLowerCase(),
    password,
    email_confirm: true, // schon bestätigt: kein Code, keine Mail
    user_metadata: { app: 'popstop' }, // der Trigger auf auth.users erkennt daran Popstop-Konten
  });
  if (error) {
    const code = (error as { code?: string }).code ?? '';
    if (code === 'email_exists' || /already (been )?registered/i.test(error.message)) return reply(409, { error: 'exists' });
    if (code === 'weak_password') return reply(400, { error: 'weak_password' });
    console.error('createUser', error);
    return reply(500, { error: 'server' });
  }
  return reply(200, { ok: true });
});
