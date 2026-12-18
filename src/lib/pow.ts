// Captcha ohne Fremdanbieter: Aufgabe von der Funktion holen, im Hintergrund lösen, Lösung beim Anlegen mitschicken.
// Ergebnis: Text für das Feld `captcha`, `''` wenn die Funktion kein Captcha verlangt, `undefined` wenn es nicht klappte.
/** Grund, warum die letzte Aufgabe nicht geklappt hat (für eine genaue Fehlermeldung). */
export let powError = '';

export function startPow(functionUrl: string, anonKey: string): Promise<string | undefined> {
  return (async () => {
    try {
      powError = '';
      let res: Response;
      try {
        res = await fetch(functionUrl, { headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` } });
      } catch {
        powError = 'Funktion nicht erreichbar (Netz oder CORS)';
        return undefined;
      }
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        powError =
          res.status === 405 || body.includes('method')
            ? 'Status 405: In Supabase läuft bei der Anmelde-Funktion noch alter Code ohne Captcha. Bitte den neuen Code deployen'
            : res.status === 401
              ? 'Status 401: Bei der Anmelde-Funktion muss „Verify JWT“ aus sein'
              : res.status === 403
                ? 'Status 403: Diese Seite ist in der Funktion nicht erlaubt (POPSTOP_ALLOWED_ORIGINS)'
                : res.status === 429
                  ? 'Zu viele Versuche. Warte ein paar Minuten'
                  : `Status ${res.status} beim Laden der Aufgabe`;
        return undefined;
      }
      const c = (await res.json()) as { off?: boolean; salt: string; challenge: string; signature: string; maxnumber: number };
      if (c.off) return '';
      const number = await new Promise<number>((resolve, reject) => {
        const w = new Worker(new URL('./pow.worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<{ number: number }>) => {
          w.terminate();
          e.data.number < 0 ? reject(new Error('pow')) : resolve(e.data.number);
        };
        w.onerror = () => {
          w.terminate();
          reject(new Error('pow'));
        };
        w.postMessage({ salt: c.salt, challenge: c.challenge, maxnumber: c.maxnumber });
      });
      return btoa(JSON.stringify({ salt: c.salt, challenge: c.challenge, signature: c.signature, number }));
    } catch (e) {
      console.error('[popstop captcha]', e);
      powError ||= 'Die Aufgabe ließ sich auf diesem Gerät nicht rechnen';
      return undefined;
    }
  })();
}
