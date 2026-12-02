import { useState } from 'react';
import { finishOnboarding, startDemo } from '../data/store';
import { Mark, Icon } from '../components/Icon';
import { Legal, type LegalPage } from './Legal';
import { Sheet } from '../components/ui';
import { getPosition } from '../lib/location';
import { SignupWizard } from './signup/SignupWizard';
import { INTRO_POINTS } from './signup/points';
import { peekInvite } from '../lib/invite';

export function Welcome() {
  const [mode, setMode] = useState<'start' | 'register'>(() => {
    try {
      return sessionStorage.getItem('popstop:signup') ? 'register' : 'start';
    } catch {
      return 'start';
    }
  });
  const [legal, setLegal] = useState<LegalPage | null>(null);
  if (mode === 'register') return <SignupWizard onCancel={() => setMode('start')} />;
  return (
    <main className="welcome">
      <div className="welcome-art" aria-hidden="true">
        <Mark size={120} color="var(--ink)" />
      </div>
      <h1 className="wordmark-xl">Popstop</h1>
      <p className="t-body muted">Popcorn sammeln, überall auf der Welt.</p>
      {peekInvite() && (
        <p className="invite-banner t-subhead" role="status">
          <strong>@{peekInvite()}</strong> hat dich zu Popstop eingeladen. Leg ein Konto an, dann kannst du die Anfrage schicken.
        </p>
      )}
      <div className="stack-3 welcome-actions">
        <button className="btn btn-primary btn-lg" onClick={() => setMode('register')}>
          Konto anlegen
        </button>
        <button className="btn btn-secondary" onClick={startDemo}>
          Demo ohne Konto ausprobieren
        </button>
      </div>
      <footer className="welcome-foot t-footnote">
        <button className="link muted" onClick={() => setLegal('imprint')}>
          Impressum
        </button>
        <button className="link muted" onClick={() => setLegal('privacy-policy')}>
          Datenschutz
        </button>
      </footer>
      <Sheet open={!!legal} onClose={() => setLegal(null)} title="Rechtliches">
        {legal && <Legal page={legal} />}
      </Sheet>
    </main>
  );
}

/** Kurze Einführung für den Demo-Modus (beim Konto anlegen steckt sie im Wizard). */
export function Onboarding() {
  const [step, setStep] = useState<'points' | 'location'>('points');
  const [busy, setBusy] = useState(false);
  if (step === 'points')
    return (
      <main className="welcome">
        <h1 className="t-large-title">So funktioniert Popstop</h1>
        <ul className="points">
          {INTRO_POINTS.map((p) => (
            <li key={p.title}>
              <span className="point-icon">
                <Icon name={p.icon} size={28} />
              </span>
              <span>
                <span className="t-headline block">{p.title}</span>
                <span className="t-subhead muted">{p.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <button className="btn btn-primary btn-lg welcome-actions" onClick={() => setStep('location')}>
          Weiter
        </button>
      </main>
    );
  return (
    <main className="welcome">
      <div className="welcome-art" aria-hidden="true">
        <Icon name="pin" size={80} />
      </div>
      <h1 className="t-title-1">Wo isst du Popcorn?</h1>
      <p className="t-body muted">Ohne Standort gibt es keinen Check-in. Erlaube ihn „beim Verwenden der App“.</p>
      <div className="stack-3 welcome-actions">
        <button
          className="btn btn-primary btn-lg"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await getPosition(10_000);
            } catch {
              /* Ablehnen ist erlaubt; dann gibt es eben keinen Check-in */
            }
            setBusy(false);
            finishOnboarding();
          }}
        >
          {busy ? 'Einen Moment …' : 'Standort erlauben'}
        </button>
        <button className="btn btn-quiet" onClick={finishOnboarding}>
          Später
        </button>
      </div>
    </main>
  );
}
