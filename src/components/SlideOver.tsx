import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Schiebt eine Seite von rechts über die aktuelle (wie in iOS). Wischen vom linken Rand oder Zurück schiebt sie wieder raus. */
export function SlideOver({ onClosed, children }: { onClosed: () => void; children: (close: () => void) => ReactNode }) {
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null);

  const close = () => setPhase((p) => (p === 'out' ? p : 'out'));

  useEffect(() => {
    document.documentElement.classList.add('has-slideover');
    return () => document.documentElement.classList.remove('has-slideover');
  }, []);

  useEffect(() => {
    if (phase !== 'out') return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (calm) { onClosed(); return; }
    const t = window.setTimeout(onClosed, 380);
    return () => window.clearTimeout(t);
  }, [phase, onClosed]);

  const onStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    drag.current = { x: t.clientX, y: t.clientY, on: t.clientX < 28 };
  };
  const onMove = (e: React.TouchEvent) => {
    const d = drag.current;
    if (!d || !d.on || !ref.current) return;
    const dx = e.touches[0].clientX - d.x;
    if (dx > 0) { ref.current.style.animation = 'none'; ref.current.style.transform = `translateX(${dx}px)`; }
  };
  const onEnd = (e: React.TouchEvent) => {
    const d = drag.current; drag.current = null;
    if (!d || !d.on || !ref.current) return;
    const dx = e.changedTouches[0].clientX - d.x;
    if (dx > 90) { ref.current.style.transform = ''; close(); }
    else { ref.current.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1)'; ref.current.style.transform = ''; ref.current.style.animation = 'none'; }
  };

  return createPortal(
    <div className={`slideover is-${phase}`} ref={ref} role="dialog" aria-modal="true" onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}>
      {children(close)}
    </div>,
    document.body,
  );
}
