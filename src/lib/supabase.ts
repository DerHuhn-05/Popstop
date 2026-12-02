// Verbindung zu Supabase. Ohne Project URL und anon-Schlüssel (Build-Variablen VITE_SUPABASE_URL und
// VITE_SUPABASE_ANON_KEY) bleibt alles aus: die App läuft dann wie bisher als lokale Vorschau.
// Der anon-Schlüssel ist für Browser-Apps gedacht und darf im Build stehen; der service_role-Schlüssel nie.
import type { SupabaseClient } from '@supabase/supabase-js';

// Schema „popstop“ statt „public“. Ohne generierte Datenbank-Typen bleibt der Rest untypisiert (any).
export type PopstopClient = SupabaseClient<any, 'popstop', 'popstop', any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const AUTH_CONFIGURED = Boolean(url && key);

let client: Promise<PopstopClient> | null = null;

/** Lädt Supabase erst, wenn es gebraucht wird (und nur, wenn eingerichtet). */
export function getClient(): Promise<PopstopClient> {
  if (!AUTH_CONFIGURED) return Promise.reject(new Error('not_configured'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient<any, 'popstop'>(url!, key!, { // eslint-disable-line @typescript-eslint/no-explicit-any
      db: { schema: 'popstop' }, // Popstop liegt im eigenen Schema, siehe supabase/migrations
      auth: {
        // Eigener Schlüssel: Liegt Popstop unter derselben Adresse wie eine andere App im selben Projekt
        // (z. B. beide auf github.io), würde die Anmeldung sonst geteilt und Abmelden träfe beide.
        storageKey: 'popstop-auth',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }),
  );
  return client;
}

/** Adresse der App, wohin Links aus E-Mails zurückführen. */
export const appUrl = () => location.origin + location.pathname;
