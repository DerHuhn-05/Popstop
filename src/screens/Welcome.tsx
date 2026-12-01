import { useState } from 'react';
import { finishOnboarding, register, startDemo } from '../data/store';
import { Mark, Icon } from '../components/Icon';
import { Legal, type LegalPage } from './Legal';
import { Sheet } from '../components/ui';
import { getPosition } from '../lib/location';

export const MIN_AGE = 16;

function ageOn(birth: string, now = new Date()): number {
  const b = new Date(birth);
  let a = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a--;
  return a;
}

export function Welcome() {
  const [mode, setMode] = useState<'start' | 'register'>('start');
  const [legal, setLegal] = useState<LegalPage | null>(null);
  return (
    <main className="welcome">
      <div className="welcome-art" aria-hidden="true">
        <Mark size={120} color="var(--ink)" />
      </div>
      <h1 className="wordmark-xl">Popstop</h1>
      <p className="t-body muted">Popcorn sammeln, überall auf der Welt.</p>
      {mode === 'start' ? (
        <div className="stack-3 welcome-actions">
          <button className="btn btn-primary btn-lg" onClick={() => setMode('register')}>
            Konto anlegen
          </button>
          <button className="btn btn-secondary" onClick={startDemo}>
            Demo ohne Konto ausprobieren
          </button>
        </div>
      ) : (
        <RegisterForm onBack={() => setMode('start')} onLegal={setLegal} />
      )}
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

const USERNAME = /^[a-z0-9._]{3,24}$/;

function RegisterForm({ onBack, onLegal }: { onBack: () => void; onLegal: (p: LegalPage) => void }) {
  const [f, setF] = useState({ username: '', firstName: '', lastName: '', birth: '', city: '' });
  const [ok, setOk] = useState(false);
  const [tried, setTried] = useState(false);
  const errors: Partial<Record<keyof typeof f | 'consent', string>> = {};
  if (!USERNAME.test(f.username)) errors.username = '3 bis 24 Zeichen: Kleinbuchstaben, Ziffern, Punkt oder Unterstrich.';
  if (!f.firstName.trim()) errors.firstName = 'Bitte gib deinen Vornamen ein.';
  if (!f.birth) errors.birth = 'Bitte gib dein Geburtsdatum ein.';
  else if (ageOn(f.birth) < MIN_AGE) errors.birth = `Popstop ist ab ${MIN_AGE} Jahren.`;
  if (!ok) errors.consent = 'Bitte bestätige Alter und Datenschutz.';
  const valid = Object.keys(errors).length === 0;
  const show = (k: keyof typeof errors) => tried && errors[k] && <span className="t-footnote danger">{errors[k]}</span>;
  const field = (k: keyof typeof f, label: string, props: Record<string, unknown> = {}) => (
    <label className="field">
      <span className="t-headline">{label}</span>
      <input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={tried && !!errors[k]} {...props} />
      {show(k)}
    </label>
  );
  return (
    <form
      className="stack-6 register"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (valid) register({ username: f.username, firstName: f.firstName.trim(), lastName: f.lastName.trim(), city: f.city.trim() });
      }}
    >
      {field('username', 'Benutzername', { autoCapitalize: 'none', autoComplete: 'username', placeholder: 'z. B. popfan' })}
      {field('firstName', 'Vorname', { autoComplete: 'given-name' })}
      {field('lastName', 'Nachname', { autoComplete: 'family-name' })}
      {field('birth', 'Geburtsdatum', { type: 'date' })}
      {field('city', 'Stadt', { autoComplete: 'address-level2' })}
      <label className="check-row">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span className="t-subhead">
          Ich bin mindestens {MIN_AGE} Jahre alt und habe die{' '}
          <button type="button" className="link" onClick={() => onLegal('privacy-policy')}>
            Datenschutzerklärung
          </button>{' '}
          gelesen.
        </span>
      </label>
      {show('consent')}
      <p className="t-footnote muted">Vorschau: Das Konto liegt nur auf diesem Gerät. E-Mail, Passwort und Bestätigungscode kommen mit dem Backend.</p>
      <button className="btn btn-primary btn-lg" type="submit">
        Konto anlegen
      </button>
      <button className="btn btn-quiet" type="button" onClick={onBack}>
        Zurück
      </button>
    </form>
  );
}

const POINTS = [
  { icon: 'popcorn', title: 'Einchecken mit einem Tipp', text: 'Beim Öffnen fragt Popstop: Isst du gerade Popcorn? Ein Ja reicht.' },
  { icon: 'clock', title: 'Nur, solange die App offen ist', text: 'Wir fragen den Standort nur beim Check-in ab, nie im Hintergrund.' },
  { icon: 'pin', title: 'Niemand sieht deinen Standort', text: 'Gespeichert werden nur Land, Region und Stadt.' },
] as const;

export function Onboarding() {
  const [step, setStep] = useState<'points' | 'location'>('points');
  const [busy, setBusy] = useState(false);
  if (step === 'points')
    return (
      <main className="welcome">
        <h1 className="t-large-title">So funktioniert Popstop</h1>
        <ul className="points">
          {POINTS.map((p) => (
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
