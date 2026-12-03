import { useState } from 'react';
import { finishOnboarding, startDemo, useStore } from '../data/store';
import { Mark, Icon } from '../components/Icon';
import { Legal, type LegalPage } from './Legal';
import { Sheet } from '../components/ui';
import { getPosition } from '../lib/location';
import { SignupWizard } from './signup/SignupWizard';
import { Login } from './Login';
import { AUTH_CONFIGURED } from '../lib/supabase';
import { INTRO_POINTS } from './signup/points';
import { peekInvite } from '../lib/invite';

export function Welcome() {
  const [mode, setMode] = useState<'start' | 'register' | 'login' | 'profile'>(() => {
    try {
      return sessionStorage.getItem('popstop:signup') ? 'register' : 'start';
    } catch {
      return 'start';
    }
  });
  const [legal, setLegal] = useState<LegalPage | null>(null);
  const [resumeEmail, setResumeEmail] = useState('');
  if (mode === 'register') return <SignupWizard onCancel={() => setMode('start')} />;
  if (mode === 'profile') return <SignupWizard resume={{ email: resumeEmail }} onCancel={() => setMode('start')} />;
  if (mode === 'login')
    return (
      <Login
        onCancel={() => setMode('start')}
        onNeedsProfile={(email) => {
          setResumeEmail(email);
          setMode('profile');
        }}
      />
    );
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
        {AUTH_CONFIGURED && (
          <button className="btn btn-secondary" onClick={() => setMode('login')}>
            Anmelden
          </button>
        )}
        <button className="btn btn-quiet" onClick={startDemo}>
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
        <span className="muted" aria-label="Version">
          Version {__BUILD__}
        </span>
      </footer>
      <Sheet open={!!legal} onClose={() => setLegal(null)} title="Rechtliches">
        {legal && <Legal page={legal} />}
      </Sheet>
    </main>
  );
}

/** Schritt 5 von 5 nach dem Anlegen des Kontos (und Einführung im Demo-Modus): kurze Erklärung und Standort. */
export function Onboarding() {
  const account = useStore((st) => st.account);
  const demo = useStore((st) => st.demo);
  const [busy, setBusy] = useState(false);
  let total = 5;
  try {
    total = Number(sessionStorage.getItem('popstop:steps')) || 5;
  } catch {
    /* ignore */
  }
  const allow = async () => {
    setBusy(true);
    try {
      await getPosition(10_000);
    } catch {
      /* Ablehnen ist erlaubt; dann gibt es eben keinen Plopp */
    }
    setBusy(false);
    finishOnboarding();
  };
  return (
    <div className="wizard">
      <header className="wizard-top">
        <span className="icon-btn" aria-hidden="true" />
        <div className="wizard-progress">
          <div className="phases" aria-hidden="true">
            {Array.from({ length: demo ? 1 : total }, (_, i) => i).map((i) => (
              <span key={i} className="phase">
                <span style={{ width: '100%' }} />
              </span>
            ))}
          </div>
          <span className="t-caption muted">{demo ? "Los geht's" : `Schritt ${total} von ${total} · Los geht's`}</span>
        </div>
        <span className="icon-btn" aria-hidden="true" />
      </header>
      <div className="wizard-step">
        <div className="wizard-body">
          <div className="stack-6">
            <div className="stack-3">
              <h1 className="t-title-1">Willkommen, @{account?.username}!</h1>
              <p className="t-body muted">So funktioniert Popstop. Ohne Standort gibt es keinen Plopp, erlaube ihn „beim Verwenden der App“.</p>
            </div>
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
          </div>
        </div>
        <div className="wizard-actions">
          <button className="btn btn-primary btn-lg" disabled={busy} onClick={allow}>
            {busy ? 'Einen Moment …' : 'Standort erlauben'}
          </button>
          <button className="btn btn-quiet" onClick={finishOnboarding} disabled={busy}>
            Später
          </button>
        </div>
      </div>
    </div>
  );
}
