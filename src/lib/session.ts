// Verbindet Anmeldung (Supabase) und lokalen Speicher: nach Anmelden oder beim Start klären, wer da ist
// und ob schon ein Popstop-Profil existiert (ein Konto aus einer anderen App im Projekt hat noch keins).
import { getState, signInCloud, signOutCloud } from '../data/store';
import { currentUser, loadProfile, onSignedOut, type AuthFailure } from './auth';
import { AUTH_CONFIGURED } from './supabase';

export type SessionOutcome =
  | { kind: 'signed_out' }
  | { kind: 'signed_in' }
  | { kind: 'needs_profile'; userId: string; email: string }
  | { kind: 'error'; failure: AuthFailure };

/** Nach jeder erfolgreichen Anmeldung: Profil laden und den lokalen Zustand setzen. */
export async function adoptSession(): Promise<SessionOutcome> {
  const u = await currentUser();
  if (!u.ok) return { kind: 'error', failure: u };
  if (!u.user) return { kind: 'signed_out' };
  const p = await loadProfile(u.user.id);
  if (!p.ok) {
    // Kein Netz, aber dieselbe Person war schon hier: mit dem lokalen Stand weitermachen.
    const s = getState();
    if (p.code === 'network' && s.cloud && s.account?.id === u.user.id) return { kind: 'signed_in' };
    return { kind: 'error', failure: p };
  }
  if (!p.profile) return { kind: 'needs_profile', userId: u.user.id, email: u.user.email };
  signInCloud(p.profile, u.user.email);
  return { kind: 'signed_in' };
}

/** Beim Start: gibt es eine gespeicherte Sitzung? Lokale Vorschau-Konten bleiben, wie sie sind. */
export async function restoreSession(): Promise<SessionOutcome> {
  if (!AUTH_CONFIGURED) return { kind: 'signed_out' };
  const s = getState();
  const r = await adoptSession();
  if (r.kind === 'signed_out') {
    // Die Sitzung ist abgelaufen oder woanders beendet: ein Konto aus der Datenbank gehört nicht mehr aufs Gerät.
    if (s.cloud) signOutCloud();
    return s.account && !s.cloud ? { kind: 'signed_in' } : { kind: 'signed_out' };
  }
  if (r.kind === 'error' && r.failure.code === 'network' && s.cloud && s.account) return { kind: 'signed_in' }; // offline: Stand vom Gerät
  return r;
}

/** Reagiert, wenn die Sitzung endet (z. B. in einem anderen Tab abgemeldet). */
export function watchSignOut(): Promise<() => void> {
  return onSignedOut(() => {
    if (getState().cloud) signOutCloud();
  });
}
