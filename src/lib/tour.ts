// Die Tour mit Popi: Stand (läuft, Schritt, eingeklappt) und „schon gesehen“ je Konto auf diesem Gerät.
import { useSyncExternalStore } from 'react';
import type { Mood } from '../components/Mascot';
import { getState } from '../data/store';

export type TourTab = 'start' | 'collection' | 'friends' | 'badges' | 'profile';
export type TourStep = {
  id: string;
  tab: TourTab;
  /** Wert von data-tour am Element, das hervorgehoben wird (fehlt: nichts wird hervorgehoben). */
  target?: string;
  mood: Mood;
  title: string;
  text: string;
};

// Der Aufbau: erst das Wichtigste (ploppen), dann was danach kommt, dann Reiter für Reiter von links nach rechts.
export const TOUR: TourStep[] = [
  { id: 'hello', tab: 'start', mood: 'wave', title: 'Hi, ich bin Popi!', text: 'Ich zeige dir in einer Minute, wie Popstop funktioniert. Du kannst mich jederzeit einklappen oder die Tour überspringen.' },
  { id: 'plop', tab: 'start', target: 'pop', mood: 'idle', title: 'So ploppst du', text: 'Halt das Maiskorn gut eine Sekunde gedrückt, bis es zu Popcorn ploppt. Lässt du vorher los, passiert nichts. Danach sind 20 Minuten Pause.' },
  { id: 'details', tab: 'start', mood: 'happy', title: 'Danach: alles freiwillig', text: 'Nach dem Plopp öffnet sich ein Formular mit einem Foto, deiner Note, Vibe, Sorte und Preis. Fülle aus, was du magst, „Fertig“ steht ganz unten. Ein Fehlklick lässt sich 10 Minuten lang zurücknehmen.' },
  { id: 'late', tab: 'start', target: 'late', mood: 'idle', title: 'Kein Plopp verpasst', text: 'Hattest du vorhin Popcorn, aber die App war zu? Mit „Hatte vorhin Popcorn“ trägst du es bis 24 Stunden später nach, mit einem Ort aus deiner Sammlung.' },
  { id: 'privacy', tab: 'start', mood: 'happy', title: 'Dein Standort bleibt bei dir', text: 'Popstop fragt den Standort nur beim Ploppen, nie im Hintergrund. Gespeichert werden nur Land, Region und Stadt, nie deine genaue Position.' },
  { id: 'collection', tab: 'collection', target: 'tab-collection', mood: 'idle', title: 'Deine Sammlung', text: 'Jeder Plopp färbt ein Land und eine Stadt auf deiner Karte. Tipp auf ein Land oder einen Punkt, um mehr zu sehen.' },
  { id: 'stats', tab: 'collection', target: 'stats', mood: 'idle', title: 'Statistik', text: 'Hier siehst du Länder, Städte, Lieblingssorte, Wochenserien und alle deine Plopp-Momente. Dort kannst du sie auch bearbeiten oder löschen.' },
  { id: 'friends', tab: 'friends', target: 'search', mood: 'wave', title: 'Freunde finden', text: 'Such nach dem @Benutzernamen (ab 3 Zeichen) und schick eine Anfrage, oder teile dein Profil mit dem Knopf oben rechts. Nur Freunde sehen deine Plopps.' },
  { id: 'social', tab: 'friends', mood: 'happy', title: 'Liken und kommentieren', text: 'Im Feed siehst du, was deine Freunde ploppen. Mit Herz und Sprechblase unter jedem Beitrag reagierst du. Beiträge lassen sich melden, Freunde sperren oder entfernen geht im Profil des Freundes.' },
  { id: 'badges', tab: 'badges', target: 'tab-badges', mood: 'happy', title: 'Badges', text: 'Für besondere Momente gibt es Badges, zum Beispiel für neue Länder, Serien oder bestimmte Orte. Gesperrte zeigen dir, was noch fehlt.' },
  { id: 'profile', tab: 'profile', target: 'settings', mood: 'idle', title: 'Dein Profil', text: 'Hier stehen deine Zahlen und Beiträge. Über das Zahnrad regelst du Mitteilungen, Aussehen, Daten und dein Konto. Mitteilungen gibt es nur bei Freundschaftsanfragen, wenn ein Freund Popcorn isst und als seltene Erinnerung.' },
  { id: 'done', tab: 'start', mood: 'wave', title: 'Jetzt bist du dran!', text: 'Das war’s. Such dir Popcorn und ploppe! Die Tour findest du jederzeit unter Profil → Einstellungen → Hilfe und Kontakt.' },
];

type State = { active: boolean; step: number; collapsed: boolean };
let state: State = { active: false, step: 0, collapsed: false };
const listeners = new Set<() => void>();
const set = (s: State) => {
  state = s;
  listeners.forEach((l) => l());
};

export const useTour = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => state,
  );

const KEY = (id: string) => `popstop:tour:${id}`;
export function tourSeen(accountId: string): boolean {
  try {
    return localStorage.getItem(KEY(accountId)) !== null;
  } catch {
    return true; // ohne Speicher lieber nicht bei jedem Start nerven
  }
}
let owner = '';
export function tourFor(accountId: string) {
  owner = accountId;
}
const remember = (v: 'done' | 'skipped') => {
  try {
    if (owner) localStorage.setItem(KEY(owner), v);
  } catch {
    /* egal */
  }
  // Echte Konten: auch am Konto vermerken, damit die Tour auf einem anderen Gerät nicht noch mal kommt.
  if (getState().cloud)
    import('./supabase')
      .then((m) => m.getClient())
      .then((c) => c.auth.updateUser({ data: { popstop_tour: v } }))
      .catch(() => {});
};

/** Muss dieses Konto die Tour noch machen? Echte Konten fragen zusätzlich das Konto (nicht nur diesen Browser). */
export async function tourNeeded(accountId: string): Promise<boolean> {
  if (tourSeen(accountId)) return false;
  if (!getState().cloud) return true;
  try {
    const c = await (await import('./supabase')).getClient();
    const { data } = await c.auth.getUser();
    if (data.user?.user_metadata?.popstop_tour) {
      localStorage.setItem(KEY(accountId), String(data.user.user_metadata.popstop_tour));
      return false;
    }
  } catch {
    /* offline: lieber zeigen als überspringen */
  }
  return true;
}

/** Tour starten, optional bei einem bestimmten Schritt (Kennung aus TOUR). */
export function startTour(at?: string) {
  const i = at ? Math.max(0, TOUR.findIndex((s) => s.id === at)) : 0;
  set({ active: true, step: i, collapsed: false });
}
export const tourGo = (delta: number) => {
  const next = state.step + delta;
  if (next >= TOUR.length) return endTour(true);
  set({ ...state, step: Math.max(0, next) });
};
export const tourCollapse = (collapsed: boolean) => set({ ...state, collapsed });
export function endTour(finished: boolean) {
  remember(finished ? 'done' : 'skipped');
  set({ active: false, step: 0, collapsed: false });
}
