// Popi erklärt jeden Bereich beim ersten Besuch: kurze Sprechblasen, nur für Bereiche, die man noch nicht kennt.
// „Schon gesehen“ steht je Konto im Browser (`popstop:tour:<id>`) und bei echten Konten zusätzlich in den Konto-Metadaten
// (`popstop_tour`), damit die Erklärungen auf einem anderen Gerät nicht noch mal kommen.
import { useSyncExternalStore } from 'react';
import type { Mood } from '../components/Mascot';
import { getState } from '../data/store';

export type Section = 'start' | 'practice' | 'collection' | 'friends' | 'badges' | 'profile';
export type TourStep = {
  /** Wert von data-tour am Element, das hell bleibt und angetippt werden darf (fehlt: alles wird dunkel). */
  target?: string;
  mood: Mood;
  text: string;
  /** Kein „Weiter“: es geht erst weiter, wenn man das Erklärte tut (Überspringen gibt es trotzdem). */
  noNext?: boolean;
};

// Bewusst kurz: ein Gedanke je Sprechblase.
export const SECTIONS: Record<Section, TourStep[]> = {
  start: [
    { target: 'pop', mood: 'wave', noNext: true, text: 'Hi, ich bin Popi! Halt ein Maiskorn knapp eine Sekunde gedrückt, dann ploppt es. Probier es aus!' },
    { target: 'late', mood: 'idle', text: 'Popcorn verpasst? Hier trägst du es nach.' },
    { mood: 'happy', text: 'Wir speichern nur Stadt und Land, nie deinen genauen Standort.' },
  ],
  // Probe-Plopp: das echte Formular, aber nichts wird gespeichert und keine Pause startet.
  practice: [
    { target: 'photo', mood: 'wave', text: 'Foto und Gesamtnote sind Pflicht. Mach erst ein Foto: mit der Kamera oder aus dem Album.' },
    { target: 'rating', mood: 'idle', text: 'Bewerte es mit deiner Gesamtnote.' },
    { target: 'faq', mood: 'happy', text: 'Alles hier ist freiwillig: Stimmung, Geschmack, Detailbewertung, Preis und mehr.' },
    { target: 'done', mood: 'happy', text: 'Tipp auf „Fertig“, dann ist dein Plopp gespeichert. Jetzt nur zur Übung: Es wird nichts gespeichert.' },
  ],
  collection: [
    { target: 'map', mood: 'wave', text: 'Jeder Plopp färbt ein Land auf deiner Karte.' },
    { target: 'stats', mood: 'idle', text: 'Hier findest du deine Statistik.' },
  ],
  friends: [
    { target: 'search', mood: 'wave', text: 'Such Freunde mit @Name oder teile dein Profil.' },
    { mood: 'happy', text: 'Nur Freunde sehen deine Plopps. Mit Herz und Kommentar reagierst du.' },
  ],
  badges: [{ mood: 'happy', text: 'Für besondere Momente gibt es Badges. Graue zeigen, was noch fehlt.' }],
  profile: [{ target: 'settings', mood: 'wave', text: 'Hier stellst du Mitteilungen, Aussehen und dein Konto ein.' }],
};
const ALL = Object.keys(SECTIONS) as Section[];

type State = { section: Section | null; idx: number; collapsed: boolean };
let state: State = { section: null, idx: 0, collapsed: false };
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

// ---- Merken, was man schon kennt ----
const KEY = (id: string) => `popstop:tour:${id}`;
let owner = '';
let seen = new Set<Section>();

function parse(raw: unknown): Set<Section> | null {
  if (raw === 'done' || raw === 'skipped') return new Set(ALL); // alte Tour: schon gesehen
  if (Array.isArray(raw)) return new Set(raw.filter((x): x is Section => ALL.includes(x)));
  if (typeof raw === 'string') {
    try {
      return parse(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  return null;
}

/** Für dieses Konto laden, was es schon gesehen hat. */
export function tourFor(accountId: string) {
  owner = accountId;
  try {
    seen = parse(localStorage.getItem(KEY(accountId))) ?? new Set();
  } catch {
    seen = new Set(ALL); // ohne Speicher lieber nicht bei jedem Besuch nerven
  }
}
/** Echte Konten: zusätzlich das Konto fragen (anderes Gerät). */
export async function tourSync(): Promise<void> {
  if (!getState().cloud) return;
  try {
    const c = await (await import('./supabase')).getClient();
    const { data } = await c.auth.getUser();
    const remote = parse(data.user?.user_metadata?.popstop_tour);
    if (remote) {
      remote.forEach((s) => seen.add(s));
      save(false);
    }
  } catch {
    /* offline: lokaler Stand */
  }
}
function save(remote = true) {
  const list = [...seen];
  try {
    if (owner) localStorage.setItem(KEY(owner), JSON.stringify(list));
  } catch {
    /* egal */
  }
  if (remote && getState().cloud)
    import('./supabase')
      .then((m) => m.getClient())
      .then((c) => c.auth.updateUser({ data: { popstop_tour: list } }))
      .catch(() => {});
}

// ---- Steuerung ----
/** Beim Betreten eines Bereichs: erklären, falls noch nie gesehen. */
export function visit(section: Section) {
  if (practicing || seen.has(section) || state.section === section) return;
  set({ section, idx: 0, collapsed: false });
}
/** Auf Wunsch (zum Beispiel aus der leeren Freundesliste): Bereich noch mal erklären. */
export const showSection = (section: Section) => set({ section, idx: 0, collapsed: false });
/** Der Nutzer hat gemacht, was erklärt wurde (z. B. geploppt): der Bereich gilt als gesehen. */
export function finishSection(section: Section) {
  if (state.section === section) closeSection();
  else if (!seen.has(section)) {
    seen.add(section);
    save();
  }
}
function closeSection() {
  if (state.section) {
    seen.add(state.section);
    save();
  }
  set({ section: null, idx: 0, collapsed: false });
}
export function tourNext() {
  if (!state.section) return;
  if (state.idx + 1 >= SECTIONS[state.section].length) {
    // Beim Üben bleibt das Formular offen, bis man „Fertig“ tippt; danach geht es mit dem Start weiter.
    if (state.section === 'practice') return set({ section: null, idx: 0, collapsed: false });
    return closeSection();
  }
  set({ ...state, idx: state.idx + 1 });
}
export const tourCollapse = (collapsed: boolean) => set({ ...state, collapsed });
/** Überspringen: alle Erklärungen sind erledigt. */
export function skipAll() {
  seen = new Set(ALL);
  save();
  set({ section: null, idx: 0, collapsed: false });
}
/** Alle Erklärungen wieder freischalten. */
export function resetTour() {
  seen = new Set();
  save();
  set({ section: null, idx: 0, collapsed: false });
}

// ---- Probe-Plopp ----
let practicing = false;
/** Wartet die Tour gerade darauf, dass man das Maiskorn hält? Dann darf der Knopf auch während einer Sperre benutzt werden. */
export const wantsPractice = (t: { section: Section | null; idx: number }) => t.section === 'start' && t.idx === 0;
/** Der Probe-Plopp beginnt: Popi erklärt das Formular. */
export function startPractice() {
  practicing = true;
  set({ section: 'practice', idx: 0, collapsed: false });
}
/** Der Probe-Plopp ist vorbei (Fertig oder Abbrechen): zurück zum Start, dort geht es mit „Nachtragen“ weiter. */
export function endPractice() {
  if (!practicing) return;
  practicing = false;
  seen.add('practice');
  save();
  if (!seen.has('start')) set({ section: 'start', idx: 1, collapsed: false });
  else set({ section: null, idx: 0, collapsed: false });
}
