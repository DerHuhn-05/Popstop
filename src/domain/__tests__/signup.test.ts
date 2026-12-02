import { describe, expect, it } from 'vitest';
import { ACCESS_ORDER, FINISH_ORDER, PROFILE_ORDER, accessErrors, finishErrors, firstInvalid, profileErrors } from '../signup';

const okProfile = { firstName: 'Lea', lastName: '', city: 'Berlin' };
const okFinish = { username: 'popfan', consentPrivacy: true, consentTerms: true };

describe('Schritt 1: Zugang', () => {
  it('ist ohne Fehler, wenn alles stimmt', () => {
    expect(accessErrors({ email: 'lea@example.de', password: 'butterkorn7', repeat: 'butterkorn7' })).toEqual({});
  });
  it('meldet alle Fehler auf einmal', () => {
    expect(Object.keys(accessErrors({ email: '', password: 'kurz', repeat: 'anders' })).sort()).toEqual(['email', 'password', 'repeat']);
  });
  it('verlangt zweimal dasselbe Passwort', () => {
    expect(Object.keys(accessErrors({ email: 'lea@example.de', password: 'butterkorn7', repeat: 'butterkorn8' }))).toEqual(['repeat']);
  });
  it('lässt kein Passwort zu, das die E-Mail enthält', () => {
    expect(accessErrors({ email: 'lea@example.de', password: 'lea123456', repeat: 'lea123456' }).password).toBeTruthy();
  });
});

describe('Schritt 2: Profil', () => {
  it('ist ohne Fehler, wenn alles stimmt (Nachname ist freiwillig)', () => {
    expect(profileErrors(okProfile)).toEqual({});
  });
  it('meldet alle Fehler auf einmal', () => {
    expect(Object.keys(profileErrors({ firstName: ' ', lastName: 'x'.repeat(51), city: '' })).sort()).toEqual(['city', 'firstName', 'lastName']);
  });
});

describe('Schritt 4: Abschluss', () => {
  it('ist ohne Fehler, wenn alles stimmt', () => {
    expect(finishErrors(okFinish)).toEqual({});
  });
  it('prüft den Benutzernamen', () => {
    expect(finishErrors({ ...okFinish, username: 'Pop Fan' }).username).toBeTruthy();
  });
  it('verlangt beide Häkchen, ein Alter wird nicht abgefragt', () => {
    for (const k of ['consentPrivacy', 'consentTerms'] as const) expect(finishErrors({ ...okFinish, [k]: false }).consent).toBeTruthy();
  });
});

describe('Fokus', () => {
  it('springt zum ersten fehlerhaften Feld in Bildschirm-Reihenfolge', () => {
    expect(firstInvalid(accessErrors({ email: 'lea@example.de', password: 'x', repeat: 'y' }), ACCESS_ORDER)).toBe('password');
    expect(firstInvalid(profileErrors({ ...okProfile, city: '' }), PROFILE_ORDER)).toBe('city');
    expect(firstInvalid(finishErrors({ ...okFinish, username: 'a', consentTerms: false }), FINISH_ORDER)).toBe('username');
    expect(firstInvalid({}, ACCESS_ORDER)).toBeUndefined();
  });
});
