'use strict';
// Lip-sync core: audio frame -> jaw opening + lip shape. Pure JS, no browser APIs, so it is unit-testable in Node.
// Used by player.js in the browser and by test/lipsync.test.js.
(function (root) {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function createLipSync(opts = {}) {
    const sampleRate = opts.sampleRate || 48000;
    const cfg = {
      gateDb: -50,          // below this = silence
      rangeDb: 26,          // how far below the recent peak still counts as speech
      peakDecayDbPerSec: 12,
      maxOpen: 0.9,         // people rarely open fully while talking
      preSmoothMs: 20,      // light averaging only; heavy smoothing made the mouth late and hovering
      openHz: 5.5,          // jaw spring speed when opening
      closeHz: 7.5,         // closing is faster than opening (crisp closures between syllables)
      deadband: 0.02, // tiny changes below this are ignored (stops trembling without freezing)
      syllableDb: 9,        // a dip this far below the last ~0.25 s peak closes the mouth (syllable gaps)
      localDecayDbPerSec: 40,
      audioDelayMs: 110,     // player delays the AUDIBLE voice by this much so lips lead the sound slightly (like real faces)
      shapeMs: 160,         // "ee"/"oo" lip shape changes slowly
      maxSpeed: 6.5,        // jaw speed limit (open-units per second); real jaws open/close in ~120 ms
      closureMinMs: 40,     // a silence at least this long before a sound...
      plosiveHoldMs: 50,    // ...and starts with a burst: keep the lips sealed this long ("p", "b" pop open, not drift open)
      burstShare: 0.08,     // share of energy above 3.5 kHz that marks a plosive burst
      fvDb: 8,              // a hiss this far below the voice peak is a soft "f"/"v"/"th": lower lip tucks under the teeth
      nasalHoldMs: 30,      // "m": hold the lips together at least this long, even in fast speech
      nasalSpeed: 1.6,      // lips close faster than the jaw opens: speed boost while closing for "m"
      ...opts.cfg,
    };
    let peakDb = -50, localDb = -50, target = 0, jaw = 0, vel = 0, ee = 0, oo = 0, fv = 0, held = 0, hist = [0, 0, 0], closedMs = 0, holdMs = 0, nasalMs = 0, fvRun = 0;

    // Goertzel-style band power over a few frequencies (cheap; no FFT library needed)
    function band(frame, f0, f1, step) {
      let total = 0; const n = frame.length;
      for (let f = f0; f <= f1; f += step) {
        const w = 2 * Math.PI * f / sampleRate, c = 2 * Math.cos(w);
        let s1 = 0, s2 = 0;
        for (let i = 0; i < n; i++) { const s0 = frame[i] + c * s1 - s2; s2 = s1; s1 = s0; }
        total += s1 * s1 + s2 * s2 - c * s1 * s2;
      }
      return total;
    }

    // frame: Float32Array of recent samples (about 20 ms+). Returns raw targets.
    let hann = null, wbuf = null; const dbg = {};
    function features(frame, dtMs) {
      let sq = 0; for (let i = 0; i < frame.length; i++) sq += frame[i] * frame[i];
      if (!hann || hann.length !== frame.length) {
        hann = new Float32Array(frame.length); wbuf = new Float32Array(frame.length);
        for (let i = 0; i < frame.length; i++) hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (frame.length - 1));
      }
      for (let i = 0; i < frame.length; i++) wbuf[i] = frame[i] * hann[i];
      const db = 20 * Math.log10(Math.sqrt(sq / frame.length) + 1e-9);
      peakDb = Math.max(db, peakDb - cfg.peakDecayDbPerSec * dtMs / 1000);
      localDb = Math.max(db, localDb - cfg.localDecayDbPerSec * dtMs / 1000);
      const rel = db - peakDb, local = db - localDb;
      if (db < cfg.gateDb || rel < -cfg.rangeDb) return { open: 0, ee: 0, oo: 0, db };
      const level = Math.pow(clamp((rel + cfg.rangeDb) / (cfg.rangeDb - 2), 0, 1), 1.2);
      const syllable = clamp((local + cfg.syllableDb) / cfg.syllableDb, 0, 1);   // 1 at a syllable peak, 0 in a dip
      const open = level * syllable * cfg.maxOpen;
      // Vowel shape from formant bands (where the voice energy sits):
      //   "ee"/"e": strong 1.7-2.8 kHz (high F2), weak 600-1000 Hz (low F1)  -> wide lips, less jaw
      //   "oo"/"o": almost nothing above 1.7 kHz (low F2), F1 not high       -> rounded lips, small opening
      //   "ah":     strong 600-1000 Hz (high F1)                              -> open jaw
      const f1lo = band(wbuf, 250, 550, 50), f1hi = band(wbuf, 600, 1000, 50), f2hi = band(wbuf, 1700, 2800, 100);
      const high = band(wbuf, 3500, 8000, 900);
      const dB = (x, y) => 10 * Math.log10((x + 1e-12) / (y + 1e-12));
      const r2 = dB(f2hi, f1lo), r1 = dB(f1hi, f1lo);
      const hiShare = high / (f1lo + f1hi + f2hi + high + 1e-12);
      if (opts.debug) Object.assign(dbg, { r1, r2, hiShare, rel });
      if (hiShare > 0.4) {                                  // hiss: teeth showing, small opening
        // "f"/"v"/"th" = weak AND broadband (real energy left at 1.7-2.8 kHz); "s" puts nearly all its energy up high.
        // Loudness alone is not enough: a quiet "s" after a loud vowel must stay an "s".
        const fv = rel < -cfg.fvDb && hiShare < 0.85 && r2 < 22 ? 1 : 0;
        return { open: open * (fv ? 0.3 : 0.55), ee: fv ? 0 : 0.4, oo: 0, db, burst: hiShare, fv };
      }
      // "m" (and "n") murmur: voiced, but all energy near 250 Hz, nothing at 600-1000 Hz or 1.7-2.8 kHz.
      // ("oo" also has a low F1 but keeps its F2 near 870 Hz, so r1 stays above -15 dB.)
      if (r1 < -15 && r2 < -40 && hiShare < 0.02) return { open: 0, ee: 0, oo: 0, db, burst: hiShare, nasal: 1 };
      const eeS = clamp((r2 + 24) / 8, 0, 1) * clamp((-r1 - 1) / 6, 0, 1);
      const ooS = clamp((-r2 - 22) / 6, 0, 1) * clamp((6 - r1) / 6, 0, 1);
      const shapedOpen = open * (1 - 0.25 * eeS - 0.4 * ooS);                          // spread / rounded lips open less
      return { open: shapedOpen, ee: eeS * 0.6, oo: ooS * 0.8, db, burst: hiShare };
    }

    // Advance the jaw by dtMs toward the latest features. Critically damped spring = smooth, no overshoot.
    function step(feat, dtMs) {
      const dt = Math.min(dtMs, 100) / 1000;
      // middle of the last 3 frames: a single-frame dip or spike (~33 ms) is ignored, like a real jaw would
      hist.shift(); hist.push(feat.open);
      const med = [...hist].sort((p, q) => p - q)[1];
      const a = 1 - Math.exp(-dtMs / cfg.preSmoothMs);
      const smoothed = target + (med - target) * a;
      // continuous hysteresis: follow the target, but ignore wiggles smaller than the deadband
      if (smoothed > held + cfg.deadband) held = smoothed - cfg.deadband;
      else if (smoothed < held - cfg.deadband) held = smoothed + cfg.deadband;
      target = smoothed;
      // lips sealed before a sound that follows a silence: hold them shut briefly, then let them pop open.
      // The voice is delayed 110 ms, so this seal is still on screen when the "p"/"b"/"m" is heard.
      if (feat.open < 0.05) closedMs += dtMs;
      else {
        // a 'p'/'b' release is a short noise burst: lots of high-frequency energy right at the onset.
        // A vowel after a pause has almost none, so its mouth opens straight away.
        // a hiss ("s", "sh", "f": high share > 0.4) is NOT a burst: those keep teeth showing, lips apart
        const b = feat.burst || 0;
        if (closedMs >= cfg.closureMinMs && feat.open > 0.05 && b > cfg.burstShare && b <= 0.4) holdMs = cfg.plosiveHoldMs;
        if (feat.open > 0.2) closedMs = 0;
      }
      if (feat.nasal) { holdMs = Math.max(holdMs, cfg.nasalHoldMs); nasalMs = cfg.nasalHoldMs + 40; }   // "m": lips meet, even in fast speech
      const boost = nasalMs > 0 ? cfg.nasalSpeed : 1; nasalMs = Math.max(0, nasalMs - dtMs);
      let goal = med === 0 && target < 0.05 ? 0 : held;
      if (holdMs > 0) { goal = 0; holdMs -= dtMs; }
      const w = 2 * Math.PI * (goal > jaw ? cfg.openHz : cfg.closeHz * boost);
      // semi-implicit integration, sub-stepped for stability at low frame rates
      const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
      for (let i = 0; i < n; i++) {
        vel += (w * w * (goal - jaw) - 2 * w * vel) * h;
        vel = clamp(vel, -cfg.maxSpeed * boost, cfg.maxSpeed);
        jaw += vel * h;
      }
      if (jaw < 0) { jaw = 0; vel = 0; }
      if (jaw > 1) { jaw = 1; vel = 0; }
      const k = 1 - Math.exp(-dtMs / cfg.shapeMs);
      ee += (feat.ee - ee) * k; oo += (feat.oo - oo) * k;
      // f/v lip tuck: only after 2 frames in a row (one mixed frame at a vowel/"s" boundary is not an "f"), then quick in/out
      fvRun = feat.fv ? fvRun + 1 : 0;
      fv += ((fvRun >= 2 ? 1 : 0) - fv) * (1 - Math.exp(-dtMs / 25));
      // seal = lips are being pressed shut for "m" or held shut for "p"/"b": the mouth filter lets them close fast
      return { jaw, ee, oo, fv, seal: holdMs > 0 || nasalMs > 0 };
    }

    function reset() { closedMs = 0; holdMs = 0; hist = [0, 0, 0]; peakDb = -50; localDb = -50; target = 0; jaw = 0; vel = 0; ee = 0; oo = 0; fv = 0; held = 0; nasalMs = 0; fvRun = 0; }
    return { features, step, reset, cfg, dbg };
  }

  // Mouth filter: sits between the lip engine and the face pictures. It works in LADDER STEPS (one step = one
  // picture on the open_1..open_N ladder), because a jump of several pictures in one frame is what looks like shaking.
  //   - hard cap: at most maxUp / maxDown steps per 30 fps frame (scaled by frame time, so 20 fps phones move the same speed)
  //   - "m"/"p"/"b" (seal from the lip engine): lips may close faster, so a fast "m" still meets
  //   - dead zone: a tiny move that would turn the mouth round (open -> close -> open) is ignored; it reads as trembling
  // Shapes are never added up: the filter only moves one number (the opening); the player blends the two nearest pictures.
  function createMouthFilter(opts = {}) {
    const cfg = { steps: 12, maxUp: 1, maxDown: 1, maxSeal: 3, deadSteps: 0.35, frameMs: 1000 / 30, ...opts };
    let y = 0, dir = 0;
    function step(x, dtMs, seal) {
      const s = 1 / Math.max(1, cfg.steps), k = clamp(dtMs, 0, 60) / cfg.frameMs;
      if (x < 0.5 * s) x = 0;                 // under half a picture = closed (the dead zone must never hold the lips apart)
      let d = clamp(x, 0, 1) - y;
      const sg = Math.sign(d);
      // dead zone only for turnarounds that are small AND not a real closure (target 0 always closes)
      if (sg && dir && sg !== dir && Math.abs(d) < cfg.deadSteps * s && x > 0) d = 0;
      const up = cfg.maxUp * s * k, down = (seal ? Math.max(cfg.maxDown, cfg.maxSeal) : cfg.maxDown) * s * k;
      d = clamp(d, -down, up);
      if (Math.abs(d) > 1e-6) dir = Math.sign(d);
      y = clamp(y + d, 0, 1);
      return y;
    }
    function reset() { y = 0; dir = 0; }
    return { step, reset, cfg, get value() { return y; } };
  }

  // Slow-phone check for the player: the slowest 5% (p95) of recently drawn frames, in ms.
  // record(dtMs, prevFrameMs, frameMs): dtMs = time since the last drawn frame; prevFrameMs / frameMs = the frame time the
  //   player aimed for at the last draw and at this one. The SLOWER of the two labels the gap, so a busy->idle or
  //   idle->busy change (a 66 ms gap on purpose) is skipped, and a 30<->20 fps change still counts (ai-review P2 27 Nov).
  //   - Idle frames (15 fps, 66 ms ON PURPOSE) are skipped: counting them made every quiet spell look like a slow phone.
  //   - Frames aimed at 30 OR 20 fps are both kept: if only 30 fps frames counted, the reading could never update once
  //     the player had dropped to 20 fps, so one short stall kept the avatar at 20 fps for the rest of the interview.
  // update(nowMs) -> the talking frame rate to aim for (30 or 20), called about once a second:
  //   - p95 above slowMs (55 ms) -> 20 fps, and STAY there for dwellMs (60 s first time) so a borderline phone does not
  //     flip 30 <-> 20 every few seconds (battery and load churn, Codex P2 27 Nov 2026).
  //   - after the dwell it tries 30 fps again with a fresh reading; if it is slow again within resetAfterMs the next
  //     dwell doubles (up to maxDwellMs, 5 min). After resetAfterMs (5 min) at 30 fps the dwell is back to 60 s.
  function createFpsGuard(opts = {}) {
    const cfg = { maxSamples: 150, minSamples: 30, idleFrameMs: 60, slowMs: 55, dwellMs: 60000, maxDwellMs: 300000,
                  resetAfterMs: 300000, ...opts };
    let times = [];
    // Clock = time ON SCREEN only: update() runs about once a second while drawing, so a gap longer than 2 s (hidden tab,
    // paused tile) counts as 2 s. Hidden time must not use up the dwell (Codex P2, 27 Nov 2026).
    let count = 0, slow = false, slowSince = 0, fastSince = 0, dwell = cfg.dwellMs, activeMs = 0, lastNow = null;
    function record(dtMs, prevFrameMs, frameMs = prevFrameMs) {
      frameMs = Math.max(prevFrameMs, frameMs);
      if (!(dtMs >= 0) || !isFinite(dtMs) || !(frameMs < cfg.idleFrameMs)) return;
      times.push(dtMs); count++;
      if (times.length > cfg.maxSamples) times.shift();
    }
    function p95() {
      if (times.length < cfg.minSamples) return 0;
      const s = [...times].sort((a, b) => a - b);
      return s[Math.floor(s.length * 0.95)];
    }
    function update(wallMs) {
      if (!isFinite(wallMs)) return slow ? 20 : 30;
      if (lastNow !== null) activeMs += clamp(wallMs - lastNow, 0, 2000);
      lastNow = wallMs;
      const nowMs = activeMs;
      if (slow) {
        if (nowMs - slowSince >= dwell) { slow = false; fastSince = nowMs; times = []; dwell = Math.min(dwell * 2, cfg.maxDwellMs); }
      } else {
        if (nowMs - fastSince >= cfg.resetAfterMs) dwell = cfg.dwellMs;      // long good spell: forget earlier relapses
        if (p95() > cfg.slowMs) { slow = true; slowSince = nowMs; }
      }
      return slow ? 20 : 30;
    }
    return { record, p95, update, cfg, get count() { return count; }, get slow() { return slow; }, get dwellMs() { return dwell; } };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createLipSync, createMouthFilter, createFpsGuard };
  else { root.createLipSync = createLipSync; root.createMouthFilter = createMouthFilter; root.createFpsGuard = createFpsGuard; }
})(typeof self !== 'undefined' ? self : this);
