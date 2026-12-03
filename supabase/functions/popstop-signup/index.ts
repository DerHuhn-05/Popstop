// Popstop: Konto ohne E-Mail-Bestätigung anlegen (Supabase Edge Function, Deno).
// Die Projekteinstellung „Confirm email“ bleibt an (für Tresenschicht). Diese Funktion legt das Konto dagegen schon
// als bestätigt an. Die App meldet sich danach mit E-Mail und Passwort an. Bereitstellen ohne JWT-Prüfung
// („Verify JWT“ aus). Achtung: Jeder kann damit ein bestätigtes Konto mit beliebiger Adresse anlegen (auch für
// Tresenschicht, die Anmeldung ist geteilt). Schutz davor: Cloudflare Turnstile (Secret `POPSTOP_TURNSTILE_SECRET`;
// ohne Secret wird kein Captcha verlangt), Sperre von Wegwerf-Adressen, verstecktes Feld (Honeypot), Mindestzeit fürs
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

    const input = (await req.json().catch(() => ({}))) as { email?: string; password?: string; captcha?: string; hp?: string; ms?: number };
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';
    // Bots füllen das versteckte Feld aus oder schicken das Formular in Sekundenbruchteilen ab. Sie bekommen ein „ok“ und kein Konto.
    if ((typeof input.hp === 'string' && input.hp !== '') || (typeof input.ms === 'number' && input.ms < 2500)) return reply(200, { ok: true });
    if (!EMAIL.test(email)) return reply(400, { error: 'bad_email' });
    if (isDisposable(email)) return reply(400, { error: 'disposable' });
    const secret = Deno.env.get('POPSTOP_TURNSTILE_SECRET');
    if (secret) {
      const token = typeof input.captcha === 'string' ? input.captcha : '';
      if (!token) return reply(400, { error: 'captcha' });
      const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      }).then((r) => r.json() as Promise<{ success?: boolean }>).catch(() => ({ success: false }));
      if (!check.success) return reply(400, { error: 'captcha' });
    }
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
