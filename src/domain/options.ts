// Auswahl-Chips aus den Anforderungen („Popcorn-Moment und Vibe“).
export const VIBES = [
  'Gemütlich', 'Filmabend', 'Party', 'Romantisch', 'Nervenkitzel', 'Sportfieber',
  'Chillig', 'Nostalgisch', 'Familienzeit', 'Feierlich', 'Langeweile', 'Hungrig',
] as const;
export const MAX_VIBES = 3;

export const PLACE_TYPES = [
  'Kino', 'Zuhause', 'Bei Freunden', 'Stadion/Arena', 'Kirmes/Jahrmarkt', 'Freizeitpark',
  'Konzert/Festival', 'Unterwegs', 'Draußen', 'Sonstiges',
] as const;
/** Ort-Arten, die auch für Freunde nie als Punkt, nur als Stadt erscheinen. */
export const PRIVATE_PLACE_TYPES = ['Zuhause', 'Bei Freunden'];

export const FLAVORS = ['Süß', 'Salzig', 'Gemischt', 'Karamell', 'Butter', 'Käse', 'Schoko', 'Scharf', 'Sonstiges'] as const;
export const SIZES = ['Klein', 'Mittel', 'Groß', 'XXL/Eimer', 'Tüte', 'Schüssel'] as const;
export const ORIGINS = ['Kino', 'Stand', 'Supermarkt fertig', 'Mikrowelle', 'selbst gemacht', 'Popcornmaschine'] as const;
export const DUDS = ['Keine', 'Wenige', 'Viele'] as const;

export const DETAIL_RATINGS = [
  { key: 'crisp', label: 'Knusprigkeit', low: 'weich', high: 'knusprig' },
  { key: 'fresh', label: 'Frische', low: 'alt', high: 'frisch' },
  { key: 'taste', label: 'Würze', low: 'fad', high: 'würzig' },
  { key: 'butter', label: 'Butter', low: 'trocken', high: 'buttrig' },
  { key: 'value', label: 'Preis-Leistung', low: 'teuer', high: 'fair' },
] as const;
export const AGAIN = [
  { v: 'ja', label: 'Ja' },
  { v: 'vielleicht', label: 'Vielleicht' },
  { v: 'nein', label: 'Nein' },
] as const;

export const NOTE_MAX = 280;
export const PHOTOS_MAX = 1;

/**
 * Pflichtangaben für einen neuen Plopp: Foto und Gesamtnote. Alles andere ist freiwillig.
 * Ist der Foto-Speicher voll (`photoPossible` false), entfällt die Foto-Pflicht.
 */
export type Missing = 'photo' | 'rating';
export function missingRequired(d: { photos: unknown[]; rating?: number }, photoPossible: boolean): Missing[] {
  const m: Missing[] = [];
  if (photoPossible && d.photos.length === 0) m.push('photo');
  if (typeof d.rating !== 'number') m.push('rating');
  return m;
}
