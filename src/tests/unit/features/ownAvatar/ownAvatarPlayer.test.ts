/**
 * Own 2D avatar player (public/avatar/own2d/player.js): audio link lifecycle and demo stream cancel.
 * The player is a plain browser script; it is evaluated here with fake Web Audio nodes (jsdom has no canvas,
 * so the player goes to still-photo mode, but attach/detach/destroy/setTune still run).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const DIR = path.resolve(__dirname, '../../../../../public/avatar/own2d');
const PLAYER_SRC = fs.readFileSync(path.join(DIR, 'player.js'), 'utf8');
const lipsync = createRequire(import.meta.url)(path.join(DIR, 'lipsync.js'));

class FakeNode {
  connections: FakeNode[] = [];
  connect(n: FakeNode) { this.connections.push(n); return n; }
  disconnect(n?: FakeNode) {
    if (n === undefined) { this.connections = []; return; }
    const i = this.connections.indexOf(n);
    if (i < 0) throw new Error('not connected');
    this.connections.splice(i, 1);
  }
}
class FakeDelay extends FakeNode { delayTime = { value: 0 }; }
class FakeContext {
  state = 'running';
  sampleRate = 48000;
  currentTime = 0;
  destination = new FakeNode();
  sourcesMade = 0;
  createAnalyser() { return Object.assign(new FakeNode(), { fftSize: 1024, smoothingTimeConstant: 0, getFloatTimeDomainData() {} }); }
  createDelay() { return new FakeDelay(); }
  createGain() { return Object.assign(new FakeNode(), { gain: { value: 1 } }); }
  createBuffer(_c: number, n: number) { return { duration: n / 24000, getChannelData: () => new Float32Array(n) }; }
  createMediaElementSource() { return new FakeNode(); }
  createBufferSource() { this.sourcesMade++; return Object.assign(new FakeNode(), { buffer: null, playbackRate: { value: 1 }, start() {}, stop() {}, onended: null }); }
  resume() { return Promise.resolve(); }
  decodeAudioData() { return Promise.resolve({ duration: 0.5 }); }
  close() { this.state = 'closed'; }
}
class FakeOffline {
  constructor(_c: number, public n: number) {}
  get destination() { return new FakeNode(); }
  createBufferSource() { return Object.assign(new FakeNode(), { buffer: null, start() {} }); }
  startRendering() { return Promise.resolve({ getChannelData: () => new Float32Array(this.n) }); }
}

type Api = {
  attach: (c: unknown, s: unknown, o?: Record<string, unknown>) => () => void;
  detach: () => void; destroy: () => void; stop: () => void;
  setTune: (t: Record<string, unknown>) => void;
  getTune: () => Record<string, unknown>;
  getAudioInfo: () => { attached: boolean; audioDelayMs: number | null };
};
let lastCtx: FakeContext | null = null;

function loadPlayer(): Api {
  document.body.innerHTML = '<button id="play"></button><button id="stream"></button><button id="stop"></button>';
  (window as unknown as Record<string, unknown>).CareerBOTAvatarConfig = { base: '/avatar/own2d/', embedded: true };
  (globalThis as unknown as Record<string, unknown>).createLipSync = lipsync.createLipSync;
  (globalThis as unknown as Record<string, unknown>).createMouthFilter = lipsync.createMouthFilter;
  new Function(PLAYER_SRC)();
  return (window as unknown as { CareerBOTAvatar: Api }).CareerBOTAvatar;
}
// the AUDIBLE delay: the one that feeds the speakers (the avatar also keeps a listen-only delay for its loudness engine)
const delayOf = (n: FakeNode, c: FakeContext) => n.connections.find((d) => d instanceof FakeDelay && d.connections.includes(c.destination)) as FakeDelay | undefined;
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

beforeEach(() => {
  lastCtx = null;
  // eslint-disable-next-line @typescript-eslint/no-this-alias -- test spy: the stub must expose the instance it builds
  vi.stubGlobal('AudioContext', class extends FakeContext { constructor() { super(); lastCtx = this; } });
  vi.stubGlobal('OfflineAudioContext', FakeOffline);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  (window as unknown as { CareerBOTAvatar?: Api }).CareerBOTAvatar?.destroy();   // clear demo timers before un-stubbing
  vi.unstubAllGlobals(); vi.restoreAllMocks();
});

describe('attach returns a disposer for its own link only', () => {
  it('an old cleanup after a re-attach leaves the current link alone', () => {
    const A = loadPlayer(), ctx = new FakeContext();
    const s1 = ctx.createGain(), s2 = ctx.createGain();
    const off1 = A.attach(ctx, s1, { routeOwned: true });
    const off2 = A.attach(ctx, s2, { routeOwned: true });
    off1();
    expect(A.getAudioInfo().attached).toBe(true);
    expect(delayOf(s2, ctx)).toBeDefined();                     // current voice still goes through the delay
    expect(s2.connections).not.toContain(ctx.destination); // and only once
    off2();
    expect(A.getAudioInfo().attached).toBe(false);
    expect(s2.connections).toContain(ctx.destination);     // direct route restored
  });
  it('the global detach still detaches whatever is attached', () => {
    const A = loadPlayer(), ctx = new FakeContext();
    A.attach(ctx, ctx.createGain(), { routeOwned: true });
    A.detach();
    expect(A.getAudioInfo().attached).toBe(false);
  });
});

describe('destroy makes later attach a no-op (voice stays audible)', () => {
  it('routeOwned: no analyser, no delay, plain speaker route', () => {
    const A = loadPlayer(), ctx = new FakeContext(), s = ctx.createGain();
    A.destroy();
    const off = A.attach(ctx, s, { routeOwned: true });
    expect(A.getAudioInfo().attached).toBe(false);
    expect(s.connections).toEqual([ctx.destination]);
    expect(() => off()).not.toThrow();
  });
  it('page-owned route: nothing is touched', () => {
    const A = loadPlayer(), ctx = new FakeContext(), s = ctx.createGain();
    s.connect(ctx.destination);
    A.destroy();
    A.attach(ctx, s, {});
    expect(A.getAudioInfo().attached).toBe(false);
    expect(s.connections).toEqual([ctx.destination]);
  });
});

describe('demo stream: Stop or destroy during loading cancels it', () => {
  function deferredFetch() {
    let resolve!: () => void;
    const p = new Promise<void>((r) => { resolve = r; });
    vi.stubGlobal('fetch', vi.fn(async () => { await p; return { arrayBuffer: async () => new ArrayBuffer(8) }; }));
    return () => resolve();
  }
  const streamIntervals = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter((c) => c[1] === 100).length;

  it('control: without Stop the stream starts', async () => {
    const release = deferredFetch(); loadPlayer();
    const spy = vi.spyOn(globalThis, 'setInterval');
    (document.getElementById('stream') as HTMLButtonElement).click();
    release(); await flush();
    expect(streamIntervals(spy)).toBe(1);
    (document.getElementById('stop') as HTMLButtonElement).click();
  });
  it('Stop during the fetch: no interval, no audio', async () => {
    const release = deferredFetch(); loadPlayer();
    const spy = vi.spyOn(globalThis, 'setInterval');
    (document.getElementById('stream') as HTMLButtonElement).click();
    (document.getElementById('stop') as HTMLButtonElement).click();
    release(); await flush();
    expect(streamIntervals(spy)).toBe(0);
    expect(lastCtx!.sourcesMade).toBe(0);
  });
  it('destroy during the fetch: no interval', async () => {
    const release = deferredFetch(); const A = loadPlayer();
    const spy = vi.spyOn(globalThis, 'setInterval');
    (document.getElementById('stream') as HTMLButtonElement).click();
    await Promise.resolve();
    A.destroy();
    release(); await flush();
    expect(streamIntervals(spy)).toBe(0);
  });
});

describe('demo play: a stale play() completion does not pause newer playback', () => {
  it('second Play is not paused when the first play() resolves late', async () => {
    const pending: Array<() => void> = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => new Promise<void>((r) => { pending.push(r); }));
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    loadPlayer();
    const play = document.getElementById('play') as HTMLButtonElement;
    play.click(); await flush();
    play.click(); await flush();
    expect(pending.length).toBe(2);
    const pausesBefore = pause.mock.calls.length;
    pending[0](); await flush();                            // the first, now stale, play() resolves
    expect(pause.mock.calls.length).toBe(pausesBefore);
  });
});

describe('leadMs tune drives the audible delay', () => {
  it('setTune before attach is used by attach', () => {
    const A = loadPlayer(), ctx = new FakeContext(), s = ctx.createGain();
    A.setTune({ leadMs: 200 });
    A.attach(ctx, s, { routeOwned: true });
    expect(A.getAudioInfo().audioDelayMs).toBe(200);
    expect(delayOf(s, ctx)!.delayTime.value).toBeCloseTo(0.2);
  });
  it('a live tune updates both the delay node and getAudioInfo', () => {
    const A = loadPlayer(), ctx = new FakeContext(), s = ctx.createGain();
    A.attach(ctx, s, { routeOwned: true });
    expect(A.getAudioInfo().audioDelayMs).toBe(110);
    A.setTune({ leadMs: 150 });
    expect(A.getAudioInfo().audioDelayMs).toBe(150);
    expect(delayOf(s, ctx)!.delayTime.value).toBeCloseTo(0.15);
  });
  it('explicit opts.delayMs and delayAudible:false still win', () => {
    const A = loadPlayer(), ctx = new FakeContext();
    A.setTune({ leadMs: 200 });
    A.attach(ctx, ctx.createGain(), { routeOwned: true, delayMs: 90 });
    expect(A.getAudioInfo().audioDelayMs).toBe(90);
    A.attach(ctx, ctx.createGain(), { routeOwned: true, delayAudible: false });
    expect(A.getAudioInfo().audioDelayMs).toBe(0);
  });
});

describe('defaults', () => {
  it('mouthCap default is 1.25 pictures per frame', () => {
    expect(loadPlayer().getTune().mouthCap).toBe(1.25);
  });
});
