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

// ---- speech-sound model (visemes/worker.js): the player talks to it through a Worker; here a stand-in records the messages ----
describe('speech-sound model worker', () => {
  class FakeWorker {
    static all: FakeWorker[] = [];
    url: string; posted: Array<Record<string, unknown>> = []; terminated = false;
    onmessage: ((e: { data: Record<string, unknown> }) => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(url: string) { this.url = url; FakeWorker.all.push(this); }
    postMessage(m: Record<string, unknown>) { this.posted.push(m); }
    terminate() { this.terminated = true; }
    say(data: Record<string, unknown>) { this.onmessage?.({ data }); }          // the worker answers
  }
  type SpeechApi = Api & {
    feedSpeech: (s: Float32Array, rate: number, startAt: number) => void;
    interrupt: () => void;
    getStats: () => { speechModel: string };
  };
  const setup = () => {
    FakeWorker.all = [];
    vi.stubGlobal('Worker', FakeWorker);
    const A = loadPlayer() as SpeechApi, ctx = new FakeContext();
    A.attach(ctx, ctx.createGain(), { routeOwned: true });
    return { A, ctx, w: () => FakeWorker.all[0] };
  };
  const audio = () => Float32Array.from({ length: 480 }, (_, i) => Math.sin(i / 5) * 0.5);   // 20 ms at 24 kHz

  it('no Worker in this browser: feeding audio is harmless and the model stays off', () => {
    vi.stubGlobal('Worker', undefined);
    const A = loadPlayer() as SpeechApi, ctx = new FakeContext();
    A.attach(ctx, ctx.createGain(), { routeOwned: true });
    expect(() => A.feedSpeech(audio(), 24000, 1)).not.toThrow();
    expect(A.getStats().speechModel).toBe('off');
  });

  it('nothing is attached yet: no worker is started', () => {
    FakeWorker.all = []; vi.stubGlobal('Worker', FakeWorker);
    const A = loadPlayer() as SpeechApi;
    A.feedSpeech(audio(), 24000, 1);
    expect(FakeWorker.all.length).toBe(0);
    expect(A.getStats().speechModel).toBe('off');
  });

  it('attach starts the worker and asks it to load the model by absolute address, before any audio', () => {
    const { A, w } = setup();
    expect(FakeWorker.all.length).toBe(1);
    expect(w().url).toMatch(/\/avatar\/own2d\/visemes\/worker\.js$/);
    expect(A.getStats().speechModel).toBe('loading');
    expect(w().posted.length).toBe(1);
    expect(w().posted[0].type).toBe('load');
    expect(String(w().posted[0].url)).toMatch(/^https?:\/\/.+\/avatar\/own2d\/visemes\/viseme-model\.bin$/);
  });

  it('audio goes to the worker with its play time, as a copy', () => {
    const { A, w } = setup();
    const pcm = audio();
    A.feedSpeech(pcm, 24000, 1.5);
    const chunk = w().posted[1];
    expect(chunk).toMatchObject({ type: 'audio', gen: 0, rate: 24000, startMs: 1500 });
    expect((chunk.samples as Float32Array).length).toBe(480);
    expect(pcm.length).toBe(480);                                              // the page keeps its own, unspoiled buffer
    A.feedSpeech(audio(), 24000, 1.52);
    expect(FakeWorker.all.length).toBe(1);                                     // one worker for the whole session
  });

  it('empty audio is ignored', () => {
    const { A, w } = setup();
    A.feedSpeech(new Float32Array(0), 24000, 1);
    expect(w().posted.some((m) => m.type === 'audio')).toBe(false);
  });

  it('"ready" from the worker marks the model ready', () => {
    const { A, w } = setup();
    A.feedSpeech(audio(), 24000, 1);
    w().say({ type: 'ready' });
    expect(A.getStats().speechModel).toBe('ready');
  });

  it.each([
    ['a worker error event', (w: FakeWorker) => w.onerror?.()],
    ['an "error" message', (w: FakeWorker) => w.say({ type: 'error' })],
  ])('%s: the model fails, the worker is closed, later audio is not sent', (_n, breakIt) => {
    const { A, w } = setup();
    breakIt(w());
    expect(A.getStats().speechModel).toBe('failed');
    expect(w().terminated).toBe(true);
    const before = w().posted.length;
    A.feedSpeech(audio(), 24000, 1.02);
    expect(w().posted.length).toBe(before);
    expect(FakeWorker.all.length).toBe(1);                                     // no restart loop
  });

  it('a model that never becomes ready is given up after 20 s', () => {
    vi.useFakeTimers();
    try {
      const { A, w } = setup();
      A.feedSpeech(audio(), 24000, 1);
      vi.advanceTimersByTime(19000);
      expect(A.getStats().speechModel).toBe('loading');
      vi.advanceTimersByTime(1500);
      expect(A.getStats().speechModel).toBe('failed');
      expect(w().terminated).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('a model that is ready in time is not given up', () => {
    vi.useFakeTimers();
    try {
      const { A, w } = setup();
      A.feedSpeech(audio(), 24000, 1);
      w().say({ type: 'ready' });
      vi.advanceTimersByTime(60000);
      expect(A.getStats().speechModel).toBe('ready');
      expect(w().terminated).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('interrupt tells the worker to reset and later audio carries a new generation', () => {
    const { A, w } = setup();
    A.feedSpeech(audio(), 24000, 1);
    A.interrupt();
    expect(w().posted.some((m) => m.type === 'reset')).toBe(true);
    A.feedSpeech(audio(), 24000, 5);
    const audios = w().posted.filter((m) => m.type === 'audio');
    expect(audios.map((m) => m.gen)).toEqual([0, 1]);
  });

  it('destroy closes the worker, and audio fed afterwards does not start another', () => {
    const { A, w } = setup();
    A.feedSpeech(audio(), 24000, 1);
    A.destroy();
    expect(w().terminated).toBe(true);
    A.feedSpeech(audio(), 24000, 2);
    expect(FakeWorker.all.length).toBe(1);
  });
});

// ---- from sounds to a mouth pose: what the worker reports (viseme, covered) and which pose the player shows ----
describe('speech-sound pose selection', () => {
  class PoseWorker {
    static last: PoseWorker | null = null;
    posted: Array<Record<string, unknown>> = [];
    onmessage: ((e: { data: Record<string, unknown> }) => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() { PoseWorker.last = this; }
    postMessage(m: Record<string, unknown>) { this.posted.push(m); }
    terminate() {}
    say(data: Record<string, unknown>) { this.onmessage?.({ data }); }
  }
  type PoseApi = Api & {
    speechPoseAt: () => number | null;
    interrupt: () => void;
    feedSpeech: (s: Float32Array, rate: number, startAt: number) => void;
  };
  // the player asks for the sound at: audio clock - 110 ms speaker delay (default) + 30 ms lead for the lips
  const clockFor = (qMs: number) => (qMs - 30) / 1000 + 0.11;
  const PP = 21, AA = 2, EE = 6;
  const setup = () => {
    vi.stubGlobal('Worker', PoseWorker);
    const A = loadPlayer() as PoseApi, ctx = new FakeContext();
    A.attach(ctx, ctx.createGain(), { routeOwned: true });
    const w = PoseWorker.last!;
    const at = (qMs: number) => { ctx.currentTime = clockFor(qMs); return A.speechPoseAt(); };
    const sound = (id: number, ms: number, gen = 0) => w.say({ type: 'viseme', gen, id, ms });
    const covered = (ms: number, gen = 0) => w.say({ type: 'covered', gen, ms });
    return { A, ctx, w, at, sound, covered };
  };

  it('nothing known yet: the model cannot say', () => {
    const { at } = setup();
    expect(at(1000)).toBeNull();
  });

  it('shows the sound that is being heard, and nothing before the first sound or after the covered time', () => {
    const { at, sound, covered } = setup();
    sound(AA, 1000); covered(3000);
    expect(at(900)).toBeNull();           // before the first sound
    expect(at(1500)).toBe(AA);
    expect(at(3500)).toBeNull();          // the model has not heard that far yet: the loudness engine takes over
  });

  it('a pose is held for 150 ms, then the next sound is taken', () => {
    const { at, sound, covered } = setup();
    sound(AA, 1000); sound(12, 1050); covered(3000);   // "aa", then a faint "h" (tongue sounds barely show)
    expect(at(1000)).toBe(AA);
    expect(at(1100)).toBe(AA);            // the "h" began at 1050 but the pose is only 100 ms old
    expect(at(1200)).toBe(12);            // 200 ms old: free to change
  });

  it('a lip closure (p/b/m) may cut in after 90 ms, not before', () => {
    const { at, sound, covered } = setup();
    sound(AA, 1000); sound(PP, 1090); covered(3000);
    expect(at(1000)).toBe(AA);
    expect(at(1060)).toBe(AA);            // closure not heard yet (it starts at 1090 and the pose is 60 ms old)
    expect(at(1100)).toBe(PP);            // pose is 100 ms old, closure is due: cut in
  });

  it('a pose is chosen for the sound that matters most in the next 150 ms, not just the first one', () => {
    const { at, sound, covered } = setup();
    sound(12, 1000); sound(PP, 1020); covered(3000);   // a faint "h" followed at once by a lip closure
    expect(at(1000)).toBe(PP);
  });

  it('the newer sound replaces an older one at the same time', () => {
    const { at, sound, covered } = setup();
    sound(AA, 1000); sound(EE, 1000); covered(3000);
    expect(at(1500)).toBe(EE);
  });

  it('messages from before an interruption are ignored, new ones are taken', () => {
    const { A, at, sound, covered, w } = setup();
    sound(AA, 1000); covered(3000);
    expect(at(1500)).toBe(AA);
    A.interrupt();
    expect(at(1500)).toBeNull();          // forgotten
    sound(EE, 1000, 0); covered(3000, 0); // late messages from the old run
    expect(at(1500)).toBeNull();
    sound(EE, 1000, 1); covered(3000, 1); // the new run
    expect(at(1500)).toBe(EE);
    expect(w.posted.some((m) => m.type === 'reset')).toBe(true);
  });

  it('when the last audio has reached the speakers, the worker is asked once for the last sounds', () => {
    const { A, ctx, w } = setup();
    A.feedSpeech(Float32Array.from({ length: 480 }, () => 0.3), 24000, 1);   // plays from 1.00 s to 1.02 s
    const flushes = () => w.posted.filter((m) => m.type === 'flush').length;
    ctx.currentTime = 0.99; A.speechPoseAt(); expect(flushes()).toBe(0);
    ctx.currentTime = 1.01; A.speechPoseAt(); expect(flushes()).toBe(1);
    ctx.currentTime = 1.05; A.speechPoseAt(); expect(flushes()).toBe(1);
  });

  it('a failed model never gives a pose', () => {
    const { at, sound, covered, w } = setup();
    sound(AA, 1000); covered(3000);
    w.say({ type: 'error' });
    expect(at(1500)).toBeNull();
  });
});
