export type Place = {
  countryCode: string; // ISO 3166-1 alpha-2, upper case
  country: string;
  region: string;
  city: string;
  /** Mittelpunkt der Stadt (nicht die eigene Position), für die Karte. */
  lat?: number;
  lon?: number;
};

export type DetailRatings = {
  crisp?: number;
  fresh?: number;
  taste?: number;
  butter?: number;
  value?: number;
};

/** Foto: neu aufgenommen mit dataUrl (auf dem Gerät), gespeichert mit path (Datei im Bucket popstop-photos). */
export type Photo = { id: string; dataUrl?: string; path?: string; alt?: string };

export type SessionDetails = {
  vibes: string[];
  placeType?: string;
  placeOther?: string; // freier Text, wenn Ort-Art „Sonstiges“
  flavor?: string;
  flavorOther?: string; // freier Text, wenn Geschmack „Sonstiges“
  rating?: number;
  ratings?: DetailRatings;
  size?: string;
  origin?: string;
  price?: { amount: number; currency: string };
  duds?: string;
  sweetSalty?: number; // 1 = süß, 5 = salzig
  again?: 'ja' | 'vielleicht' | 'nein'; // würde ich noch mal essen
  occasion?: string;
  note?: string;
  friends: string[]; // usernames
  photos: Photo[];
};

export type Session = {
  id: string;
  userId: string;
  at: number; // when the popcorn was eaten (ms)
  createdAt: number; // when the check-in was made (ms)
  late: boolean; // Nachtrag: chosen place, no GPS, no badge credit for new countries
  place: Place;
  accuracy?: number; // metres, only for GPS check-ins
  details: SessionDetails;
};

export type Profile = {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  city: string;
  avatar?: string; // verkleinertes Profilbild (data URL)
  avatarPath?: string; // Speicherort des Profilbilds, damit es nicht bei jedem Start neu geladen wird
  email?: string;
};

export function emptyDetails(): SessionDetails {
  return { vibes: [], friends: [], photos: [] };
}
