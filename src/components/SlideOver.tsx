import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const EDGE = 40; // Wischen ab so vielen Pixeln vom linken Rand
const DONE = 0.33; // ab diesem Anteil der Breite (oder schnell genug) schließt es

/** Schiebt eine Seite von rechts über die aktuelle (wie in iOS). Zurück-Pfeil oder Wischen vom linken Rand schiebt sie wieder raus, der Finger zieht sie mit. */
export function SlideOver({ onClosed, children }: { onClosed: () => void; children: (close: () => void) => ReactNode }) {
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const ref = useRef<HTMLDivElement>(null);
  const closed = useRef(false);

  useEffect(() => {
    document.documentElement.classList.add('has-slideover');
    return () => document.documentElement.classList.remove('has-slideover');
  }, []);

  const finish = () => {
    if (closed.current) return;
    closed.current = true;
    onClosed();
  };

  const close = () => {
    if (phase === 'out') return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (calm) return finish();
    setPhase('out');
    window.setTimeout(finish, 380);
  };

  // Fingerbewegung: nativ registriert, damit preventDefault wirkt und die Seite dahinter nicht mitwackelt
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let st: { x: number; y: number; t: number; on: boolean; lock: boolean } | null = null;
    const down = (e: TouchEvent) => {
      const t = e.touches[0];
      st = { x: t.clientX, y: t.clientY, t: Date.now(), on: t.clientX <= EDGE, lock: false };
    };
    const move = (e: TouchEvent) => {
      if (!st || !st.on) return;
      const t = e.touches[0];
      const dx = t.clientX - st.x, dy = t.clientY - st.y;
      if (!st.lock) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st = null; return; } // senkrecht: normales Scrollen
        if (dx > 8) { st.lock = true; el.style.animation = 'none'; el.style.transition = 'none'; }
        else return;
      }
      e.preventDefault();
      el.style.transform = `translateX(${Math.max(0, dx)}px)`;
    };
    const up = (e: TouchEvent) => {
      const s = st; st = null;
      if (!s || !s.lock) return;
      const dx = Math.max(0, e.changedTouches[0].clientX - s.x);
      const v = dx / Math.max(1, Date.now() - s.t);
      el.style.transition = 'transform .32s cubic-bezier(.32,.72,0,1)';
      if (dx > window.innerWidth * DONE || v > 0.5) {
        el.style.transform = 'translateX(100%)';
        closed.current || window.setTimeout(finish, 320);
      } else {
        el.style.transform = 'translateX(0)';
      }
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', up, { passive: true });
    el.addEventListener('touchcancel', up, { passive: true });
    return () => {
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', up);
    };
  }, []);

  return createPortal(
    <div className={`slideover is-${phase}`} ref={ref} role="dialog" aria-modal="true">
      {children(close)}
    </div>,
    document.body,
  );
}
