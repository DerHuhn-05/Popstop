// Popi erklärt in einer Sprechblase. Alles außer dem Element, das man antippen soll, wird dunkel.
// Einklappen macht daraus ein kleines Popi-Symbol, „Überspringen“ gibt es immer (auch eingeklappt).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Mascot } from './Mascot';
import { Icon } from './Icon';
import { SECTIONS, skipAll, tourCollapse, tourNext, useTour } from '../lib/tour';

type Box = { top: number; left: number; width: number; height: number };
const PAD = 8;

/** `stable`: zwei Messungen hintereinander gleich (Scrollen und Aufbau sind fertig), erst dann erscheint Popi. */
function useTargetBox(target: string | undefined, on: boolean): { box: Box | null; stable: boolean } {
  const [box, setBox] = useState<Box | null>(null);
  const [stable, setStable] = useState(false);
  useEffect(() => {
    setStable(false);
    if (!on || !target) return setBox(null);
    let raf = 0;
    let prev: Box | null = null;
    let scrolled = false;
    const measure = () => {
      const el = document.querySelector(`[data-tour="${target}"]`);
      if (el) {
        // Liegt das Ziel (z. B. im langen Formular) nicht im Blick, einmal dorthin scrollen.
        if (!scrolled) {
          scrolled = true;
          const r0 = el.getBoundingClientRect();
          if (r0.top < 80 || r0.bottom > window.innerHeight - 80) el.scrollIntoView({ block: 'center' });
        }
        const r = el.getBoundingClientRect();
        const same = !!prev && Math.abs(prev.top - r.top) < 1 && Math.abs(prev.left - r.left) < 1 && Math.abs(prev.width - r.width) < 1 && Math.abs(prev.height - r.height) < 1;
        prev = { top: r.top, left: r.left, width: r.width, height: r.height };
        setStable(same);
        setBox((b) =>
          b && Math.abs(b.top - r.top) < 1 && Math.abs(b.left - r.left) < 1 && Math.abs(b.width - r.width) < 1 && Math.abs(b.height - r.height) < 1
            ? b
            : { top: r.top, left: r.left, width: r.width, height: r.height },
        );
      } else {
        setBox(null);
        setStable(false);
      }
      raf = window.setTimeout(measure, 150); // Layout ändert sich (Reiterwechsel, Laden)
    };
    measure();
    return () => clearTimeout(raf);
  }, [target, on]);
  return { box, stable };
}

export function Tour() {
  const t = useTour();
  const steps = t.section ? SECTIONS[t.section] : [];
  const step = steps[t.idx];
  const open = !!step && !t.collapsed;
  const { box, stable } = useTargetBox(step?.target, open);
  const group = useRef<HTMLElement>(null);
  const [h, setH] = useState(170);
  const [gaveUp, setGaveUp] = useState(false); // Ziel nicht gefunden: Popi erscheint unten
  const stepKey = `${t.section}${t.idx}`;
  useEffect(() => {
    setGaveUp(false);
    if (!step?.target) return;
    const id = setTimeout(() => setGaveUp(true), 1500);
    return () => clearTimeout(id);
  }, [stepKey]);
  useLayoutEffect(() => {
    if (group.current) setH(group.current.offsetHeight);
  });

  useEffect(() => {
    document.body.classList.toggle('tour-open', open);
    return () => document.body.classList.remove('tour-open');
  }, [open]);
  useEffect(() => {
    if (!t.section) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && tourCollapse(!t.collapsed);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [t.section, t.collapsed]);

  if (!step) return null;

  if (t.collapsed)
    return (
      <div className="tour-mini" role="region" aria-label="Popi, eingeklappt">
        <button className="tour-mini-open" onClick={() => tourCollapse(false)} aria-label="Popi wieder aufklappen">
          <Mascot size={48} />
          <span>Popi</span>
        </button>
        <button className="tour-skip" onClick={skipAll}>
          Überspringen
        </button>
      </div>
    );

  const last = t.idx === steps.length - 1;
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const hole = box && { top: box.top - PAD, left: box.left - PAD, width: box.width + 2 * PAD, height: box.height + 2 * PAD };
  const waiting = !!step.target && !stable && !gaveUp; // Popi wartet, bis das Ziel an seinem Platz ist

  // Popi und Sprechblase direkt am Ziel: darunter, sonst darüber; passt beides nicht, unten am Rand.
  const GAP = 14;
  const EDGE = 12;
  let place: { top: number } | { bottom: number } = { bottom: 20 };
  if (hole && stable) {
    const below = vh - (hole.top + hole.height) - GAP - EDGE;
    const above = hole.top - GAP - EDGE;
    if (below >= h) place = { top: hole.top + hole.height + GAP };
    else if (above >= h) place = { top: hole.top - GAP - h };
  }

  return (
    <div className="tour-layer" role="region" aria-label="Popi erklärt">
      {hole ? (
        <>
          <div className="tour-dim" style={{ top: 0, left: 0, right: 0, height: Math.max(0, hole.top) }} />
          <div className="tour-dim" style={{ top: hole.top + hole.height, left: 0, right: 0, bottom: 0 }} />
          <div className="tour-dim" style={{ top: hole.top, left: 0, width: Math.max(0, hole.left), height: hole.height }} />
          <div className="tour-dim" style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }} />
          <div className="tour-hole" style={{ top: hole.top, left: hole.left, width: Math.min(hole.width, vw), height: hole.height }} />
        </>
      ) : (
        <div className="tour-dim is-full" style={{ inset: 0 }} />
      )}
      {!waiting && (
      <section className="tour-popi" ref={group} style={place} key={stepKey} aria-live="polite">
        <span className="tour-popi-wrap">
          <Mascot size={96} mood={step.mood} />
          <i className="tour-bit b1" />
          <i className="tour-bit b2" />
        </span>
        <div className="tour-bubble">
          <button className="icon-btn tour-fold" onClick={() => tourCollapse(true)} aria-label="Popi einklappen">
            <Icon name="chevron" size={20} style={{ transform: 'rotate(90deg)' }} />
          </button>
          <p className="tour-say">{step.text}</p>
          <div className="tour-actions">
            <button className="tour-skip" onClick={skipAll}>
              Überspringen
            </button>
            {!step.noNext && (
              <button className="btn btn-primary" onClick={tourNext}>
                {last ? 'Verstanden' : 'Weiter'}
              </button>
            )}
          </div>
        </div>
      </section>
      )}
    </div>
  );
}
