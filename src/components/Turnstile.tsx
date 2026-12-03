// Cloudflare Turnstile: unauffälliges Captcha. Ohne VITE_TURNSTILE_SITE_KEY zeigt die App nichts und verlangt nichts.
import { useEffect, useRef } from 'react';

export const TURNSTILE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || '';

type TS = { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
let loading: Promise<TS | undefined> | undefined;
function load(): Promise<TS | undefined> {
  loading ??= new Promise((resolve) => {
    const w = window as unknown as { turnstile?: TS };
    if (w.turnstile) return resolve(w.turnstile);
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve(w.turnstile);
    s.onerror = () => resolve(undefined);
    document.head.appendChild(s);
  });
  return loading;
}

/** `onToken` bekommt das Ergebnis der Prüfung (oder undefined, wenn es abläuft). Neues `resetKey` startet die Prüfung neu. */
export function Turnstile({ onToken, resetKey }: { onToken: (t?: string) => void; resetKey: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!TURNSTILE_KEY) return;
    let id: string | undefined;
    let ts: TS | undefined;
    let gone = false;
    onToken(undefined);
    load().then((t) => {
      if (gone || !t || !box.current) return;
      ts = t;
      id = t.render(box.current, {
        sitekey: TURNSTILE_KEY,
        language: 'de',
        callback: (tok: string) => onToken(tok),
        'expired-callback': () => onToken(undefined),
        'error-callback': () => onToken(undefined),
      });
    });
    return () => {
      gone = true;
      if (id && ts) ts.remove(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);
  if (!TURNSTILE_KEY) return null;
  return <div ref={box} className="turnstile" />;
}
