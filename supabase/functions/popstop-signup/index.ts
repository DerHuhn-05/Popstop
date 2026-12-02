// Popstop: Konto ohne E-Mail-Bestätigung anlegen (Supabase Edge Function, Deno).
// Die Projekteinstellung „Confirm email“ bleibt an (für Tresenschicht). Diese Funktion legt das Konto dagegen schon
// als bestätigt an. Die App meldet sich danach mit E-Mail und Passwort an. Bereitstellen ohne JWT-Prüfung
// („Verify JWT“ aus). Achtung: Jeder kann damit ein bestätigtes Konto mit beliebiger Adresse anlegen (auch für
// Tresenschicht, die Anmeldung ist geteilt). Das Limit unten ist nur ein Notbehelf, für den Dauerbetrieb gehört ein
// Captcha (Cloudflare Turnstile) davor. Alles Riskante passiert im Handler und wird als Antwort gemeldet, damit die
// Funktion beim Start nie abstürzt.

const origins = (Deno.env.get('POPSTOP_ALLOWED_ORIGINS') ?? 'https://derhuhn-05.github.io,http://localhost:5173,http://127.0.0.1:4173').split(',');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Notbehelf gegen Missbrauch: höchstens 5 neue Konten je Aufrufer und Stunde (gilt je Instanz).
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  const cors: Record<string, string> = {
    'access-control-allow-origin': origins.includes(origin) ? origin : origins[0],
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    'content-type': 'application/json',
    vary: 'origin',
  };
  const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: cors });

  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply(405, { error: 'method' });
    if (origin && !origins.includes(origin)) return reply(403, { error: 'origin' });

    const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    if (limited(ip)) return reply(429, { error: 'rate_limit' });

    const input = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';
    if (!EMAIL.test(email)) return reply(400, { error: 'bad_email' });
    if (password.length < 8 || password.length > 72) return reply(400, { error: 'weak_password' });

    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) return reply(500, { error: 'server', detail: 'SUPABASE_URL oder SUPABASE_SERVICE_ROLE_KEY fehlt in der Funktion' });

    const { createClient } = await import('npm:@supabase/supabase-js@2');
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // schon bestätigt: kein Code, keine Mail
      user_metadata: { app: 'popstop' }, // der Trigger auf auth.users erkennt daran Popstop-Konten
    });
    if (error) {
      const code = (error as { code?: string }).code ?? '';
      if (code === 'email_exists' || /already (been )?registered/i.test(error.message)) return reply(409, { error: 'exists' });
      if (code === 'weak_password') return reply(400, { error: 'weak_password' });
      console.error('createUser', error);
      return reply(500, { error: 'server', detail: `${code} ${error.message}`.slice(0, 160) });
    }
    return reply(200, { ok: true });
  } catch (e) {
    console.error('popstop-signup', e);
    return reply(500, { error: 'server', detail: String((e as Error)?.message ?? e).slice(0, 160) });
  }
});
