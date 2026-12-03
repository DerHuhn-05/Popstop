// Rechnet die Captcha-Aufgabe im Hintergrund: sucht die Zahl, deren SHA-256 (mit dem Salz) die Vorgabe ergibt.
self.onmessage = async (e: MessageEvent<{ salt: string; challenge: string; maxnumber: number }>) => {
  const { salt, challenge, maxnumber } = e.data;
  const enc = new TextEncoder();
  for (let n = 0; n <= maxnumber; n++) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(salt + n)));
    let hex = '';
    for (const b of h) hex += b.toString(16).padStart(2, '0');
    if (hex === challenge) return (self as unknown as Worker).postMessage({ number: n });
  }
  (self as unknown as Worker).postMessage({ number: -1 });
};
