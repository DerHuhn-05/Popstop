// Runder Plopp-Knopf: ein Maiskorn, das man 1,25 s gedrückt hält. Ein Ring füllt sich, das Korn zittert immer stärker,
// dann ploppt es zu Popcorn. Loslassen vorher bricht ab. Geht auch mit der Tastatur (Leertaste oder Enter halten).
import { useEffect, useRef, useState } from 'react';
import { Mark } from './Icon';

export const HOLD_MS = 1250;

function Kernel() {
  return (
    <svg viewBox="0 0 64 64" width="88" height="88" aria-hidden="true">
      <path d="M32 7c13 0 20 10 19 22-1 13-9 25-19 28-10-3-18-15-19-28C12 17 19 7 32 7z" fill="var(--butter)" stroke="#17141C" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 40c4 4 6 9 5 15-2 1-3 1.6-5 2-2-.4-3-1-5-2-1-6 1-11 5-15z" fill="#F4E3B0" stroke="#17141C" strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="25" cy="19" rx="4" ry="6" fill="#fff" opacity=".55" transform="rotate(-20 25 19)" />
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
    navigator.vibrate?.(10);
    timer.current = window.setTimeout(() => {
      setPhase('popped');
      navigator.vibrate?.([30, 40, 60]);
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
    <div className={`pop-wrap is-${phase}${disabled && phase === 'idle' ? ' is-off' : ''}`}>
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
        <span className="pop-kernel">
          <Kernel />
        </span>
        <span className="pop-corn" aria-hidden="true">
          <Mark size={96} color="#FFFDF6" />
        </span>
        <span className="pop-bits" aria-hidden="true">
          <i /><i /><i /><i /><i /><i />
        </span>
      </button>
      <p id="pop-hint" className="pop-label t-headline" aria-live="polite">
        {label}
      </p>
    </div>
  );
}
