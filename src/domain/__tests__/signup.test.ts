import { describe, expect, it } from 'vitest';
import { ACCESS_ORDER, PROFILE_ORDER, accessErrors, firstInvalid, profileErrors } from '../signup';

const NOW = new Date('2026-12-01T12:00:00');
const okProfile = { firstName: 'Lea', lastName: '', birth: '2000-05-01', city: 'Berlin', consentAge: true, consentPrivacy: true, consentTerms: true };

describe('Schritt 1: Zugang', () => {
  it('ist ohne Fehler, wenn alles stimmt', () => {
    expect(accessErrors({ email: 'lea@example.de', password: 'butterkorn7', username: 'popfan' })).toEqual({});
  });
  it('meldet alle Fehler auf einmal', () => {
    expect(Object.keys(accessErrors({ email: '', password: 'kurz', username: 'a' })).sort()).toEqual(['email', 'password', 'username']);
  });
  it('meldet nur das fehlerhafte Feld', () => {
    expect(Object.keys(accessErrors({ email: 'lea@example.de', password: 'butterkorn7', username: 'Pop Fan' }))).toEqual(['username']);
  });
  it('lässt kein Passwort zu, das die E-Mail enthält', () => {
    expect(accessErrors({ email: 'lea@example.de', password: 'lea123456', username: 'popfan' }).password).toBeTruthy();
  });
});

describe('Schritt 2: Profil und Zustimmung', () => {
  it('ist ohne Fehler, wenn alles stimmt (Nachname und Foto sind freiwillig)', () => {
    expect(profileErrors(okProfile, NOW)).toEqual({});
  });
  it('meldet alle Fehler auf einmal', () => {
    const e = profileErrors({ firstName: ' ', lastName: 'x'.repeat(51), birth: '', city: '', consentAge: false, consentPrivacy: true, consentTerms: true }, NOW);
    expect(Object.keys(e).sort()).toEqual(['birth', 'city', 'consent', 'firstName', 'lastName']);
  });
  it('verlangt alle drei Häkchen', () => {
    for (const k of ['consentAge', 'consentPrivacy', 'consentTerms'] as const)
      expect(profileErrors({ ...okProfile, [k]: false }, NOW).consent).toBeTruthy();
  });
  it('lässt erst ab 16 zu', () => {
    expect(profileErrors({ ...okProfile, birth: '2010-12-02' }, NOW).birth).toMatch(/ab 16/);
    expect(profileErrors({ ...okProfile, birth: '2010-12-01' }, NOW).birth).toBeUndefined();
  });
});

describe('Fokus', () => {
  it('springt zum ersten fehlerhaften Feld in Bildschirm-Reihenfolge', () => {
    expect(firstInvalid(accessErrors({ email: 'lea@example.de', password: 'x', username: 'a' }), ACCESS_ORDER)).toBe('password');
    expect(firstInvalid(profileErrors({ ...okProfile, city: '', consentTerms: false }, NOW), PROFILE_ORDER)).toBe('city');
    expect(firstInvalid({}, ACCESS_ORDER)).toBeUndefined();
  });
});
