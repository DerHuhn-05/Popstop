import { beforeEach, describe, expect, it } from 'vitest';
import { captureInvite, clearInvite, peekInvite } from '../invite';

beforeEach(() => {
  clearInvite();
  history.replaceState(null, '', '/');
});

describe('Einladungslink', () => {
  it('liest #add=name, räumt die Adresse auf und merkt sich den Namen', () => {
    history.replaceState(null, '', '/#add=Lea.B');
    expect(captureInvite()).toBe('lea.b');
    expect(location.hash).toBe('');
    expect(peekInvite()).toBe('lea.b');
  });

  it('akzeptiert @ und kodierte Zeichen', () => {
    history.replaceState(null, '', '/#add=%40ana_1');
    expect(captureInvite()).toBe('ana_1');
  });

  it('ignoriert ungültige Namen und räumt trotzdem auf', () => {
    for (const bad of ['#add=a', '#add=has space', '#add=%E0%A4%A', '#add=', '#add=<script>', `#add=${'x'.repeat(30)}`]) {
      clearInvite();
      history.replaceState(null, '', '/' + bad);
      expect(captureInvite()).toBeNull();
      expect(location.hash).toBe('');
    }
  });

  it('behält den Namen beim nächsten Start ohne Link, bis er gelöscht wird', () => {
    history.replaceState(null, '', '/#add=tim');
    captureInvite();
    expect(captureInvite()).toBe('tim');
    clearInvite();
    expect(captureInvite()).toBeNull();
  });

  it('andere Hashes bleiben unberührt', () => {
    history.replaceState(null, '', '/#etwas-anderes');
    expect(captureInvite()).toBeNull();
    expect(location.hash).toBe('#etwas-anderes');
  });
});
