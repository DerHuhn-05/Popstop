// Anmelden mit E-Mail und Passwort, Passwort vergessen (Code per E-Mail, dann neues Passwort).
// Gibt es das Anmeldekonto, aber noch kein Popstop-Profil (Konto aus einer anderen App im selben Projekt), geht es zum Profil anlegen.
import { useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { passwordError, emailError } from '../domain/account';
import { requestPasswordReset, resetPasswordWithCode, signIn } from '../lib/auth';
import { adoptSession } from '../lib/session';

type Mode = 'login' | 'forgot' | 'reset';

export function Login({ onCancel, onNeedsProfile }: { onCancel: () => void; onNeedsProfile: (email: string) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [info, setInfo] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  /** Nach Anmelden oder Zurücksetzen: Profil laden. Bei Erfolg zeigt die App von selbst die Startseite. */
  const finish = async () => {
    const r = await adoptSession();
    if (r.kind === 'needs_profile') return onNeedsProfile(r.email || email);
    if (r.kind === 'error') return setError(r.failure.message);
    if (r.kind === 'signed_out') return setError('Das hat nicht geklappt. Versuch es noch mal.');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setInfo(undefined);
    const mailErr = emailError(email);
    if (mailErr) return setError(mailErr);
    setBusy(true);
    try {
      if (mode === 'login') {
        if (!password) return setError('Bitte gib dein Passwort ein.');
        const r = await signIn(email, password);
        if (!r.ok) return setError(r.message);
        await finish();
      } else if (mode === 'forgot') {
        const r = await requestPasswordReset(email);
        if (!r.ok) return setError(r.message);
        setInfo(`Wir haben einen Code an ${email.trim()} geschickt, falls es dort ein Konto gibt.`);
        setMode('reset');
      } else {
        const pwErr = passwordError(password, email);
        if (pwErr) return setError(pwErr);
        if (code.trim().length < 6) return setError('Gib den Code aus der E-Mail ein.');
        const r = await resetPasswordWithCode(email, code, password);
        if (!r.ok) return setError(r.message);
        await finish();
      }
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'login' ? 'Anmelden' : mode === 'forgot' ? 'Passwort vergessen' : 'Neues Passwort';
  return (
    <div className="wizard">
      <header className="wizard-top">
        <button type="button" className="icon-btn" onClick={mode === 'login' ? onCancel : () => setMode('login')} aria-label="Zurück">
          <Icon name="back" />
        </button>
        <div className="wizard-progress" />
        <span className="icon-btn" aria-hidden="true" />
      </header>
      <form className="wizard-step" noValidate onSubmit={submit}>
        <div className="wizard-body">
          <div className="stack-6">
            <h1 className="t-title-1">{title}</h1>
            {mode === 'forgot' && <p className="t-body muted">Wir schicken dir einen Code, mit dem du ein neues Passwort setzt.</p>}
            {info && <p className="t-subhead" role="status">{info}</p>}
            <label className="field">
              <span className="t-headline">E-Mail-Adresse</span>
              <input className="input input-lg" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {mode === 'reset' && (
              <label className="field">
                <span className="t-headline">Code aus der E-Mail</span>
                <input className="input input-lg code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              </label>
            )}
            {mode !== 'forgot' && (
              <label className="field">
                <span className="t-headline">{mode === 'reset' ? 'Neues Passwort' : 'Passwort'}</span>
                <div className="input-with-btn">
                  <input className="input input-lg" type={showPw ? 'text' : 'password'} autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" className="link" onClick={() => setShowPw(!showPw)} aria-pressed={showPw}>
                    {showPw ? 'Verbergen' : 'Zeigen'}
                  </button>
                </div>
              </label>
            )}
            {error && (
              <p className="t-subhead danger" role="alert">
                {error}
              </p>
            )}
            {mode === 'login' && (
              <button type="button" className="link" onClick={() => { setMode('forgot'); setError(undefined); }}>
                Passwort vergessen?
              </button>
            )}
          </div>
        </div>
        <div className="wizard-actions">
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {busy ? 'Einen Moment …' : mode === 'login' ? 'Anmelden' : mode === 'forgot' ? 'Code schicken' : 'Passwort ändern'}
          </button>
        </div>
      </form>
    </div>
  );
}
