// Captcha ohne Fremdanbieter: Aufgabe von der Funktion holen, im Hintergrund lösen, Lösung beim Anlegen mitschicken.
// Ergebnis: Text für das Feld `captcha`, `''` wenn die Funktion kein Captcha verlangt, `undefined` wenn es nicht klappte.
export function startPow(functionUrl: string, anonKey: string): Promise<string | undefined> {
  return (async () => {
    try {
      const res = await fetch(functionUrl, { headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` } });
      if (!res.ok) return undefined;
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
      return undefined;
    }
  })();
}
