import type { IconName } from '../../components/Icon';

/** Die drei Punkte der Einführung (aus Tresenschicht übernommen). */
export const INTRO_POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'popcorn', title: 'Gedrückt halten und ploppen', text: 'Halt das Maiskorn auf der Startseite gedrückt, bis es zu Popcorn ploppt.' },
  { icon: 'clock', title: 'Nur, solange die App offen ist', text: 'Wir fragen den Standort nur beim Ploppen ab, nie im Hintergrund.' },
  { icon: 'pin', title: 'Niemand sieht deinen Standort', text: 'Gespeichert werden nur Land, Region und Stadt.' },
];
