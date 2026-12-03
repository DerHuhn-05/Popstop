// Popstop: Konto ohne E-Mail-Bestätigung anlegen (Supabase Edge Function, Deno).
// Die Projekteinstellung „Confirm email“ bleibt an (für Tresenschicht). Diese Funktion legt das Konto dagegen schon
// als bestätigt an. Die App meldet sich danach mit E-Mail und Passwort an. Bereitstellen ohne JWT-Prüfung
// („Verify JWT“ aus). Achtung: Jeder kann damit ein bestätigtes Konto mit beliebiger Adresse anlegen (auch für
// Tresenschicht, die Anmeldung ist geteilt). Schutz davor: ein eigenes Captcha (Proof of Work, Secret
// `POPSTOP_CAPTCHA_SECRET`; ohne Secret wird keins verlangt), Sperre von Wegwerf-Adressen, verstecktes Feld (Honeypot), Mindestzeit fürs
// Ausfüllen und ein Limit je Aufrufer. Alles Riskante passiert im Handler und wird als Antwort gemeldet, damit die
// Funktion beim Start nie abstürzt.

const origins = (Deno.env.get('POPSTOP_ALLOWED_ORIGINS') ?? 'https://derhuhn-05.github.io,http://localhost:5173,http://127.0.0.1:4173').split(',');
const DISPOSABLE = new Set<string>([
  '10minemail.com',
  '10minutemail.com',
  '10minutemail.net',
  '1secmail.com',
  '1secmail.net',
  '1secmail.org',
  '20minutemail.com',
  '33mail.com',
  'anonbox.net',
  'armyspy.com',
  'bheps.com',
  'burnermail.io',
  'byom.de',
  'cool.fr.nf',
  'courriel.fr.nf',
  'cuvox.de',
  'dayrep.com',
  'dcctb.com',
  'deadaddress.com',
  'discard.email',
  'discardmail.com',
  'discardmail.de',
  'dispostable.com',
  'dodgeit.com',
  'dodgit.com',
  'dropmail.me',
  'e4ward.com',
  'einrot.com',
  'einrot.de',
  'email-fake.com',
  'emailfake.com',
  'emailondeck.com',
  'emailtemporanea.com',
  'emltmp.com',
  'ephemail.net',
  'esiix.com',
  'fakeinbox.com',
  'fakemail.net',
  'fakemailgenerator.com',
  'fexbox.org',
  'fexbox.ru',
  'fexpost.com',
  'filzmail.com',
  'fleckens.hu',
  'fthcapital.com',
  'gelitik.in',
  'getnada.com',
  'grr.la',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'gufum.com',
  'gustr.com',
  'haltospam.com',
  'harakirimail.com',
  'humaility.com',
  'icznn.com',
  'ikbenspamvrij.nl',
  'inboxkitten.com',
  'incognitomail.com',
  'incognitomail.org',
  'instant-mail.de',
  'jetable.fr.nf',
  'jourrapide.com',
  'jsrsolutions.com',
  'kasmail.com',
  'klzlk.com',
  'kzccv.com',
  'laafd.com',
  'lifebyfood.com',
  'linshiyouxiang.net',
  'lookugly.com',
  'lroid.com',
  'luxusmail.org',
  'mail-temporaire.fr',
  'mail.tm',
  'mailcatch.com',
  'maildrop.cc',
  'mailexpire.com',
  'mailforspam.com',
  'mailin8r.com',
  'mailinator.com',
  'mailmoat.com',
  'mailnesia.com',
  'mailnull.com',
  'mailsac.com',
  'mailtemp.info',
  'mailzilla.com',
  'makemetheking.com',
  'mega.zik.dj',
  'meltmail.com',
  'mintemail.com',
  'moakt.cc',
  'moakt.com',
  'mohmal.com',
  'moncourrier.fr.nf',
  'monemail.fr.nf',
  'monmail.fr.nf',
  'mt2015.com',
  'mvrht.net',
  'mytemp.email',
  'nada.email',
  'neverbox.com',
  'no-spam.ws',
  'nobulk.com',
  'noclickemail.com',
  'nomail.pw',
  'nomail.xl.cc',
  'nospam.ze.tc',
  'nowmymail.com',
  'objectmail.com',
  'oneoffmail.com',
  'owlymail.com',
  'pjjkp.com',
  'pokemail.net',
  'proxymail.eu',
  'putthisinyouremail.com',
  'qiott.com',
  'quickinbox.com',
  'rcpt.at',
  'rhyta.com',
  'rmqkr.net',
  'safe-mail.net',
  'selfdestructingmail.com',
  'sendspamhere.com',
  'sharklasers.com',
  'shiftmail.com',
  'skeefmail.com',
  'slopsbox.com',
  'smellfear.com',
  'snakemail.com',
  'sneakemail.com',
  'sofort-mail.de',
  'sogetthis.com',
  'spam.la',
  'spam4.me',
  'spamavert.com',
  'spambox.us',
  'spamcero.com',
  'spamcorptastic.com',
  'spamday.com',
  'spamevader.com',
  'spamex.com',
  'spamfighter.cf',
  'spamfree24.org',
  'spamgoes.in',
  'spamgourmet.com',
  'spamhere.com',
  'spamherelots.com',
  'spaminator.de',
  'spamkill.info',
  'spaml.com',
  'spaml.de',
  'spammotel.com',
  'spamobox.com',
  'spamspot.com',
  'spamthis.co.uk',
  'spamtroll.net',
  'speed.1s.fr',
  'stuffmail.de',
  'supermailer.jp',
  'superrito.com',
  'sute.jp',
  'tafmail.com',
  'teewars.org',
  'teleworm.us',
  'temp-mail.io',
  'temp-mail.org',
  'tempail.com',
  'tempinbox.com',
  'tempmail.com',
  'tempmail.net',
  'tempmailo.com',
  'temporarily.de',
  'temporaryemail.net',
  'temporaryforwarding.com',
  'temporaryinbox.com',
  'tempr.email',
  'thankyou2010.com',
  'thisisnotmyrealemail.com',
  'throwam.com',
  'throwawaymail.com',
  'tmail.ws',
  'tmails.net',
  'tmpbox.net',
  'tmpeml.com',
  'tmpmail.net',
  'tmpmail.org',
  'tradermail.info',
  'trash-mail.at',
  'trash-mail.com',
  'trash-mail.de',
  'trashmail.com',
  'trashmail.de',
  'trashmail.me',
  'trashmail.net',
  'trashymail.com',
  'trbvm.com',
  'turual.com',
  'twinmail.de',
  'txcct.com',
  'uggsrock.com',
  'veryrealemail.com',
  'vjuum.com',
  'vomoto.com',
  'webemail.me',
  'wegwerfadresse.de',
  'wegwerfemail.de',
  'wegwerfmail.de',
  'wegwerfmail.net',
  'wegwerfmail.org',
  'wh4f.org',
  'whyspam.me',
  'willhackforfood.biz',
  'winemaven.info',
  'wronghead.com',
  'wuuvo.com',
  'wwjmp.com',
  'xojxe.com',
  'yoggm.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'yuurok.com',
  'zehnminuten.de',
  'zehnminutenmail.de',
  'zetmail.com',
  'zippymail.info',
  'zoemail.org',
]);
const isDisposable = (email: string) => {
  const host = email.split('@')[1] ?? '';
  const parts = host.split('.');
  return parts.some((_, i) => DISPOSABLE.has(parts.slice(i).join('.')));
};
// Captcha ohne Fremdanbieter (Proof of Work): GET liefert eine signierte Aufgabe (finde die Zahl, deren SHA-256 mit dem Salz die
// Vorgabe ergibt), das Gerät rechnet kurz daran, beim Anlegen kommt die Lösung mit. Jede Aufgabe gilt einmal (je Instanz) und 10 Minuten.
const MAX_NUMBER = 150_000;
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (t: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
async function hmac(secret: string, t: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(t)));
}
async function makeChallenge(secret: string) {
  const rnd = crypto.getRandomValues(new Uint32Array(1))[0] % (MAX_NUMBER + 1);
  const salt = `${crypto.randomUUID().replaceAll('-', '')}?e=${Date.now() + 600_000}`;
  const challenge = await sha256(salt + rnd);
  return { salt, challenge, signature: await hmac(secret, `${salt}|${challenge}`), maxnumber: MAX_NUMBER };
}
const usedSalts = new Map<string, number>();
async function solved(secret: string, raw: unknown): Promise<boolean> {
  try {
    const p = JSON.parse(atob(String(raw))) as { salt: string; challenge: string; signature: string; number: number };
    if (typeof p.salt !== 'string' || typeof p.number !== 'number' || p.number < 0 || p.number > MAX_NUMBER) return false;
    const exp = Number(/[?&]e=(\d+)/.exec(p.salt)?.[1] ?? 0);
    const now = Date.now();
    for (const [k, t] of usedSalts) if (t < now) usedSalts.delete(k);
    if (exp < now || usedSalts.has(p.salt)) return false;
    if ((await hmac(secret, `${p.salt}|${p.challenge}`)) !== p.signature) return false;
    if ((await sha256(p.salt + p.number)) !== p.challenge) return false;
    usedSalts.set(p.salt, exp);
    return true;
  } catch {
    return false;
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Notbehelf gegen Missbrauch: höchstens 5 neue Konten je Aufrufer und Stunde (gilt je Instanz).
const hits = new Map<string, number[]>();
function limited(ip: string, max = 5): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  const cors: Record<string, string> = {
    'access-control-allow-origin': origins.includes(origin) ? origin : origins[0],
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'content-type': 'application/json',
    vary: 'origin',
  };
  const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: cors });

  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST' && req.method !== 'GET') return reply(405, { error: 'method' });
    if (origin && !origins.includes(origin)) return reply(403, { error: 'origin' });

    const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const secret = Deno.env.get('POPSTOP_CAPTCHA_SECRET');
    if (req.method === 'GET') {
      if (!secret) return reply(200, { off: true });
      if (limited('c' + ip, 60)) return reply(429, { error: 'rate_limit' });
      return reply(200, await makeChallenge(secret));
    }
    if (limited(ip)) return reply(429, { error: 'rate_limit' });

    const input = (await req.json().catch(() => ({}))) as { email?: string; password?: string; captcha?: string; hp?: string; ms?: number };
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';
    // Bots füllen das versteckte Feld aus oder schicken das Formular in Sekundenbruchteilen ab. Sie bekommen ein „ok“ und kein Konto.
    if ((typeof input.hp === 'string' && input.hp !== '') || (typeof input.ms === 'number' && input.ms < 2500)) return reply(200, { ok: true });
    if (!EMAIL.test(email)) return reply(400, { error: 'bad_email' });
    if (isDisposable(email)) return reply(400, { error: 'disposable' });
    if (secret && !(await solved(secret, input.captcha))) return reply(400, { error: 'captcha' });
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
