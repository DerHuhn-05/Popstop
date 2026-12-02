// Web-Push im Browser: Erlaubnis holen und das Abo erzeugen. Der öffentliche Schlüssel (VAPID) kommt aus
// VITE_VAPID_PUBLIC_KEY. Ohne Schlüssel oder ohne Server-Teil bleibt es bei den Schaltern in den Einstellungen.

export type PushState = 'unsupported' | 'unconfigured' | 'default' | 'denied' | 'granted';

const KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? '';

export function pushState(): PushState {
  if (typeof Notification === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (!KEY) return 'unconfigured';
  return Notification.permission === 'granted' ? 'granted' : 'default';
}

function toBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Fragt die Erlaubnis und legt das Push-Abo an. Gibt das Abo als JSON zurück, das der Server speichert. */
export async function enablePush(): Promise<{ ok: true; subscription: PushSubscriptionJSON } | { ok: false; reason: PushState }> {
  const st = pushState();
  if (st === 'unsupported' || st === 'unconfigured' || st === 'denied') return { ok: false, reason: st };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { ok: false, reason: perm === 'denied' ? 'denied' : 'default' };
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(KEY) }));
  return { ok: true, subscription: sub.toJSON() };
}
