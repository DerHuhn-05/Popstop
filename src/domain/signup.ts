import { isDisposableEmail } from './disposable';
// Prüfung der Registrierung, ein Block je Wizard-Schritt: alle Felder eines Schritts werden zusammen geprüft,
// damit man alle Fehler auf einmal sieht. Ob ein Benutzername frei ist, klärt der Wizard (Server) extra.
import { emailError, nameError, passwordError, usernameError } from './account';

// Schritt 1: E-Mail und Passwort (zweimal)
export type AccessValues = { email: string; password: string; repeat: string };
export type AccessKey = 'email' | 'password' | 'repeat';
export const ACCESS_ORDER: AccessKey[] = ['email', 'password', 'repeat'];

// Schritt 2: Name und Stadt
export type ProfileValues = { firstName: string; lastName: string; city: string };
export type ProfileKey = 'firstName' | 'lastName' | 'city';
export const PROFILE_ORDER: ProfileKey[] = ['firstName', 'lastName', 'city'];

// Schritt 4: Benutzername und Zustimmungen
export type FinishValues = { username: string; consentPrivacy: boolean; consentTerms: boolean };
export type FinishKey = 'username' | 'consent';
export const FINISH_ORDER: FinishKey[] = ['username', 'consent'];

const clean = <K extends string>(e: Partial<Record<K, string | undefined>>) =>
  Object.fromEntries(Object.entries(e).filter(([, m]) => m)) as Partial<Record<K, string>>;

export function accessErrors(v: AccessValues): Partial<Record<AccessKey, string>> {
  return clean<AccessKey>({
    email: emailError(v.email) ?? (isDisposableEmail(v.email) ? 'Wegwerf-Adressen sind nicht erlaubt. Nimm deine normale E-Mail-Adresse.' : undefined),
    password: passwordError(v.password, v.email),
    repeat: v.repeat === v.password ? undefined : 'Die Passwörter sind nicht gleich.',
  });
}

export function profileErrors(v: ProfileValues): Partial<Record<ProfileKey, string>> {
  return clean<ProfileKey>({
    firstName: nameError(v.firstName, 'Vornamen'),
    lastName: v.lastName.trim().length > 50 ? 'Höchstens 50 Zeichen.' : undefined,
    city: v.city.trim() ? undefined : 'Bitte gib deine Stadt ein.',
  });
}

export function finishErrors(v: FinishValues): Partial<Record<FinishKey, string>> {
  return clean<FinishKey>({
    username: usernameError(v.username),
    consent: v.consentPrivacy && v.consentTerms ? undefined : 'Bitte bestätige beide Punkte.',
  });
}

/** Das erste fehlerhafte Feld in der Reihenfolge auf dem Bildschirm (dorthin springt der Fokus). */
export function firstInvalid<K extends string>(errors: Partial<Record<K, string>>, order: readonly K[]): K | undefined {
  return order.find((k) => errors[k]);
}
