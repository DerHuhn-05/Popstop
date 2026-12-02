// Einladungslink „#add=benutzername“ („Füg mich hinzu“). Wird beim Start gemerkt, damit er auch einen
// Umweg über Konto anlegen und Einführung übersteht, und erst danach als Anfrage angeboten.
const KEY = 'popstop:invite';
const NAME = /^[a-z0-9._]{3,24}$/;
let memory: string | null = null; // falls sessionStorage nicht geht (z. B. privater Modus)

function normalize(raw: string): string | null {
  let v = raw;
  try {
    v = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const n = v.trim().replace(/^@/, '').toLowerCase();
  return NAME.test(n) ? n : null;
}

/** Liest den Link, räumt die Adresszeile auf und merkt sich den Namen. */
export function captureInvite(): string | null {
  try {
    const m = location.hash.match(/^#add=([^&]*)/);
    if (m) {
      const n = normalize(m[1]);
      history.replaceState(null, '', location.pathname + location.search);
      if (n) {
        memory = n;
        sessionStorage.setItem(KEY, n);
      }
    }
  } catch {
    /* ohne Speicher: Link bleibt nur im Arbeitsspeicher */
  }
  return peekInvite();
}

export function peekInvite(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function clearInvite() {
  memory = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignorieren */
  }
}
