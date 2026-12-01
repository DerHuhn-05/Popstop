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
  { key: 'crisp', label: 'Knusprigkeit' },
  { key: 'fresh', label: 'Frische' },
  { key: 'taste', label: 'Würze/Süße' },
  { key: 'butter', label: 'Butter/Fett' },
  { key: 'value', label: 'Preis-Leistung' },
] as const;

export const REACTIONS = ['lecker', 'neidisch', 'lustig', 'will ich auch'] as const;

export const NOTE_MAX = 280;
export const PHOTOS_MAX = 3;
