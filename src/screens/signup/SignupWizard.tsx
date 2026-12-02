// Konto anlegen als Wizard in fünf Schritten, mehrere Felder je Schritt, Fortschritt oben, „Weiter“ unten.
//   1 Zugang:      E-Mail, Passwort, Passwort wiederholen
//   2 Profil:      Vor- und Nachname, Stadt
//   3 Bestätigen:  Code aus der E-Mail
//   4 Abschluss:   Benutzername, Profilbild (freiwillig), zwei Zustimmungen, „Konto anlegen“
//   5 Los geht's:  Einführung und Standort (Onboarding in Welcome.tsx)
// Fehler erscheinen für alle Felder eines Schritts zusammen, der Fokus springt zum ersten. Das Konto entsteht erst in Schritt 4.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { register, showOnboarding, takenUsernames } from '../../data/store';
import { createProfile, resendSignupCode, signUpInstant, uploadAvatar, usernameAvailable, verifySignupCode } from '../../lib/auth';
import { adoptSession } from '../../lib/session';
import { AUTH_CONFIGURED } from '../../lib/supabase';
import { CODE_LENGTH, RESEND_SECONDS, RESERVED_USERNAMES, USERNAME_MAX, newCode, normalizeUsername, passwordChecks, usernameError } from '../../domain/account';
import { ACCESS_ORDER, FINISH_ORDER, PROFILE_ORDER, accessErrors, finishErrors, firstInvalid, profileErrors } from '../../domain/signup';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/ui';
import { Legal, type LegalPage } from '../Legal';
import { squareAvatar } from '../../lib/image';

export type Draft = {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  city: string;
  avatar?: string;
  consentPrivacy: boolean;
  consentTerms: boolean;
};

const EMPTY: Draft = {
  email: '', username: '', firstName: '', lastName: '', city: '',
  consentPrivacy: false, consentTerms: false,
};

type StepId = 'access' | 'profile' | 'code' | 'finish';
type Phase = 'Zugang' | 'Profil' | 'Bestätigen' | 'Abschluss';

const STEPS: { id: StepId; phase: Phase }[] = [
  { id: 'access', phase: 'Zugang' },
  { id: 'profile', phase: 'Profil' },
  { id: 'code', phase: 'Bestätigen' },
  { id: 'finish', phase: 'Abschluss' },
];

// Der Entwurf (ohne Passwort und Code) übersteht ein Neuladen. Danach geht es wieder bei Schritt 1 los,
// die Angaben sind schon ausgefüllt, nur das Passwort muss neu eingegeben werden.
const DRAFT_KEY = 'popstop:signup';
function loadDraft(): Draft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw) return { ...EMPTY, ...JSON.parse(raw).draft };
  } catch {
    /* ignore */
  }
  return EMPTY;
}
function saveDraft(draft: Draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ draft }));
  } catch {
    /* ignore */
  }
}
function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

type UsernameState = { status: 'idle' | 'checking' | 'free' | 'taken' | 'invalid'; for: string; msg?: string };

/**
 * `resume`: Es gibt schon ein Anmeldekonto (zum Beispiel aus einer anderen App im selben Projekt), aber noch kein
 * Popstop-Profil. Dann entfallen Zugang und Code, es geht bei „Über dich“ los.
 */
export function SignupWizard({ onCancel, resume }: { onCancel: () => void; resume?: { email: string } }) {
  const [draft, setDraft] = useState<Draft>(() => (resume ? { ...loadDraft(), email: resume.email } : loadDraft()));
  const [step, setStep] = useState(resume ? 1 : 0);
  const [verified, setVerified] = useState(Boolean(resume)); // schon angemeldet
  // Ohne Bestätigungs-Mail (Vorschau, oder das Projekt verlangt keine) gibt es keinen Code-Schritt.
  const [noCode, setNoCode] = useState(!AUTH_CONFIGURED || Boolean(resume));
  const [serverError, setServerError] = useState<string | undefined>();
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [code, setCode] = useState<{ value: string; sentAt: number } | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [attempted, setAttempted] = useState(false);
  const [uname, setUname] = useState<UsernameState>({ status: 'idle', for: '' });
  const [wantNext, setWantNext] = useState(false);
  const [legal, setLegal] = useState<LegalPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const headRef = useRef<HTMLHeadingElement>(null);

  const steps = noCode ? STEPS.filter((x) => x.id !== 'code') : STEPS;
  const total = steps.length + 1; // der letzte Schritt („Los geht's“) ist das Onboarding nach dem Anlegen
  const idx = (sid: StepId) => steps.findIndex((x) => x.id === sid);
  const id = steps[step].id;
  const phase = steps[step].phase;
  const up = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const normalized = normalizeUsername(draft.username);

  useEffect(() => saveDraft(draft), [draft]);
  useEffect(() => {
    try {
      sessionStorage.setItem('popstop:steps', String(total));
    } catch {
      /* ignore */
    }
  }, [total]);
  useEffect(() => {
    setAttempted(false);
    // Hat der Schritt kein Eingabefeld mit Autofokus, hören Screenreader trotzdem den neuen Schritt.
    if (!(document.activeElement instanceof HTMLInputElement)) headRef.current?.focus();
  }, [step]);
  useEffect(() => {
    if (id !== 'code') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [id]);

  // Benutzername live prüfen (kurz verzögert, wie eine Server-Abfrage).
  useEffect(() => {
    if (!normalized) return setUname({ status: 'idle', for: '' });
    const err = usernameError(normalized);
    if (err) return setUname({ status: 'invalid', for: normalized, msg: err });
    setUname({ status: 'checking', for: normalized });
    let stale = false;
    const t = setTimeout(async () => {
      let taken = [...RESERVED_USERNAMES, ...takenUsernames()].includes(normalized);
      if (!taken && AUTH_CONFIGURED && verified) taken = (await usernameAvailable(normalized)) === false; // null (unklar): nicht blockieren
      if (stale) return;
      setUname({ status: taken ? 'taken' : 'free', for: normalized, msg: taken ? `@${normalized} ist schon vergeben.` : undefined });
    }, 400);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [normalized]);

  // Fehler je Feld. Sie erscheinen, sobald man in diesem Schritt einmal „Weiter“ getippt hat.
  const aErr = accessErrors({ email: draft.email, password, repeat });
  const pErr = profileErrors(draft);
  const fErr0 = finishErrors({ username: draft.username, consentPrivacy: draft.consentPrivacy, consentTerms: draft.consentTerms });
  const fErr: typeof fErr0 = { ...fErr0, ...(uname.status === 'taken' && !fErr0.username ? { username: uname.msg } : {}) };
  const show = <K extends string>(errors: Partial<Record<K, string>>, k: K) => (attempted ? errors[k] : undefined);

  const go = (to: number) => {
    setDir(to > step ? 'fwd' : 'back');
    setStep(to);
  };

  const fail = (key: string) => {
    setAttempted(true);
    requestAnimationFrame(() => document.getElementById('f-' + key)?.focus());
  };

  const sendCode = async () => {
    if (AUTH_CONFIGURED) {
      const r = await resendSignupCode(draft.email);
      setCode({ value: '', sentAt: Date.now() });
      setCodeInput('');
      setCodeError(r.ok ? undefined : r.message);
      setNow(Date.now());
      return;
    }
    // Ohne Backend (Vorschau): der Code steht auf dem Bildschirm.
    setCode({ value: newCode(), sentAt: Date.now() });
    setCodeInput('');
    setCodeError(undefined);
    setNow(Date.now());
  };

  const createAccount = async () => {
    if (!AUTH_CONFIGURED) {
      register(
        { username: normalized, firstName: draft.firstName.trim(), lastName: draft.lastName.trim(), city: draft.city.trim(), avatar: draft.avatar, email: draft.email.trim().toLowerCase() },
        { onboarded: false },
      );
      clearDraft();
      return;
    }
    // Echtes Konto: Profil auf dem Server anlegen, Bild hochladen, dann wie nach einer Anmeldung übernehmen.
    const made = await createProfile({ username: normalized, firstName: draft.firstName.trim(), lastName: draft.lastName.trim(), city: draft.city.trim() });
    if (!made.ok) {
      setBusy(false);
      setServerError(made.message);
      if (made.code === 'username_taken') setUname({ status: 'taken', for: normalized, msg: `@${normalized} ist schon vergeben.` });
      return fail('username');
    }
    if (draft.avatar) await uploadAvatar(made.profile.id, draft.avatar); // ohne Bild weiter, wenn das nicht klappt
    const adopted = await adoptSession();
    setBusy(false);
    if (adopted.kind !== 'signed_in') {
      setServerError(adopted.kind === 'error' ? adopted.failure.message : 'Das hat nicht geklappt. Versuch es noch mal.');
      return;
    }
    showOnboarding();
    clearDraft();
  };

  const next = async () => {
    if (id === 'access') {
      const bad = firstInvalid(aErr, ACCESS_ORDER);
      if (bad) return fail(bad);
      if (AUTH_CONFIGURED) {
        setBusy(true);
        setServerError(undefined);
        const r = await signUpInstant(draft.email, password);
        setBusy(false);
        if (!r.ok) {
          setServerError(r.message);
          return fail('email');
        }
        setVerified(r.verified);
        setNoCode(r.verified); // das Projekt verlangt keine Bestätigung: kein Code-Schritt
      }
      return go(step + 1);
    }
    if (id === 'profile') {
      const bad = firstInvalid(pErr, PROFILE_ORDER);
      if (bad) return fail(bad);
      if (noCode) return go(idx('finish'));
      setCode({ value: '', sentAt: Date.now() }); // signUp() hat den Code schon verschickt
      return go(step + 1);
    }
    if (id === 'code') {
      if (codeInput.length !== CODE_LENGTH) {
        setCodeError(`Gib die ${CODE_LENGTH} Ziffern aus der E-Mail ein.`);
        return document.getElementById('f-code')?.focus();
      }
      if (AUTH_CONFIGURED) {
        setBusy(true);
        const r = await verifySignupCode(draft.email, codeInput);
        setBusy(false);
        if (!r.ok) {
          setCodeError(r.message);
          return document.getElementById('f-code')?.focus();
        }
        setVerified(true);
        return go(step + 1);
      }
      if (codeInput !== code?.value) {
        setCodeError('Der Code stimmt nicht. Prüf die E-Mail oder fordere einen neuen an.');
        return document.getElementById('f-code')?.focus();
      }
      return go(step + 1);
    }
    // Abschluss: Name noch in Prüfung? Kurz warten und dann von selbst weiter.
    const bad = firstInvalid(fErr, FINISH_ORDER);
    if (bad) return fail(bad === 'consent' ? 'consent' : bad);
    if (uname.status === 'checking' || uname.for !== normalized) return setWantNext(true);
    setBusy(true);
    setServerError(undefined);
    await createAccount();
  };

  // Hat man „Weiter“ getippt, während der Name noch geprüft wurde: sobald das Ergebnis da ist, weiter.
  useEffect(() => {
    if (!wantNext || uname.status === 'checking' || uname.for !== normalized) return;
    setWantNext(false);
    next();
  });

  const back = () => {
    if (step === 0 || (resume && step === 1)) {
      const dirty = Object.entries(draft).some(([k, v]) => v !== EMPTY[k as keyof Draft]);
      if (!dirty || confirm('Registrierung abbrechen? Deine Angaben gehen verloren.')) {
        clearDraft();
        onCancel();
      }
      return;
    }
    go(id === 'finish' && verified && !noCode ? idx('profile') : step - 1); // der Code ist schon bestätigt
  };

  const resendIn = code ? Math.max(0, RESEND_SECONDS - Math.floor((now - code.sentAt) / 1000)) : 0;

  const primaryLabel: Record<StepId, string> = {
    access: 'Weiter',
    profile: 'Weiter',
    code: 'Bestätigen',
    finish: wantNext || busy ? 'Einen Moment …' : 'Konto anlegen',
  };

  return (
    <div className="wizard">
      <header className="wizard-top">
        <button type="button" className="icon-btn" onClick={back} aria-label={step === 0 || (resume && step === 1) ? 'Abbrechen' : 'Zurück'}>
          <Icon name={step === 0 || (resume && step === 1) ? 'close' : 'back'} />
        </button>
        <div className="wizard-progress">
          <div className="phases" aria-hidden="true">
            {Array.from({ length: total }, (_, i) => i).map((i) => (
              <span key={i} className={`phase${i === step ? ' is-current' : ''}`}>
                <span style={{ width: i <= step ? '100%' : '0%' }} />
              </span>
            ))}
          </div>
          <span className="t-caption muted" aria-live="polite">
            Schritt {step + 1} von {total} · {phase}
          </span>
        </div>
        <span className="icon-btn" aria-hidden="true" />
      </header>

      <form
        className={`wizard-step step-${dir}`}
        key={id}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        <div className="wizard-body">
          {id === 'access' && (
            <Step headRef={headRef} title="Dein Zugang">
              <Field id="email" label="E-Mail-Adresse" error={show(aErr, 'email') ?? serverError}>
                <input
                  id="f-email" className="input input-lg" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoFocus
                  value={draft.email} onChange={(e) => up({ email: e.target.value })} aria-invalid={!!show(aErr, 'email')} aria-describedby="e-email"
                />
              </Field>

              <Field id="password" label="Passwort" error={show(aErr, 'password')}>
                <div className="input-with-btn">
                  <input
                    id="f-password" className="input input-lg" type={showPw ? 'text' : 'password'} autoComplete="new-password"
                    value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!show(aErr, 'password')} aria-describedby="e-password pw-checks"
                  />
                  <button type="button" className="link" onClick={() => setShowPw(!showPw)} aria-pressed={showPw}>
                    {showPw ? 'Verbergen' : 'Zeigen'}
                  </button>
                </div>
                <ul className="checks" id="pw-checks">
                  {passwordChecks(password, draft.email).map((c) => (
                    <li key={c.id} className={c.ok ? 'is-ok' : ''}>
                      <CheckMark ok={c.ok} />
                      <span className={c.required ? 't-subhead' : 't-subhead muted'}>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </Field>

              <Field id="repeat" label="Passwort wiederholen" error={show(aErr, 'repeat')}>
                <input
                  id="f-repeat" className="input input-lg" type={showPw ? 'text' : 'password'} autoComplete="new-password"
                  value={repeat} onChange={(e) => setRepeat(e.target.value)} aria-invalid={!!show(aErr, 'repeat')} aria-describedby="e-repeat"
                />
              </Field>
            </Step>
          )}

          {id === 'profile' && (
            <Step headRef={headRef} title="Über dich">
              <div className="field-row">
                <Field id="firstName" label="Vorname" error={show(pErr, 'firstName')}>
                  <input
                    id="f-firstName" className="input input-lg" autoComplete="given-name" autoFocus value={draft.firstName}
                    onChange={(e) => up({ firstName: e.target.value })} aria-invalid={!!show(pErr, 'firstName')} aria-describedby="e-firstName"
                  />
                </Field>
                <Field id="lastName" label="Nachname (optional)" error={show(pErr, 'lastName')}>
                  <input
                    id="f-lastName" className="input input-lg" autoComplete="family-name" value={draft.lastName}
                    onChange={(e) => up({ lastName: e.target.value })} aria-invalid={!!show(pErr, 'lastName')} aria-describedby="e-lastName"
                  />
                </Field>
              </div>

              <Field id="city" label="Stadt" error={show(pErr, 'city')}>
                <input
                  id="f-city" className="input input-lg" autoComplete="address-level2" value={draft.city}
                  onChange={(e) => up({ city: e.target.value })} aria-invalid={!!show(pErr, 'city')} aria-describedby="e-city"
                />
              </Field>
            </Step>
          )}

          {id === 'code' && (
            <Step headRef={headRef} title="Schau in dein Postfach" sub={`Wir haben einen Code mit ${CODE_LENGTH} Ziffern an ${draft.email.trim()} geschickt.`}>
              <Field id="code" label="Bestätigungscode" error={codeError}>
                <input
                  id="f-code" className="input input-lg code-input" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={CODE_LENGTH}
                  value={codeInput}
                  onChange={(e) => {
                    setCodeError(undefined);
                    setCodeInput(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
                  }}
                  aria-invalid={!!codeError} aria-describedby="e-code"
                />
              </Field>
              {code && !AUTH_CONFIGURED && (
                <p className="demo-box t-footnote">
                  Vorschau ohne Mailversand: Dein Code ist <strong className="t-counter">{code.value}</strong>.
                </p>
              )}
              <div className="code-actions">
                <button type="button" className="link" disabled={resendIn > 0} onClick={sendCode}>
                  {resendIn > 0 ? `Neuen Code in ${resendIn} s` : 'Neuen Code anfordern'}
                </button>
                <button type="button" className="link muted" onClick={() => go(idx('access'))}>
                  E-Mail ändern
                </button>
              </div>
            </Step>
          )}

          {id === 'finish' && (
            <Step headRef={headRef} title="Fast geschafft!">
              <Field id="username" label="Benutzername" error={show(fErr, 'username') && uname.status !== 'invalid' ? show(fErr, 'username') : undefined}>
                <div className="input-prefix">
                  <span aria-hidden="true">@</span>
                  <input
                    id="f-username" className="input input-lg" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus
                    maxLength={USERNAME_MAX + 1} value={draft.username} onChange={(e) => up({ username: e.target.value.replace(/\s/g, '') })}
                    aria-invalid={uname.status === 'taken' || (attempted && uname.status === 'invalid')} aria-describedby="uname-status"
                  />
                </div>
                <p id="uname-status" className="t-subhead uname-status" aria-live="polite">
                  {uname.status === 'checking' && <span className="muted">Prüfe @{uname.for} …</span>}
                  {uname.status === 'free' && (
                    <span className="success">
                      <CheckMark ok /> @{uname.for} ist frei.
                    </span>
                  )}
                  {uname.status === 'taken' && <span className="danger">{uname.msg}</span>}
                  {uname.status === 'invalid' && <span className={attempted ? 'danger' : 'muted'}>{uname.msg}</span>}
                </p>
              </Field>

              <div className="field">
                <span className="t-headline" id="l-avatar">Profilbild (freiwillig)</span>
                <div className="avatar-row">
                  <span className="avatar avatar-lg">
                    {draft.avatar ? <img src={draft.avatar} alt="Dein Profilbild" /> : (draft.firstName || draft.username || '?')[0]?.toUpperCase()}
                  </span>
                  <label className="btn btn-secondary btn-sm">
                    <Icon name="camera" size={18} />
                    {draft.avatar ? 'Anderes Foto wählen' : 'Foto hinzufügen'}
                    <input
                      type="file" accept="image/*" hidden aria-labelledby="l-avatar"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          try {
                            up({ avatar: await squareAvatar(f) });
                          } catch {
                            /* nicht lesbares Bild */
                          }
                        }
                      }}
                    />
                  </label>
                  {draft.avatar && (
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => up({ avatar: undefined })}>
                      Entfernen
                    </button>
                  )}
                </div>
              </div>

              <fieldset className="field consent-group" aria-describedby="e-consent">
                <legend className="sr-only">Zustimmungen</legend>
                <Consent id="f-consent" checked={draft.consentPrivacy} onChange={(v) => up({ consentPrivacy: v })}>
                  Ich habe die{' '}
                  <button type="button" className="link inline" onClick={() => setLegal('privacy-policy')}>
                    Datenschutzerklärung
                  </button>{' '}
                  gelesen.
                </Consent>
                <Consent checked={draft.consentTerms} onChange={(v) => up({ consentTerms: v })}>
                  Ich halte mich an die{' '}
                  <button type="button" className="link inline" onClick={() => setLegal('terms')}>
                    Nutzungsbedingungen
                  </button>{' '}
                  und Community-Regeln.
                </Consent>
                {show(fErr, 'consent') && (
                  <span className="t-footnote danger" id="e-consent" role="alert">
                    {show(fErr, 'consent')}
                  </span>
                )}
              </fieldset>
              {serverError && (
                <p className="t-subhead danger" role="alert">
                  {serverError}
                </p>
              )}
            </Step>
          )}
        </div>

        <div className="wizard-actions">
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy || wantNext}>
            {primaryLabel[id]}
          </button>
        </div>
      </form>

      <Sheet open={!!legal} onClose={() => setLegal(null)} title="Rechtliches">
        {legal && <Legal page={legal} />}
      </Sheet>
    </div>
  );
}

function Step({ title, sub, children, headRef }: { title: string; sub?: string; children?: ReactNode; headRef: React.RefObject<HTMLHeadingElement> }) {
  return (
    <div className="stack-6">
      <div className="stack-3">
        <h1 className="t-title-1" tabIndex={-1} ref={headRef}>
          {title}
        </h1>
        {sub && <p className="t-body muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/** Ein Feld mit Beschriftung, Hinweis und Fehler. Das Eingabefeld hat die id „f-<id>“. */
function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="t-headline" htmlFor={`f-${id}`}>
        {label}
      </label>
      {hint && (
        <span className="t-footnote muted field-hint" id={`h-${id}`}>
          {hint}
        </span>
      )}
      {children}
      {error && (
        <span className="t-footnote danger" id={`e-${id}`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

function Consent({ id, checked, onChange, children }: { id?: string; checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className={`consent${checked ? ' is-checked' : ''}`}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="t-subhead">{children}</span>
    </label>
  );
}

function CheckMark({ ok }: { ok: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="checkmark">
      {ok ? (
        <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
      )}
    </svg>
  );
}
