// Runder Plopp-Knopf: zwei Maiskörner (eins aufrecht, eins kopfüber), die man 0,9 s gedrückt hält. Ein Ring füllt sich, die Körner zittern,
// dann fliegt eins weg und das andere ploppt zu Popcorn. Loslassen vorher bricht ab. Geht auch mit der Tastatur (Leertaste oder Enter halten).
import { useEffect, useRef, useState } from 'react';
import { Mark } from './Icon';
import { buzz } from '../lib/haptics';

export const HOLD_MS = 810;

function Kernel() {
  return (
    <svg viewBox="0 0 64 64" width="68" height="68" aria-hidden="true">
      <path d="M32 8c12 0 19 10 18 21-1 12-8 24-18 27-10-3-17-15-18-27C13 18 20 8 32 8z" fill="var(--ink)" />
      <path d="M32 38c3.5 3.5 5 8 4.5 13-1.5.8-3 1.3-4.5 1.7-1.5-.4-3-.9-4.5-1.7-.5-5 1-9.5 4.5-13z" fill="var(--butter)" />
    </svg>
  );
}

type Phase = 'idle' | 'holding' | 'popped';

/** `disabled`: Sperre nach einem Plopp (mit `hint`). `busy`: man füllt gerade den Plopp aus, das Popcorn bleibt so lange stehen. */
export function PopButton({ disabled, busy, onPop, hint }: { disabled?: boolean; busy?: boolean; onPop: () => void; hint?: string }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const timer = useRef<number | undefined>();

  // Während des Haltens wird der Rest des Bildschirms blass und lässt sich nicht antippen.
  useEffect(() => {
    document.body.classList.toggle('is-holding', phase === 'holding');
    return () => document.body.classList.remove('is-holding');
  }, [phase]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!busy && phase === 'popped') {
      const t = setTimeout(() => setPhase('idle'), 900);
      return () => clearTimeout(t);
    }
  }, [busy, phase]);

  const start = () => {
    if (disabled || busy || phase !== 'idle') return;
    setPhase('holding');
    buzz(12);
    timer.current = window.setTimeout(() => {
      setPhase('popped');
      buzz([30, 40, 60]);
      onPop();
    }, HOLD_MS);
  };
  const cancel = () => {
    if (phase !== 'holding') return;
    clearTimeout(timer.current);
    setPhase('idle');
  };

  const label =
    phase === 'popped' ? 'Plopp!' : phase === 'holding' ? 'Weiter halten …' : disabled ? hint ?? 'Gerade nicht' : 'Gedrückt halten zum Ploppen';

  return (
    <div data-tour="pop" className={`pop-wrap is-${phase}${disabled && phase === 'idle' ? ' is-off' : ''}`}>
      <button
        type="button"
        className="pop-btn"
        disabled={(disabled || busy) && phase === 'idle'}
        aria-label="Popcorn ploppen: gedrückt halten"
        aria-describedby="pop-hint"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancel()}
        onBlur={cancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg className="pop-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" className="pop-ring-bg" />
          <circle cx="50" cy="50" r="46" className="pop-ring-fill" pathLength={100} />
        </svg>
        <span className="pop-kernel pop-k1">
          <Kernel />
        </span>
        <span className="pop-kernel pop-k2">
          <Kernel />
        </span>
        <span className="pop-corn" aria-hidden="true">
          <Mark size={104} color="var(--ink)" />
        </span>
        <span className="pop-bits" aria-hidden="true">
          <i />
          <i />
        </span>
      </button>
      <p id="pop-hint" className="pop-label t-headline" aria-live="polite">
        {label}
      </p>
    </div>
  );
}
