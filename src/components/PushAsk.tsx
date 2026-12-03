// Einmalige Frage nach Mitteilungen, nach dem ersten Plopp (nicht schon beim Start).
import { useState } from 'react';
import { getState } from '../data/store';
import { enablePush, pushState } from '../lib/push';
import { savePushSubscription } from '../lib/auth';
import { Sheet } from './ui';

const FLAG = 'popstop:push-asked';
const asked = () => {
  try {
    return localStorage.getItem(FLAG) === '1';
  } catch {
    return true;
  }
};

export function shouldAskPush(sessionCount: number) {
  return sessionCount > 0 && !asked() && pushState() === 'default';
}

export function PushAsk({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const done = () => {
    try {
      localStorage.setItem(FLAG, '1');
    } catch {
      /* egal */
    }
    onClose();
  };
  return (
    <Sheet open onClose={done} title="Mitteilungen">
      <div className="stack-6">
        <h2 className="t-title-2">Soll Popstop sich melden?</h2>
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
