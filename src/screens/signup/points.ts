import type { IconName } from '../../components/Icon';

/** Die drei Punkte der Einführung (aus Tresenschicht übernommen). */
export const INTRO_POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'popcorn', title: 'Einchecken mit einem Tipp', text: 'Beim Öffnen fragt Popstop: Isst du gerade Popcorn? Ein Ja reicht.' },
  { icon: 'clock', title: 'Nur, solange die App offen ist', text: 'Wir fragen den Standort nur beim Check-in ab, nie im Hintergrund.' },
  { icon: 'pin', title: 'Niemand sieht deinen Standort', text: 'Gespeichert werden nur Land, Region und Stadt.' },
];
