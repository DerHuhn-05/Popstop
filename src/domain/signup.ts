// Prüfung der Registrierung, ein Block je Wizard-Schritt: alle Felder eines Schritts werden zusammen geprüft,
// damit man alle Fehler auf einmal sieht. Ob ein Benutzername frei ist, klärt der Wizard (Server) extra.
import { birthError, emailError, nameError, passwordError, usernameError } from './account';

export type AccessValues = { email: string; password: string; username: string };
export type AccessKey = 'email' | 'password' | 'username';
export const ACCESS_ORDER: AccessKey[] = ['email', 'password', 'username'];

export type ProfileValues = {
  firstName: string;
  lastName: string;
  birth: string;
  city: string;
  consentAge: boolean;
  consentPrivacy: boolean;
  consentTerms: boolean;
};
export type ProfileKey = 'firstName' | 'lastName' | 'birth' | 'city' | 'consent';
export const PROFILE_ORDER: ProfileKey[] = ['firstName', 'lastName', 'birth', 'city', 'consent'];

export function accessErrors(v: AccessValues): Partial<Record<AccessKey, string>> {
  const e: Partial<Record<AccessKey, string>> = {
    email: emailError(v.email),
    password: passwordError(v.password, v.email),
    username: usernameError(v.username),
  };
  return Object.fromEntries(Object.entries(e).filter(([, m]) => m)) as Partial<Record<AccessKey, string>>;
}

export function profileErrors(v: ProfileValues, now = new Date()): Partial<Record<ProfileKey, string>> {
  const e: Partial<Record<ProfileKey, string>> = {
    firstName: nameError(v.firstName, 'Vornamen'),
    lastName: v.lastName.trim().length > 50 ? 'Höchstens 50 Zeichen.' : undefined,
    birth: birthError(v.birth, now),
    city: v.city.trim() ? undefined : 'Bitte gib deine Stadt ein.',
    consent: v.consentAge && v.consentPrivacy && v.consentTerms ? undefined : 'Bitte bestätige alle drei Punkte.',
  };
  return Object.fromEntries(Object.entries(e).filter(([, m]) => m)) as Partial<Record<ProfileKey, string>>;
}

/** Das erste fehlerhafte Feld in der Reihenfolge auf dem Bildschirm (dorthin springt der Fokus). */
export function firstInvalid<K extends string>(errors: Partial<Record<K, string>>, order: readonly K[]): K | undefined {
  return order.find((k) => errors[k]);
}
