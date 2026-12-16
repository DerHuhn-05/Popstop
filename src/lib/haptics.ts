import { getState } from '../data/store';

/** Vibration, wenn in den Einstellungen an (Standard: an). Geht nur, wo der Browser es kann (Android), nicht auf dem iPhone. */
export function buzz(pattern: number | number[]) {
  if (getState().settings.haptics === false) return;
  try { navigator.vibrate?.(pattern); } catch { /* egal */ }
}
