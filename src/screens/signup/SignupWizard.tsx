// Konto anlegen als Wizard: eine Frage pro Bildschirm, Fortschritt oben, „Weiter“ unten.
// Ablauf: Zugang → Profil → Bestätigen → Los geht's. Das Konto entsteht erst am Ende.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { register, takenUsernames } from '../../data/store';
import {
  birthError, CODE_LENGTH, PASSWORD_MIN, emailError, MIN_AGE, nameError, newCode, normalizeUsername, passwordChecks, passwordError,
  RESEND_SECONDS, RESERVED_USERNAMES, USERNAME_MAX, usernameError,
} from '../../domain/account';
import { Icon, Mark } from '../../components/Icon';
import { Sheet } from '../../components/ui';
import { Legal, type LegalPage } from '../Legal';
import { getPosition } from '../../lib/location';
import { squareAvatar } from '../../lib/image';
import { INTRO_POINTS } from './points';

export type Draft = {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  birth: string;
  city: string;
  avatar?: string;
  consentAge: boolean;
  consentPrivacy: boolean;
  consentTerms: boolean;
};

const EMPTY: Draft = {
  email: '', username: '', firstName: '', lastName: '', birth: '', city: '',
  consentAge: false, consentPrivacy: false, consentTerms: false,
};

type StepId = 'email' | 'password' | 'username' | 'name' | 'birth' | 'city' | 'photo' | 'consent' | 'code' | 'intro' | 'location' | 'done';
type Phase = 'Zugang' | 'Profil' | 'Bestätigen' | "Los geht's";

const STEPS: { id: StepId; phase: Phase }[] = [
  { id: 'email', phase: 'Zugang' },
  { id: 'password', phase: 'Zugang' },
  { id: 'username', phase: 'Profil' },
  { id: 'name', phase: 'Profil' },
  { id: 'birth', phase: 'Profil' },
  { id: 'city', phase: 'Profil' },
  { id: 'photo', phase: 'Profil' },
  { id: 'consent', phase: 'Bestätigen' },
  { id: 'code', phase: 'Bestätigen' },
  { id: 'intro', phase: "Los geht's" },
  { id: 'location', phase: "Los geht's" },
  { id: 'done', phase: "Los geht's" },
];
const PHASES: Phase[] = ['Zugang', 'Profil', 'Bestätigen', "Los geht's"];
const idx = (id: StepId) => STEPS.findIndex((s) => s.id === id);

// Entwurf übersteht ein Neuladen (ohne Passwort und Code).
const DRAFT_KEY = 'popstop:signup';
function loadDraft(): { draft: Draft; step: number } {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw) {
      const v = JSON.parse(raw);
      // Ohne Passwort zurück zum Passwort-Schritt; den Code gibt es nach dem Neuladen nicht mehr.
      const step = Math.min(v.step ?? 0, idx('password'));
      return { draft: { ...EMPTY, ...v.draft }, step };
    }
  } catch {
    /* ignore */
  }
  return { draft: EMPTY, step: 0 };
}
function saveDraft(draft: Draft, step: number) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ draft, step }));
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

export function SignupWizard({ onCancel }: { onCancel: () => void }) {
  const initial = useMemo(loadDraft, []);
  const [draft, setDraft] = useState<Draft>(initial.draft);
  const [step, setStep] = useState(initial.step);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [code, setCode] = useState<{ value: string; sentAt: number } | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | undefined>();
  const [touched, setTouched] = useState(false);
  const [uname, setUname] = useState<UsernameState>({ status: 'idle', for: '' });
  const [legal, setLegal] = useState<LegalPage | null>(null);
  const [busy, setBusy] = useState(false);
  // Aus der Zusammenfassung heraus bearbeiten: danach direkt zurück zur Zusammenfassung.
  const [editing, setEditing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const headRef = useRef<HTMLHeadingElement>(null);

  const id = STEPS[step].id;
  const phase = STEPS[step].phase;
  const up = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  useEffect(() => saveDraft(draft, step), [draft, step]);
  useEffect(() => {
    setTouched(false);
    // Fokus auf die Überschrift, wenn der Schritt kein Eingabefeld hat (Screenreader hören den neuen Schritt).
    if (!document.activeElement || document.activeElement === document.body || !(document.activeElement instanceof HTMLInputElement)) {
      headRef.current?.focus();
    }
  }, [step]);
  useEffect(() => {
    if (id !== 'code') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [id]);

  // Benutzername live prüfen (kurz verzögert, wie eine Server-Abfrage).
  useEffect(() => {
    const u = normalizeUsername(draft.username);
    if (!u) return setUname({ status: 'idle', for: '' });
    const err = usernameError(u);
    if (err) return setUname({ status: 'invalid', for: u, msg: err });
    setUname({ status: 'checking', for: u });
    const t = setTimeout(() => {
      const taken = [...RESERVED_USERNAMES, ...takenUsernames()].includes(u);
      setUname({ status: taken ? 'taken' : 'free', for: u, msg: taken ? `@${u} ist schon vergeben.` : undefined });
    }, 400);
    return () => clearTimeout(t);
  }, [draft.username]);

  const error: string | undefined = (() => {
    switch (id) {
      case 'email': return emailError(draft.email);
      case 'password': return passwordError(password, draft.email);
      case 'username':
        if (uname.status === 'checking' || uname.for !== normalizeUsername(draft.username)) return 'Einen Moment, wir prüfen den Namen.';
        return uname.status === 'free' ? undefined : uname.msg ?? usernameError(draft.username);
      case 'name': return nameError(draft.firstName, 'Vornamen') ?? (draft.lastName.length > 50 ? 'Höchstens 50 Zeichen.' : undefined);
      case 'birth': return birthError(draft.birth);
      case 'city': return draft.city.trim() ? undefined : 'Bitte gib deine Stadt ein.';
      case 'consent':
        return draft.consentAge && draft.consentPrivacy && draft.consentTerms ? undefined : 'Bitte bestätige alle drei Punkte.';
      case 'code': return codeInput.length === CODE_LENGTH ? undefined : `Gib die ${CODE_LENGTH} Ziffern aus der E-Mail ein.`;
      default: return undefined;
    }
  })();

  const go = (to: number) => {
    setDir(to > step ? 'fwd' : 'back');
    setStep(to);
  };

  const sendCode = () => {
    // Mit Backend: supabase.auth.signUp() verschickt den Code, verifyOtp() prüft ihn.
    setCode({ value: newCode(), sentAt: Date.now() });
    setCodeInput('');
    setCodeError(undefined);
    setNow(Date.now());
  };

  const finish = () => {
    register(
      {
        username: normalizeUsername(draft.username),
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        city: draft.city.trim(),
        avatar: draft.avatar,
        email: draft.email.trim().toLowerCase(),
        birthDate: draft.birth,
      },
      { onboarded: true },
    );
    clearDraft();
  };

  const next = async () => {
    setTouched(true);
    if (error) return;
    if (editing && step < idx('consent')) {
      setEditing(false);
      // Neue E-Mail ohne Passwort? Dann zuerst das Passwort.
      if (!password) return go(idx('password'));
      return go(idx('consent'));
    }
    if (id === 'consent') {
      sendCode();
      return go(step + 1);
    }
    if (id === 'code') {
      if (codeInput !== code?.value) {
        setCodeError('Der Code stimmt nicht. Prüf die E-Mail oder fordere einen neuen an.');
        return;
      }
      return go(step + 1);
    }
    if (id === 'location') {
      setBusy(true);
      try {
        await getPosition(10_000);
      } catch {
        /* Ablehnen ist erlaubt; dann gibt es eben keinen Check-in */
      }
      setBusy(false);
      return go(step + 1);
    }
    if (id === 'done') return finish();
    go(step + 1);
  };

  const back = () => {
    if (step === 0) {
      const dirty = Object.entries(draft).some(([k, v]) => v !== EMPTY[k as keyof Draft]);
      if (!dirty || confirm('Registrierung abbrechen? Deine Angaben gehen verloren.')) {
        clearDraft();
        onCancel();
      }
      return;
    }
    if (editing) {
      setEditing(false);
      return go(idx('consent'));
    }
    // Nach der Bestätigung per Code gibt es kein Zurück in die Formularschritte (siehe canGoBack).
    if (id === 'code') return go(idx('consent'));
    go(step - 1);
  };

  const canGoBack = id !== 'intro';
  const resendIn = code ? Math.max(0, RESEND_SECONDS - Math.floor((now - code.sentAt) / 1000)) : 0;
  const showError = touched && error;

  const primaryLabel: Record<StepId, string> = editing && step < idx('consent') ? Object.fromEntries(STEPS.map((x) => [x.id, 'Übernehmen'])) as Record<StepId, string> : {
    email: editing ? 'Übernehmen' : 'Weiter', password: 'Weiter', username: 'Weiter', name: 'Weiter', birth: 'Weiter', city: 'Weiter',
    photo: draft.avatar ? 'Weiter' : 'Ohne Foto weiter', consent: 'Konto anlegen', code: 'Bestätigen',
    intro: 'Weiter', location: busy ? 'Einen Moment …' : 'Standort erlauben', done: "Los geht's",
  };

  return (
    <div className="wizard">
      <header className="wizard-top">
        {canGoBack ? (
          <button type="button" className="icon-btn" onClick={back} aria-label={step === 0 ? 'Abbrechen' : 'Zurück'}>
            <Icon name={step === 0 ? 'close' : 'back'} />
          </button>
        ) : (
          <span className="icon-btn" aria-hidden="true" />
        )}
        <div className="wizard-progress">
          <div className="phases" aria-hidden="true">
            {PHASES.map((p) => {
              const steps = STEPS.filter((s) => s.phase === p);
              const doneCount = steps.filter((s) => idx(s.id) < step).length + (phase === p ? 0.5 : 0);
              return (
                <span key={p} className={`phase${phase === p ? ' is-current' : ''}`}>
                  <span style={{ width: `${Math.min(100, (doneCount / steps.length) * 100)}%` }} />
                </span>
              );
            })}
          </div>
          <span className="t-caption muted" aria-live="polite">
            Schritt {step + 1} von {STEPS.length} · {phase}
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
          {id === 'email' && (
            <Step headRef={headRef} title="Wie lautet deine E-Mail-Adresse?" sub="Dorthin schicken wir dir gleich einen Code zum Bestätigen.">
              <Field label="E-Mail-Adresse" error={showError ? error : undefined}>
                <input
                  className="input input-lg" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoFocus
                  value={draft.email} onChange={(e) => up({ email: e.target.value })} aria-invalid={!!showError}
                />
              </Field>
            </Step>
          )}

          {id === 'password' && (
            <Step headRef={headRef} title="Leg ein Passwort fest" sub={`Damit meldest du dich an. Mindestens ${PASSWORD_MIN} Zeichen.`}>
              <Field label="Passwort" error={showError ? error : undefined}>
                <div className="input-with-btn">
                  <input
                    className="input input-lg" type={showPw ? 'text' : 'password'} autoComplete="new-password" autoFocus
                    value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!showError} aria-describedby="pw-checks"
                  />
                  <button type="button" className="link" onClick={() => setShowPw(!showPw)} aria-pressed={showPw}>
                    {showPw ? 'Verbergen' : 'Zeigen'}
                  </button>
                </div>
              </Field>
              <ul className="checks" id="pw-checks">
                {passwordChecks(password, draft.email).map((c) => (
                  <li key={c.id} className={c.ok ? 'is-ok' : ''}>
                    <CheckMark ok={c.ok} />
                    <span className={c.required ? 't-subhead' : 't-subhead muted'}>{c.label}</span>
                  </li>
                ))}
              </ul>
            </Step>
          )}

          {id === 'username' && (
            <Step headRef={headRef} title="Wähl deinen Benutzernamen" sub="So finden dich Freunde. Alle sehen ihn, auch ohne Freundschaft.">
              <Field label="Benutzername" error={touched && uname.status !== 'free' && uname.status !== 'checking' ? error : undefined}>
                <div className="input-prefix">
                  <span aria-hidden="true">@</span>
                  <input
                    className="input input-lg" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus
                    maxLength={USERNAME_MAX + 1} value={draft.username} onChange={(e) => up({ username: e.target.value.replace(/\s/g, '') })}
                    aria-invalid={uname.status === 'taken' || (touched && uname.status === 'invalid')} aria-describedby="uname-status"
                  />
                </div>
              </Field>
              <p id="uname-status" className="t-subhead uname-status" aria-live="polite">
                {uname.status === 'checking' && <span className="muted">Prüfe @{uname.for} …</span>}
                {uname.status === 'free' && (
                  <span className="success">
                    <CheckMark ok /> @{uname.for} ist frei.
                  </span>
                )}
                {uname.status === 'taken' && <span className="danger">{uname.msg}</span>}
                {uname.status === 'invalid' && !touched && <span className="muted">{uname.msg}</span>}
                {uname.status === 'idle' && <span className="muted">3 bis 24 Zeichen: Kleinbuchstaben, Ziffern, Punkt, Unterstrich.</span>}
              </p>
            </Step>
          )}

          {id === 'name' && (
            <Step headRef={headRef} title="Wie heißt du?" sub="Deinen Namen sehen nur Freunde.">
              <Field label="Vorname" error={showError ? error : undefined}>
                <input className="input input-lg" autoComplete="given-name" autoFocus value={draft.firstName} onChange={(e) => up({ firstName: e.target.value })} aria-invalid={!!showError} />
              </Field>
              <Field label="Nachname (optional)">
                <input className="input input-lg" autoComplete="family-name" value={draft.lastName} onChange={(e) => up({ lastName: e.target.value })} />
              </Field>
            </Step>
          )}

          {id === 'birth' && (
            <Step headRef={headRef} title="Wann hast du Geburtstag?" sub={`Popstop ist ab ${MIN_AGE} Jahren. Dein Geburtsdatum sieht niemand.`}>
              <Field label="Geburtsdatum" error={showError ? error : undefined}>
                <input
                  className="input input-lg" type="date" autoComplete="bday" autoFocus
                  max={new Date().toISOString().slice(0, 10)} value={draft.birth} onChange={(e) => up({ birth: e.target.value })} aria-invalid={!!showError}
                />
              </Field>
            </Step>
          )}

          {id === 'city' && (
            <Step headRef={headRef} title="Wo wohnst du?" sub="Deine Stadt sehen nur Freunde. Gesammelt wird trotzdem überall.">
              <Field label="Stadt" error={showError ? error : undefined}>
                <input className="input input-lg" autoComplete="address-level2" autoFocus value={draft.city} onChange={(e) => up({ city: e.target.value })} aria-invalid={!!showError} />
              </Field>
            </Step>
          )}

          {id === 'photo' && (
            <Step headRef={headRef} title="Zeig dich" sub="Ein Profilbild ist freiwillig. Alle sehen es, auch ohne Freundschaft.">
              <div className="avatar-pick">
                <span className="avatar avatar-xxl">
                  {draft.avatar ? <img src={draft.avatar} alt="Dein Profilbild" /> : (draft.firstName || draft.username || '?')[0]?.toUpperCase()}
                </span>
                <label className="btn btn-secondary">
                  <Icon name="camera" size={20} />
                  {draft.avatar ? 'Anderes Foto wählen' : 'Foto hinzufügen'}
                  <input
                    type="file" accept="image/*" hidden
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
                  <button type="button" className="btn btn-quiet" onClick={() => up({ avatar: undefined })}>
                    Foto entfernen
                  </button>
                )}
              </div>
            </Step>
          )}

          {id === 'consent' && (
            <Step headRef={headRef} title="Fast geschafft" sub="Bitte lies und bestätige.">
              <Summary
                draft={draft}
                onEdit={(s) => {
                  setEditing(true);
                  go(idx(s));
                }}
              />
              <div className="stack-3">
                <Consent checked={draft.consentAge} onChange={(v) => up({ consentAge: v })}>
                  Ich bin mindestens {MIN_AGE} Jahre alt.
                </Consent>
                <Consent checked={draft.consentPrivacy} onChange={(v) => up({ consentPrivacy: v })}>
                  Ich habe die{' '}
                  <button type="button" className="link inline" onClick={() => setLegal('privacy-policy')}>
                    Datenschutzerklärung
                  </button>{' '}
                  gelesen.
                </Consent>
                <Consent checked={draft.consentTerms} onChange={(v) => up({ consentTerms: v })}>
                  Ich halte mich an die{' '}
                  <button type="button" className="link inline" onClick={() => setLegal('terms')}>
                    Nutzungsbedingungen und Community-Regeln
                  </button>
                  .
                </Consent>
              </div>
              {showError && <p className="t-footnote danger">{error}</p>}
            </Step>
          )}

          {id === 'code' && (
            <Step headRef={headRef} title="Schau in dein Postfach" sub={`Wir haben einen Code mit ${CODE_LENGTH} Ziffern an ${draft.email.trim()} geschickt.`}>
              <Field label="Bestätigungscode" error={codeError ?? (showError ? error : undefined)}>
                <input
                  className="input input-lg code-input" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={CODE_LENGTH}
                  value={codeInput}
                  onChange={(e) => {
                    setCodeError(undefined);
                    setCodeInput(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
                  }}
                  aria-invalid={!!codeError}
                />
              </Field>
              {code && (
                <p className="demo-box t-footnote">
                  Vorschau ohne Mailversand: Dein Code ist <strong className="t-counter">{code.value}</strong>.
                </p>
              )}
              <div className="code-actions">
                <button type="button" className="link" disabled={resendIn > 0} onClick={sendCode}>
                  {resendIn > 0 ? `Neuen Code in ${resendIn} s` : 'Neuen Code anfordern'}
                </button>
                <button
                  type="button"
                  className="link muted"
                  onClick={() => {
                    setEditing(true);
                    go(idx('email'));
                  }}
                >
                  E-Mail ändern
                </button>
              </div>
            </Step>
          )}

          {id === 'intro' && (
            <Step headRef={headRef} title="So funktioniert Popstop">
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
            </Step>
          )}

          {id === 'location' && (
            <Step headRef={headRef} title="Wo isst du Popcorn?" sub="Ohne Standort gibt es keinen Check-in. Erlaube ihn „beim Verwenden der App“." art={<Icon name="pin" size={64} />}>
              <p className="t-footnote muted">Nach Mitteilungen fragen wir erst nach deinem ersten Check-in.</p>
            </Step>
          )}

          {id === 'done' && (
            <Step headRef={headRef} title={`Willkommen, @${normalizeUsername(draft.username)}!`} sub="Dein Konto steht. Jetzt fehlt nur noch Popcorn." art={<Mark size={72} color="var(--ink)" />} />
          )}
        </div>

        <div className="wizard-actions">
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {primaryLabel[id]}
          </button>
          {id === 'location' && (
            <button type="button" className="btn btn-quiet" onClick={() => go(step + 1)}>
              Später
            </button>
          )}
        </div>
      </form>

      <Sheet open={!!legal} onClose={() => setLegal(null)} title="Rechtliches">
        {legal && <Legal page={legal} />}
      </Sheet>
    </div>
  );
}

function Step({ title, sub, art, children, headRef }: { title: string; sub?: string; art?: ReactNode; children?: ReactNode; headRef: React.RefObject<HTMLHeadingElement> }) {
  return (
    <div className="stack-6">
      {art && (
        <div className="wizard-art" aria-hidden="true">
          {art}
        </div>
      )}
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

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="t-headline">{label}</span>
      {children}
      {error && (
        <span className="t-footnote danger" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

function Consent({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className={`consent${checked ? ' is-checked' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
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

function Summary({ draft, onEdit }: { draft: Draft; onEdit: (s: StepId) => void }) {
  const rows: [string, string, StepId][] = [
    ['E-Mail', draft.email.trim(), 'email'],
    ['Benutzername', '@' + normalizeUsername(draft.username), 'username'],
    ['Name', `${draft.firstName} ${draft.lastName}`.trim(), 'name'],
    ['Geburtsdatum', draft.birth ? new Date(draft.birth + 'T00:00:00').toLocaleDateString('de-DE') : '', 'birth'],
    ['Stadt', draft.city, 'city'],
  ];
  return (
    <ul className="list card">
      {rows.map(([l, v, s]) => (
        <li key={l} className="row">
          <span className="grow">
            <span className="t-footnote muted block">{l}</span>
            <span className="t-body">{v}</span>
          </span>
          <button type="button" className="link" onClick={() => onEdit(s)} aria-label={`${l} ändern`}>
            Ändern
          </button>
        </li>
      ))}
    </ul>
  );
}
