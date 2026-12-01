import { describe, expect, it } from 'vitest';
import { ageOn, birthError, emailError, newCode, normalizeUsername, passwordError, usernameError } from '../account';

const NOW = new Date('2026-12-01T12:00:00');

describe('Registrierung', () => {
  it('prüft E-Mail-Adressen', () => {
    expect(emailError('')).toBeTruthy();
    expect(emailError('popcorn@')).toBeTruthy();
    expect(emailError(' lea@example.de ')).toBeUndefined();
  });
  it('verlangt 8 Zeichen und nicht die E-Mail im Passwort', () => {
    expect(passwordError('kurz')).toBeTruthy();
    expect(passwordError('lea12345', 'lea@example.de')).toBeTruthy();
    expect(passwordError('butterkorn', 'lea@example.de')).toBeUndefined();
  });
  it('prüft Benutzernamen', () => {
    expect(normalizeUsername(' @Pop.Fan ')).toBe('pop.fan');
    expect(usernameError('ab')).toBeTruthy();
    expect(usernameError('a'.repeat(25))).toBeTruthy();
    expect(usernameError('pop-fan')).toBeTruthy();
    expect(usernameError('.popfan')).toBeTruthy();
    expect(usernameError('pop_fan.42')).toBeUndefined();
  });
  it('lässt erst ab 16 Jahren zu', () => {
    expect(ageOn('2010-12-01', NOW)).toBe(16);
    expect(ageOn('2010-12-02', NOW)).toBe(15);
    expect(birthError('2010-12-01', NOW)).toBeUndefined();
    expect(birthError('2010-12-02', NOW)).toMatch(/ab 16/);
    expect(birthError('2030-01-01', NOW)).toBeTruthy();
  });
  it('erzeugt 6-stellige Codes', () => {
    for (let i = 0; i < 20; i++) expect(newCode()).toMatch(/^\d{6}$/);
  });
});
