// Popstop: Versand-Job für Mitteilungen (Supabase Edge Function, Deno).
// Drei Anlässe: Freundschaftsanfrage, Freund isst Popcorn, Erinnerung nach mehr als 10 Tagen (Regeln: Migration 0007, Abstand: 0013).
//
// Aufrufe (alle mit Kopfzeile  x-push-secret: <PUSH_SECRET>):
//   • Database Webhook auf popstop.friendships (INSERT)  →  Anfrage an den Empfänger
//   • Database Webhook auf popstop.sessions (INSERT)     →  „Freund isst Popcorn“ an alle Freunde
//   • pg_cron einmal am Tag mit  { "kind": "reminders" } →  Erinnerungen
// Einrichtung steht im README (Abschnitt „Mitteilungen“). Bereitstellen mit:  supabase functions deploy popstop-send-push --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const secret = Deno.env.get('POPSTOP_PUSH_SECRET')!;
webpush.setVapidDetails(Deno.env.get('POPSTOP_VAPID_SUBJECT') ?? 'mailto:kontakt@example.com', Deno.env.get('POPSTOP_VAPID_PUBLIC_KEY')!, Deno.env.get('POPSTOP_VAPID_PRIVATE_KEY')!);

// Schema „popstop“, nicht „public“ (Tresenschicht bleibt unberührt).
const db = createClient(url, serviceKey, { db: { schema: 'popstop' }, auth: { persistSession: false } });

/** Sprüche für die Erinnerung nach 10 Tagen ohne Plopp: [Titel, Text]. */
const REMINDERS: [string, string][] = [
  ['Popi vermisst dich', 'Zehn Tage ohne Plopp. Popi sitzt allein auf dem Sofa und starrt die leere Schüssel an.'],
  ['Kernige Frage', 'Bist du noch da oder schon zu Mais zurückverwandelt?'],
  ['Achtung, Entzug', 'Deine Sammlung hat seit 10 Tagen kein Popcorn mehr gesehen. Sie wird langsam knatschig.'],
  ['Plopp-Alarm', 'Irgendwo da draußen wartet ein Eimer Popcorn nur auf dich.'],
  ['Süß oder salzig?', 'Egal was, Hauptsache mal wieder. Dein Popcorn-Konto staubt ein.'],
  ['Leise rieselt das Salz', 'Zehn Tage Funkstille. Zeit für einen Kinoabend, oder?'],
  ['Popi hat nachgezählt', '0 Plopps in 10 Tagen. Das ist selbst für einen Blindgänger wenig.'],
  ['Nicht vergessen', 'Popcorn ist kein Snack, Popcorn ist eine Lebenseinstellung.'],
  ['Hallo, jemand zu Hause?', 'Deine Freunde ploppen fleißig. Nur so als Hinweis.'],
  ['Mais-Meldung', 'Laut Popi ist heute ein ausgezeichneter Tag für Popcorn. Wie eigentlich jeder Tag.'],
  ['Es knistert', 'Noch nicht vor Freude, aber das lässt sich mit einem Plopp ändern.'],
  ['Kleiner Schubs', 'Ein Film, eine Schüssel, ein Plopp. Mehr braucht es nicht.'],
];

type Target = { user_id: string; endpoint: string; p256dh: string; auth: string };
type Kind = 'friend_request' | 'friend_popcorn' | 'inactivity';

async function username(id: string): Promise<string> {
  const { data } = await db.from('profiles').select('username').eq('id', id).maybeSingle();
  return data?.username ?? 'jemand';
}

/** Schickt an alle Abos und räumt tote Abos auf (404/410). Schreibt je Nutzer einen Eintrag ins Protokoll. */
async function send(kind: Kind, targets: Target[], message: { title: string; body: string; tag: string }) {
  const sentTo = new Set<string>();
  for (const t of targets) {
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, JSON.stringify({ ...message, url: './' }));
      sentTo.add(t.user_id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('endpoint', t.endpoint);
      else console.error('push failed', code, (e as Error).message);
    }
  }
  for (const id of sentTo) await db.rpc('log_push', { p_user: id, p_kind: kind });
  return sentTo.size;
}

Deno.serve(async (req) => {
  if (req.headers.get('x-push-secret') !== secret) return new Response('unauthorized', { status: 401 });
  const body = await req.json().catch(() => ({}));

  // Erinnerungen: Der Job läuft täglich, aber reminder_candidates liefert nur, wer seit über 10 Tagen nicht geploppt
  // und seit 10 Tagen keine Erinnerung bekommen hat. Jeder bekommt einen zufälligen Spruch.
  if (body.kind === 'reminders') {
    const { data, error } = await db.rpc('reminder_candidates');
    if (error) return new Response(error.message, { status: 500 });
    const byUser = new Map<string, Target[]>();
    for (const t of (data ?? []) as Target[]) byUser.set(t.user_id, [...(byUser.get(t.user_id) ?? []), t]);
    let n = 0;
    for (const targets of byUser.values()) {
      const [title, text] = REMINDERS[Math.floor(Math.random() * REMINDERS.length)];
      n += await send('inactivity', targets, { title, body: text, tag: 'popstop-reminder' });
    }
    return Response.json({ sent: n });
  }

  // Database Webhooks
  const rec = body.record as Record<string, unknown> | undefined;
  if (body.type === 'INSERT' && rec && body.table === 'friendships' && rec.status === 'pending') {
    const from = String(rec.a);
    const to = String(rec.b);
    const { data } = await db.rpc('push_targets', { p_kind: 'friend_request', p_actor: from, p_target: to });
    const n = await send('friend_request', (data ?? []) as Target[], {
      title: 'Neue Freundschaftsanfrage',
      body: `@${await username(from)} will dich als Freund hinzufügen.`,
      tag: `popstop-request-${from}`,
    });
    return Response.json({ sent: n });
  }
  if (body.type === 'INSERT' && rec && body.table === 'sessions' && rec.late !== true) {
    const who = String(rec.user_id);
    const { data } = await db.rpc('push_targets', { p_kind: 'friend_popcorn', p_actor: who });
    const n = await send('friend_popcorn', (data ?? []) as Target[], {
      title: 'Ein Freund isst Popcorn',
      body: `@${await username(who)} hat gerade geploppt. Ploppst du mit?`,
      tag: `popstop-popcorn-${who}`,
    });
    return Response.json({ sent: n });
  }
  return Response.json({ ignored: true });
});
