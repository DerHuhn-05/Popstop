// Frage nach Mitteilungen. Anlässe: erster Plopp, erster Freund und nach „Später“ ab und zu beim Öffnen der App
// (nach 3, dann 7, dann alle 14 Tage, höchstens einmal pro Start). Wer „Nein, danke“ tippt oder es im System ablehnt,
// wird nie wieder gefragt und kann es nur in den Einstellungen einschalten.
import { useState } from 'react';
import { getState } from '../data/store';
import { enablePush, pushState } from '../lib/push';
import { savePushSubscription } from '../lib/auth';
import { Sheet } from './ui';

export type AskReason = 'plopp' | 'friend' | 'again';
type AskState = { never?: boolean; laterAt?: number; laterCount?: number; plopp?: boolean; friend?: boolean };

const KEY = 'popstop:push-ask';
const DAY = 86_400_000;
const GAPS = [3, 7, 14]; // Tage bis zur nächsten Frage nach dem 1., 2., 3. und jedem weiteren „Später“
let shownThisStart = false;

function read(): AskState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AskState;
    // älterer Stand: schon einmal gefragt und „Später“ getippt
    if (localStorage.getItem('popstop:push-asked') === '1') return { plopp: true, laterAt: 0, laterCount: 1 };
    return {};
  } catch {
    return { never: true }; // kein Speicher (z. B. privater Modus): lieber gar nicht fragen als bei jedem Start
  }
}
function write(s: AskState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* egal */
  }
}

/** Anlass für die Frage, oder null. */
export function pushAskReason(sessionCount: number, friendCount: number, now = Date.now()): AskReason | null {
  if (shownThisStart || pushState() !== 'default') return null;
  const s = read();
  if (s.never) return null;
  if (s.laterAt !== undefined) {
    const gap = GAPS[Math.min((s.laterCount ?? 1) - 1, GAPS.length - 1)] * DAY;
    return now - s.laterAt >= gap ? 'again' : null;
  }
  if (friendCount > 0 && !s.friend) return 'friend';
  if (sessionCount > 0 && !s.plopp) return 'plopp';
  return null;
}

const TITLES: Record<AskReason, string> = {
  plopp: 'Soll Popstop sich melden?',
  friend: 'Mitbekommen, wenn deine Freunde ploppen?',
  again: 'Mitteilungen doch einschalten?',
};

export function PushAsk({ reason, onClose }: { reason: AskReason; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  shownThisStart = true;
  const later = () => {
    const s = read();
    write({ ...s, [reason === 'again' ? 'plopp' : reason]: true, laterAt: Date.now(), laterCount: (s.laterCount ?? 0) + 1 });
    onClose();
  };
  const never = () => {
    write({ ...read(), never: true });
    onClose();
  };
  return (
    <Sheet open onClose={later} title="Mitteilungen">
      <div className="stack-6">
        <h2 className="t-title-2">{TITLES[reason]}</h2>
        <p className="t-body">Nur bei einer neuen Freundschaftsanfrage, wenn ein Freund Popcorn isst, und als Erinnerung nach mehr als 10 Tagen ohne Plopp. Das lässt sich jederzeit in den Einstellungen ändern.</p>
        <div className="stack-3">
          <button
            className="btn btn-primary btn-lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await enablePush();
              const st = getState();
              if (r.ok && st.cloud && st.account) await savePushSubscription(st.account.id, r.subscription);
              if (r.ok || r.reason === 'denied') write({ ...read(), never: true }); // entschieden: nicht mehr fragen
              else later();
              onClose();
            }}
          >
            Erlauben
          </button>
          <button className="btn btn-secondary" onClick={later}>Später</button>
          <button className="btn btn-quiet" onClick={never}>Nein, danke</button>
        </div>
      </div>
    </Sheet>
  );
}
