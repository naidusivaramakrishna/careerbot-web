/**
 * Own 2D avatar helpers: the default is always the classic avatar, eligibility fails closed,
 * and mic levels map to the player's 0..1 range.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getAvatarChoice, setAvatarChoice, fetchOwnAvatarEligibility, fetchOwnAvatarEligibilityState, micRmsToLevel, getSessionAvatarChoice, setSessionAvatarChoice, clearAvatarChoices, decideAvatarStart, ownAvatarAudioDelaySec, interviewerAudioIdle, type OwnAvatarApi } from '@/modules/candidate-features/practice/mock-interview/_lib/ownAvatar';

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

describe('live page start decision (protects students)', () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));
  it('no decision (every normal student): classic starts synchronously, no eligibility request', () => {
    const onClassic = vi.fn(), onOwn = vi.fn(), check = vi.fn(async () => true);
    decideAvatarStart(onClassic, onOwn, check);
    expect(onClassic).toHaveBeenCalledTimes(1);
    expect(check).not.toHaveBeenCalled();
    expect(onOwn).not.toHaveBeenCalled();
  });
  it('a saved browser preference alone still starts classic immediately', () => {
    setAvatarChoice('own2d');
    const onClassic = vi.fn(), check = vi.fn(async () => true);
    decideAvatarStart(onClassic, vi.fn(), check);
    expect(onClassic).toHaveBeenCalledTimes(1);
    expect(check).not.toHaveBeenCalled();
  });
  it('own2d and eligible: own avatar, classic never starts', async () => {
    setSessionAvatarChoice('own2d');
    const onClassic = vi.fn(), onOwn = vi.fn();
    decideAvatarStart(onClassic, onOwn, async () => true);
    await flush();
    expect(onOwn).toHaveBeenCalledTimes(1);
    expect(onClassic).not.toHaveBeenCalled();
  });
  it('own2d but not eligible: decision cleared, classic starts', async () => {
    setSessionAvatarChoice('own2d');
    const onClassic = vi.fn(), onOwn = vi.fn();
    decideAvatarStart(onClassic, onOwn, async () => false);
    await flush();
    expect(onClassic).toHaveBeenCalledTimes(1);
    expect(onOwn).not.toHaveBeenCalled();
    expect(getSessionAvatarChoice()).toBe('classic');
  });
  it('own2d and the check throws: classic starts', async () => {
    setSessionAvatarChoice('own2d');
    const onClassic = vi.fn();
    decideAvatarStart(onClassic, vi.fn(), async () => { throw new Error('x'); });
    await flush();
    expect(onClassic).toHaveBeenCalledTimes(1);
  });
  it('cancelled (page left / StrictMode cleanup): nothing runs afterwards', async () => {
    setSessionAvatarChoice('own2d');
    const onClassic = vi.fn(), onOwn = vi.fn();
    const cancel = decideAvatarStart(onClassic, onOwn, async () => true);
    cancel();
    await flush();
    expect(onClassic).not.toHaveBeenCalled();
    expect(onOwn).not.toHaveBeenCalled();
  });
});

describe('eligibility state (a failed check never erases a tester choice)', () => {
  it('explicit false is not-eligible; errors are unknown', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ eligible: false }), { status: 200 })));
    expect(await fetchOwnAvatarEligibilityState()).toBe('not-eligible');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 503 })));
    expect(await fetchOwnAvatarEligibilityState()).toBe('unknown');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ eligible: null }), { status: 401 })));
    expect(await fetchOwnAvatarEligibilityState()).toBe('unknown');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await fetchOwnAvatarEligibilityState()).toBe('unknown');
  });
});

describe('own avatar audible delay for the mic gate', () => {
  const api = (ms: number | null) => ({ getAudioInfo: () => ({ attached: true, audioDelayMs: ms }) }) as unknown as OwnAvatarApi;
  it('adds the delay only while attached', () => {
    expect(ownAvatarAudioDelaySec(api(110), true)).toBeCloseTo(0.11);
    expect(ownAvatarAudioDelaySec(api(110), false)).toBe(0);
    expect(ownAvatarAudioDelaySec(null, true)).toBe(0);
    expect(ownAvatarAudioDelaySec(api(null), true)).toBe(0);
  });
});

describe('re-route only between sentences', () => {
  const p = (playAt: number, now: number) => ({ playAt, context: { currentTime: now } });
  it('idle when the queue has run out', () => { expect(interviewerAudioIdle(p(4.0, 5.0))).toBe(true); });
  it('not idle while audio is still queued (attach must wait)', () => { expect(interviewerAudioIdle(p(6.0, 5.0))).toBe(false); });
  it('teardown also waits for the delayed tail', () => {
    expect(interviewerAudioIdle(p(4.95, 5.0), 0.11)).toBe(false);
    expect(interviewerAudioIdle(p(4.85, 5.0), 0.11)).toBe(true);
  });
});
