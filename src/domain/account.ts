// Prüfregeln für die Registrierung (aus Tresenschicht übernommen, Mindestalter 16).

export const MIN_AGE = 16;
export const PASSWORD_MIN = 8;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;
export const CODE_LENGTH = 6;
export const RESEND_SECONDS = 30;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-z0-9._]+$/;

/** Namen, die niemand bekommt. */
export const RESERVED_USERNAMES = ['admin', 'popstop', 'support', 'hilfe', 'help', 'root', 'moderator', 'team', 'du'];

export function emailError(v: string): string | undefined {
  if (!v.trim()) return 'Bitte gib deine E-Mail-Adresse ein.';
  if (!EMAIL.test(v.trim())) return 'Diese E-Mail-Adresse sieht nicht richtig aus.';
}

export type PasswordCheck = { id: string; label: string; ok: boolean; required: boolean };

export function passwordChecks(pw: string, email = ''): PasswordCheck[] {
  const local = email.split('@')[0]?.toLowerCase();
  return [
    { id: 'length', label: `Mindestens ${PASSWORD_MIN} Zeichen`, ok: pw.length >= PASSWORD_MIN, required: true },
    { id: 'email', label: 'Nicht deine E-Mail-Adresse', ok: !pw || !local || !pw.toLowerCase().includes(local), required: true },
    { id: 'mix', label: 'Tipp: Zahl oder Sonderzeichen macht es sicherer', ok: /[\d\W_]/.test(pw), required: false },
  ];
}

export function passwordError(pw: string, email = ''): string | undefined {
  const bad = passwordChecks(pw, email).find((c) => c.required && !c.ok);
  return bad && bad.label;
}

/** Benutzername in der Form, in der er gespeichert wird. */
export function normalizeUsername(v: string): string {
  return v.trim().replace(/^@/, '').toLowerCase();
}

export function usernameError(v: string): string | undefined {
  const u = normalizeUsername(v);
  if (u.length < USERNAME_MIN || u.length > USERNAME_MAX) return `${USERNAME_MIN} bis ${USERNAME_MAX} Zeichen.`;
  if (!USERNAME.test(u)) return 'Nur Kleinbuchstaben, Ziffern, Punkt und Unterstrich.';
  if (/^[._]|[._]$/.test(u)) return 'Nicht mit Punkt oder Unterstrich anfangen oder aufhören.';
}

export function nameError(v: string, label: string): string | undefined {
  if (!v.trim()) return `Bitte gib deinen ${label} ein.`;
  if (v.trim().length > 50) return 'Höchstens 50 Zeichen.';
}

export function ageOn(birth: string, now = new Date()): number {
  const b = new Date(birth + 'T00:00:00');
  let a = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a--;
  return a;
}

export function birthError(v: string, now = new Date()): string | undefined {
  if (!v) return 'Bitte gib dein Geburtsdatum ein.';
  const t = new Date(v + 'T00:00:00').getTime();
  if (!Number.isFinite(t) || t > now.getTime()) return 'Dieses Datum geht nicht.';
  const age = ageOn(v, now);
  if (age > 120) return 'Dieses Datum geht nicht.';
  if (age < MIN_AGE) return `Popstop ist ab ${MIN_AGE} Jahren.`;
}

export function newCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** CODE_LENGTH;
  return String(n).padStart(CODE_LENGTH, '0');
}
