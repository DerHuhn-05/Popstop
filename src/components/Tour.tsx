// Popi führt durch die App: Sprechblase unten über der Leiste, passender Reiter wird geöffnet, das Gemeinte wird umrandet.
// Einklappen macht daraus ein kleines Popi-Symbol, „Überspringen“ gibt es immer (auch eingeklappt).
import { useEffect } from 'react';
import { Mascot } from './Mascot';
import { Icon } from './Icon';
import { TOUR, endTour, tourCollapse, tourGo, useTour, type TourTab } from '../lib/tour';

export function Tour({ onGoTab }: { onGoTab: (t: TourTab) => void }) {
  const t = useTour();
  const step = TOUR[t.step];

  // Passenden Reiter öffnen (kein Scrollen, die Ziele liegen oben).
  useEffect(() => {
    if (t.active) onGoTab(step.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.active, t.step]);

  // Ziel umranden. Der Reiter wird gerade erst gezeichnet, deshalb ein paar Versuche.
  useEffect(() => {
    if (!t.active || !step.target) return;
    let el: Element | null = null;
    let tries = 0;
    const find = () => {
      el = document.querySelector(`[data-tour="${step.target}"]`);
      if (el) el.classList.add('tour-hl');
      else if (tries++ < 10) timer = window.setTimeout(find, 150);
    };
    let timer = window.setTimeout(find, 80);
    return () => {
      clearTimeout(timer);
      document.querySelectorAll('.tour-hl').forEach((x) => x.classList.remove('tour-hl'));
    };
  }, [t.active, t.step, step.target]);

  useEffect(() => {
    document.body.classList.toggle('tour-open', t.active && !t.collapsed);
    return () => document.body.classList.remove('tour-open');
  }, [t.active, t.collapsed]);

  useEffect(() => {
    if (!t.active) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && tourCollapse(!t.collapsed);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [t.active, t.collapsed]);

  if (!t.active) return null;
  const last = t.step === TOUR.length - 1;

  if (t.collapsed)
    return (
      <div className="tour-mini" role="region" aria-label="Tour mit Popi, eingeklappt">
        <button className="tour-mini-open" onClick={() => tourCollapse(false)} aria-label="Tour wieder aufklappen">
          <Mascot size={44} />
          <span className="t-subhead">Weiter mit Popi</span>
        </button>
        <button className="tour-skip" onClick={() => endTour(false)}>
          Überspringen
        </button>
      </div>
    );

  return (
    <section className="tour" role="region" aria-label="Tour mit Popi" aria-live="polite">
      <div className="tour-bar" aria-hidden="true">
        {TOUR.map((_, i) => (
          <span key={i} className={i <= t.step ? 'is-on' : ''} />
        ))}
      </div>
      <div className="tour-body">
        <Mascot size={72} mood={step.mood} className="tour-popi" key={step.id} />
        <div className="tour-text">
          <p className="t-caption muted">
            Schritt {t.step + 1} von {TOUR.length}
          </p>
          <h2 className="t-headline">{step.title}</h2>
          <p className="t-subhead">{step.text}</p>
        </div>
        <button className="icon-btn tour-fold" onClick={() => tourCollapse(true)} aria-label="Tour einklappen">
          <Icon name="chevron" size={20} style={{ transform: 'rotate(90deg)' }} />
        </button>
      </div>
      <div className="tour-actions">
        <button className="tour-skip" onClick={() => endTour(false)}>
          Überspringen
        </button>
        <span className="grow" />
        {t.step > 0 && (
          <button className="btn btn-quiet btn-sm" onClick={() => tourGo(-1)}>
            Zurück
          </button>
        )}
        <button className="btn btn-primary btn-sm" onClick={() => tourGo(1)}>
          {last ? 'Los geht’s' : 'Weiter'}
        </button>
      </div>
    </section>
  );
}
