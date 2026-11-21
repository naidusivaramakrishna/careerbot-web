/**
 * Own 2D avatar helpers: the default is always the classic avatar, eligibility fails closed,
 * and mic levels map to the player's 0..1 range.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getAvatarChoice, setAvatarChoice, fetchOwnAvatarEligibility, micRmsToLevel, getSessionAvatarChoice, setSessionAvatarChoice, clearAvatarChoices } from '@/app/(interview)/mock-interview/_lib/ownAvatar';

beforeEach(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('avatar choice', () => {
  it('defaults to classic', () => { expect(getAvatarChoice()).toBe('classic'); });
  it('remembers own2d once a tester picks it', () => { setAvatarChoice('own2d'); expect(getAvatarChoice()).toBe('own2d'); });
  it('any unknown stored value is classic', () => { window.localStorage.setItem('mi_avatar_choice', 'weird'); expect(getAvatarChoice()).toBe('classic'); });
});

describe('decision for the live page (tab only, set only for confirmed testers)', () => {
  it('defaults to classic, so a normal student starts the classic avatar immediately', () => {
    expect(getSessionAvatarChoice()).toBe('classic');
  });
  it('a saved browser preference alone does NOT switch the live page', () => {
    setAvatarChoice('own2d');
    expect(getSessionAvatarChoice()).toBe('classic');
  });
  it('set and cleared explicitly', () => {
    setSessionAvatarChoice('own2d'); expect(getSessionAvatarChoice()).toBe('own2d');
    setSessionAvatarChoice(null); expect(getSessionAvatarChoice()).toBe('classic');
  });
  it('clearAvatarChoices forgets both the preference and the decision', () => {
    setAvatarChoice('own2d'); setSessionAvatarChoice('own2d');
    clearAvatarChoices();
    expect(getAvatarChoice()).toBe('classic'); expect(getSessionAvatarChoice()).toBe('classic');
  });
});

describe('eligibility fails closed', () => {
  it('true only when the server says eligible: true', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ eligible: true }), { status: 200 })));
    expect(await fetchOwnAvatarEligibility()).toBe(true);
  });
  it('server error: false', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    expect(await fetchOwnAvatarEligibility()).toBe(false);
  });
  it('network error: false', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await fetchOwnAvatarEligibility()).toBe(false);
  });
  it('truthy but not exactly true: false', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ eligible: 'yes' }), { status: 200 })));
    expect(await fetchOwnAvatarEligibility()).toBe(false);
  });
});

describe('mic level', () => {
  it('maps rms to 0..1', () => {
    expect(micRmsToLevel(0)).toBe(0);
    expect(micRmsToLevel(0.025)).toBeCloseTo(0.5);
    expect(micRmsToLevel(0.5)).toBe(1);
    expect(micRmsToLevel(Number.NaN)).toBe(0);
  });
});
