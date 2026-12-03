// GENERATED - do not edit. Bundled with esbuild from the talking-avatar project (src/visemeDetector.ts, visemeModel.ts,
// resampler.ts last changed at commit 6733a80) plus a small worker wrapper. MIT License, see LICENSE in this folder.
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // ../talking-avatar/src/resampler.ts
  var ZERO_CROSSINGS = 12;
  var PHASES = 128;
  var Resampler = class {
    // next output position, in `input` samples
    constructor(inRate, outRate) {
      __publicField(this, "step");
      // input samples per output sample
      __publicField(this, "half");
      // taps per side, in input samples
      __publicField(this, "kernels");
      __publicField(this, "input");
      __publicField(this, "pos");
      this.step = inRate / outRate;
      const cutoff = 0.9 * Math.min(inRate, outRate) / 2 / inRate;
      this.half = Math.ceil(ZERO_CROSSINGS / (2 * cutoff));
      this.kernels = Array.from({ length: PHASES }, (_, p) => {
        const frac = p / PHASES;
        return Float32Array.from({ length: 2 * this.half }, (_2, i) => {
          const d = i - this.half + 1 - frac;
          const x = 2 * cutoff * d;
          const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
          const w = 0.42 + 0.5 * Math.cos(Math.PI * d / this.half) + 0.08 * Math.cos(2 * Math.PI * d / this.half);
          return 2 * cutoff * sinc * w;
        });
      });
      this.input = new Float32Array(this.half - 1);
      this.pos = this.half - 1;
    }
    push(samples) {
      const input = new Float32Array(this.input.length + samples.length);
      input.set(this.input);
      input.set(samples, this.input.length);
      const out = [];
      const { half } = this;
      for (; ; ) {
        let base = Math.floor(this.pos);
        let phase = Math.round((this.pos - base) * PHASES);
        if (phase === PHASES) {
          base += 1;
          phase = 0;
        }
        if (base + half >= input.length) break;
        const kernel = this.kernels[phase];
        let sum = 0;
        for (let i = 0; i < kernel.length; i += 1) sum += kernel[i] * input[base - half + 1 + i];
        out.push(sum);
        this.pos += this.step;
      }
      const keep = Math.max(0, Math.floor(this.pos) - half + 1);
      this.input = input.slice(keep);
      this.pos -= keep;
      return Float32Array.from(out);
    }
  };

  // ../talking-avatar/src/visemeModel.ts
  function parseVisemeModel(buffer) {
    const headLen = new DataView(buffer).getUint32(0, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLen)));
    const tensors = {};
    for (const { name, shape, offset } of header.tensors) {
      tensors[name] = new Float32Array(buffer, 4 + headLen + offset * 4, shape.reduce((a, b) => a * b, 1));
    }
    return { ...header, tensors };
  }
  function melFilterbank({ SR, NFFT, N_MELS, FMIN, FMAX }) {
    const toMel = (f) => 2595 * Math.log10(1 + f / 700);
    const toHz = (m) => 700 * (10 ** (m / 2595) - 1);
    const step = (toMel(FMAX) - toMel(FMIN)) / (N_MELS + 1);
    const edges = Array.from({ length: N_MELS + 2 }, (_, i) => toHz(toMel(FMIN) + step * i));
    const bins = NFFT / 2 + 1;
    const fb = new Float32Array(N_MELS * bins);
    for (let m = 0; m < N_MELS; m += 1) {
      const [a, b, c] = [edges[m], edges[m + 1], edges[m + 2]];
      for (let k = 0; k < bins; k += 1) {
        const hz = k * SR / NFFT;
        fb[m * bins + k] = Math.max(0, Math.min((hz - a) / (b - a), (c - hz) / (c - b)));
      }
    }
    return fb;
  }
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i += 1) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len;
      const half = len / 2;
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < half; k += 1) {
          const wr = Math.cos(ang * k);
          const wi = Math.sin(ang * k);
          const vr = re[i + k + half] * wr - im[i + k + half] * wi;
          const vi = re[i + k + half] * wi + im[i + k + half] * wr;
          re[i + k + half] = re[i + k] - vr;
          im[i + k + half] = im[i + k] - vi;
          re[i + k] += vr;
          im[i + k] += vi;
        }
      }
    }
  }
  function matAdd(y, W, x, outs, ins, kernel, tap) {
    for (let o = 0; o < outs; o += 1) {
      let sum = 0;
      const row = o * ins * kernel + tap;
      for (let i = 0; i < ins; i += 1) sum += W[row + i * kernel] * x[i];
      y[o] += sum;
    }
  }
  var VisemeStream = class {
    constructor(m) {
      __publicField(this, "m", m);
      __publicField(this, "window");
      __publicField(this, "filters");
      __publicField(this, "frame");
      // ring of the last WIN samples
      __publicField(this, "filled", 0);
      __publicField(this, "sinceHop", 0);
      __publicField(this, "re");
      __publicField(this, "im");
      __publicField(this, "mel");
      __publicField(this, "history");
      // per block: last (kernel-1)*dilation+1 inputs, zero-initialised
      __publicField(this, "x");
      __publicField(this, "y");
      __publicField(this, "logits");
      const { WIN, NFFT, N_MELS, channels, kernel, dilations, classes } = m;
      this.window = Float32Array.from({ length: WIN }, (_, n) => 0.5 - 0.5 * Math.cos(2 * Math.PI * n / WIN));
      this.filters = melFilterbank(m);
      this.frame = new Float32Array(WIN);
      this.re = new Float64Array(NFFT);
      this.im = new Float64Array(NFFT);
      this.mel = new Float32Array(N_MELS);
      this.history = dilations.map((d) => Array.from({ length: (kernel - 1) * d + 1 }, () => new Float32Array(channels)));
      this.x = new Float32Array(channels);
      this.y = new Float32Array(channels);
      this.logits = new Float32Array(classes);
    }
    /** Feed 16 kHz samples; calls onFrame(visemeId) once per completed 10 ms frame. */
    push(samples, onFrame) {
      const { WIN, HOP } = this.m;
      for (const sample of samples) {
        this.frame.copyWithin(0, 1);
        this.frame[WIN - 1] = sample;
        this.filled = Math.min(WIN, this.filled + 1);
        this.sinceHop += 1;
        if (this.filled === WIN && this.sinceHop >= HOP) {
          this.sinceHop = 0;
          onFrame(this.step());
        }
      }
    }
    step() {
      const { NFFT, N_MELS, LOG_FLOOR, channels, kernel, dilations, classes, tensors: t } = this.m;
      const { re, im, mel } = this;
      re.fill(0);
      im.fill(0);
      for (let n = 0; n < this.frame.length; n += 1) re[n] = this.frame[n] * this.window[n];
      fft(re, im);
      const bins = NFFT / 2 + 1;
      for (let m = 0; m < N_MELS; m += 1) {
        let sum = 0;
        for (let k = 0; k < bins; k += 1) sum += this.filters[m * bins + k] * (re[k] * re[k] + im[k] * im[k]);
        mel[m] = (Math.log(sum + LOG_FLOOR) - t.mean[m]) / t.std[m];
      }
      let { x, y } = this;
      x.set(t["inp.bias"]);
      matAdd(x, t["inp.weight"], mel, channels, N_MELS, 1, 0);
      dilations.forEach((d, l) => {
        const hist = this.history[l];
        hist.push(hist.shift());
        hist[hist.length - 1].set(x);
        y.set(t[`blocks.${l}.bias`]);
        for (let k = 0; k < kernel; k += 1) {
          matAdd(y, t[`blocks.${l}.weight`], hist[hist.length - 1 - (kernel - 1 - k) * d], channels, channels, kernel, k);
        }
        for (let c = 0; c < channels; c += 1) y[c] = x[c] + Math.max(0, y[c]);
        [x, y] = [y, x];
      });
      [this.x, this.y] = [x, y];
      this.logits.set(t["out.bias"]);
      matAdd(this.logits, t["out.weight"], x, classes, channels, 1, 0);
      let best = 0;
      for (let c = 1; c < classes; c += 1) if (this.logits[c] > this.logits[best]) best = c;
      return best;
    }
  };

  // ../talking-avatar/src/visemeDetector.ts
  var MIN_RUN_FRAMES = 2;
  var SILENCE = 0;
  var PP = 21;
  var VisemeDetector = class {
    constructor(model2, inRate, startMs, onViseme) {
      __publicField(this, "model", model2);
      __publicField(this, "inRate", inRate);
      __publicField(this, "startMs", startMs);
      __publicField(this, "onViseme", onViseme);
      __publicField(this, "resampler");
      __publicField(this, "stream");
      __publicField(this, "frames", 0);
      __publicField(this, "last", -1);
      __publicField(this, "candidate", -1);
      __publicField(this, "candidateRun", 0);
      this.resampler = new Resampler(inRate, model2.SR);
      this.stream = new VisemeStream(model2);
    }
    push(samples) {
      this.stream.push(this.resampler.push(samples), (viseme) => this.onFrame(viseme));
    }
    /** Push silence through so the last sounds (held back by the model's lookahead) are reported. */
    flush() {
      const { lookahead, HOP, WIN, SR } = this.model;
      this.push(new Float32Array(Math.ceil(((lookahead + MIN_RUN_FRAMES) * HOP + WIN) * this.inRate / SR) + 64));
    }
    onFrame(viseme) {
      this.frames += 1;
      if (this.frames <= this.model.lookahead) return;
      this.candidateRun = viseme === this.candidate ? this.candidateRun + 1 : 1;
      this.candidate = viseme;
      if (viseme === this.last) return;
      if (this.candidateRun < MIN_RUN_FRAMES && !(viseme === PP && this.last === SILENCE)) return;
      this.last = viseme;
      const { lookahead, HOP, WIN, SR } = this.model;
      const first = this.frames - this.candidateRun;
      this.onViseme({ id: viseme, ms: this.startMs + ((first - lookahead) * HOP + WIN / 2) / SR * 1e3 });
    }
  };

  // worker wrapper
  var post = (m) => self.postMessage(m);
  var model = null;
  var detector = null;
  var endMs = 0;
  var gen = 0;
  var waiting = [];
  function finish() {
    if (!detector) return;
    detector.flush();
    detector = null;
    post({ type: "covered", gen, ms: endMs });
  }
  function handle(m) {
    if (m.type === "reset") {
      detector = null;
      return;
    }
    if (m.type === "flush") {
      if (m.gen === gen) finish();
      return;
    }
    if (m.type !== "audio" || !model) return;
    if (detector && (m.gen !== gen || Math.abs(m.startMs - endMs) > 5)) {
      if (m.gen === gen) finish();
      else detector = null;
    }
    gen = m.gen;
    if (!detector) {
      const runGen = gen;
      detector = new VisemeDetector(model, m.rate, m.startMs, (e) => post({ type: "viseme", gen: runGen, id: e.id, ms: e.ms }));
    }
    detector.push(m.samples);
    endMs = m.startMs + m.samples.length / m.rate * 1e3;
    const lagMs = ((model.lookahead + 2) * model.HOP + model.WIN / 2) / model.SR * 1e3;
    post({ type: "covered", gen, ms: endMs - lagMs });
  }
  self.onmessage = ({ data }) => {
    if (data.type === "load") {
      fetch(data.url).then((r) => {
        if (!r.ok) throw new Error("model " + r.status);
        return r.arrayBuffer();
      }).then((bin) => {
        model = parseVisemeModel(bin);
        waiting.splice(0).forEach(handle);
        post({ type: "ready" });
      }).catch((e) => post({ type: "error", message: String(e) }));
    } else if (!model) waiting.push(data);
    else handle(data);
  };
})();
