// Frage nach Mitteilungen, nie beim Start: einmal nach dem ersten Plopp und einmal nach dem ersten Freund.
import { useState } from 'react';
import { getState } from '../data/store';
import { enablePush, pushState } from '../lib/push';
import { savePushSubscription } from '../lib/auth';
import { Sheet } from './ui';

export type AskReason = 'plopp' | 'friend';
const flag = (r: AskReason) => (r === 'plopp' ? 'popstop:push-asked' : 'popstop:push-asked-friend');
const asked = (r: AskReason) => {
  try {
    return localStorage.getItem(flag(r)) === '1';
  } catch {
    return true;
  }
};

/** Anlass für die Frage, oder null. Jeder Anlass fragt pro Gerät höchstens einmal, und nur solange noch nicht entschieden ist. */
export function pushAskReason(sessionCount: number, friendCount: number): AskReason | null {
  if (pushState() !== 'default') return null;
  if (friendCount > 0 && !asked('friend')) return 'friend';
  if (sessionCount > 0 && !asked('plopp')) return 'plopp';
  return null;
}

export function PushAsk({ reason, onClose }: { reason: AskReason; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const done = () => {
    try {
      localStorage.setItem(flag(reason), '1');
      if (reason === 'friend') localStorage.setItem(flag('plopp'), '1'); // nach dem Freund nicht noch mal wegen des Plopps fragen
    } catch {
      /* egal */
    }
    onClose();
  };
  return (
    <Sheet open onClose={done} title="Mitteilungen">
      <div className="stack-6">
        <h2 className="t-title-2">{reason === 'friend' ? 'Mitbekommen, wenn deine Freunde ploppen?' : 'Soll Popstop sich melden?'}</h2>
        <p className="t-body">Nur bei einer neuen Freundschaftsanfrage, wenn ein Freund Popcorn isst, und als seltene Erinnerung nach mehr als 10 Tagen ohne Plopp. Das lässt sich jederzeit in den Einstellungen ändern.</p>
        <button
          className="btn btn-primary btn-lg"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await enablePush();
            const st = getState();
            if (r.ok && st.cloud && st.account) await savePushSubscription(st.account.id, r.subscription);
            done();
          }}
        >
          Erlauben
        </button>
        <button className="btn btn-quiet" onClick={done}>Später</button>
      </div>
    </Sheet>
  );
}
