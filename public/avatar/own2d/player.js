'use strict';
// CareerBOT 2D interviewer player: one base photo + mouth/eye patches, blended in time with the voice.
// No WebGL, no server GPU. Runs on plain <canvas> 2D. Lip-sync logic lives in lipsync.js (unit-tested).
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('face');
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  // Embedded use (careerbot-web): window.CareerBOTAvatarConfig = { base: '/avatar/own2d/', embedded: true, name }
  // set before this script loads. Embedded pages ignore the page's own URL options (?assets, ?name, ?hd ...).
  const CFG = window.CareerBOTAvatarConfig || {};
  const BASE = CFG.base || '';
  const params = CFG.embedded ? new URLSearchParams('') : new URLSearchParams(location.search);
  let ASSETS = BASE + (params.get('assets') || 'assets').replace(/\/$/, '') + '/';
  // The demo voice lives only in the normal set (it is not a picture), whichever picture set is chosen.
  const DEMO_VOICE = BASE + (params.get('assets') || 'assets').replace(/\/$/, '') + '/demo_voice.wav';
  // Sharp 2x pictures only where they show: big screens on a good connection. Phones keep the small set.
  function wantHD() {
    if (params.get('assets')) return false;
    const c = navigator.connection || {};
    if (c.saveData || /(^|-)2g|3g/.test(c.effectiveType || '')) return false;
    const w = (canvas && canvas.parentElement ? canvas.parentElement.clientWidth : innerWidth) * (window.devicePixelRatio || 1);
    return w > 1400 || params.get('hd') === '1';   // ?hd=1 = manual test override only
  }
  // jaw ladder: closed + up to 16 opening steps (each face set ships as many as it needs; more steps = smaller jumps)
  const LADDER = ['base_closed', ...Array.from({ length: 16 }, (_, i) => 'open_' + (i + 1))];
  const MOUTHS = [...LADDER, 'mouth_slight', 'mouth_ah', 'mouth_ee', 'mouth_oo', 'mouth_oh', 'mouth_fv', 'mouth_smile'];
  const LABEL = { mouth_smile: 'smile', base_closed: 'closed', mouth_slight: 'slight', mouth_ah: 'ah', mouth_ee: 'ee', mouth_oo: 'oo', mouth_oh: 'oh', mouth_fv: 'f/v' };
  for (let i = 1; i <= 8; i++) LABEL['open_' + i] = 'open ' + i;
  let FRAME_MS = 1000 / 30;               // 30 fps while talking; adaptive below (battery on budget phones)

  let meta, base, patches = {}, available = [], ladder = [], fallback = false, layers = null;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let weights = {}, target = 'base_closed', heldShape = null;
  let blink = 0, nextBlinkAt = 0, blinkStart = -1;
  let lastDraw = 0, frameTimes = [], lastRateMs = 1000 / 30, fps = 0, p95 = 0, frameCount = 0, rafId = 0;
  const fpsGuard = typeof createFpsGuard === 'function' ? createFpsGuard() : null;   // lipsync.js; slow-phone check
  let capFps = 30;                         // talking frame rate chosen by fpsGuard.update() once a second

  // ---------- telemetry (numbers only: never audio, text or images) ----------
  const T0 = performance.now();
  const tele = { loadMs: null, set: null, kb: null, shapes: 0, fallback: false, fallbackReason: null, errors: [], fpsP50: null, fpsP95ms: null };
  const teleListeners = [];
  let teleOn = params.get('telemetry') !== '0';
  function emit(ev) {
    if (!teleOn) return;
    const e = { ...ev, t: Math.round(performance.now() - T0) };
    for (const fn of teleListeners) { try { fn(e); } catch (err) { /* a bad listener must not break the avatar */ } }
  }
  function teleError(code) { if (teleOn && tele.errors.length < 20) tele.errors.push(code); emit({ type: 'error', code }); }
  function setStatus(t) { const el = $('status'); if (el) el.textContent = t; }
  function setState(t) { const el = $('state'); if (el) el.textContent = t; }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function loadImage(src) {
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Could not load ' + src)); im.src = src; });
  }

  // Never cut the head: always fit the picture's HEIGHT to the stage.
  // Wide screen -> whole picture, blurred room fills the sides. Narrow screen (phone) -> sides cropped, face centred.
  function fitStage() {
    const el = document.getElementById('face') || document.getElementById('fallback');
    const stage = el && el.parentElement; if (!stage || !meta) return;
    const stageAspect = stage.clientWidth / Math.max(1, stage.clientHeight), imgAspect = meta.width / meta.height;
    const faceX = meta.pivot ? (meta.pivot.x / meta.width) * 100 : 50;
    let mask = 'none';
    if (stageAspect >= imgAspect) {
      el.style.objectFit = 'contain'; el.style.objectPosition = '50% 50%';
      // soften the photo's left/right edges into the blurred room so there is no hard line
      const side = (1 - imgAspect / stageAspect) / 2 * 100, fade = 3;
      if (side > 0.5) mask = `linear-gradient(to right, transparent ${side.toFixed(2)}%, #000 ${(side + fade).toFixed(2)}%, #000 ${(100 - side - fade).toFixed(2)}%, transparent ${(100 - side).toFixed(2)}%)`;
    } else { el.style.objectFit = 'cover'; el.style.objectPosition = faceX.toFixed(1) + '% 50%'; }
    el.style.maskImage = mask; el.style.webkitMaskImage = mask;
    fitCaption(el, stage);
  }

  // Keep the caption below the chin. Short screens (phone sideways): smaller caption, pushed to the bottom edge.
  function fitCaption(el, stage) {
    const cap = document.getElementById('caption'); if (!cap || !meta) return;
    const W = stage.clientWidth, H = stage.clientHeight, iw = meta.width, ih = meta.height;
    const sc = el.style.objectFit === 'cover' ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih);
    const chinY = (H - ih * sc) / 2 + (meta.pivot ? meta.pivot.y : ih * 0.77) * sc;   // chin line in stage pixels
    cap.classList.remove('compact'); cap.style.bottom = '';
    let room = H - chinY - cap.offsetHeight;
    if (room < 12) { cap.classList.add('compact'); room = H - chinY - cap.offsetHeight; }
    cap.style.bottom = Math.max(4, Math.min(24, room / 2)).toFixed(0) + 'px';
  }
  const resizeObs = window.ResizeObserver && canvas ? new ResizeObserver(() => fitStage()) : null;
  if (resizeObs) resizeObs.observe(canvas.parentElement);
  window.addEventListener('resize', fitStage);
  function setStageFill(src) {                       // blurred room behind the picture on wide screens
    const fill = document.getElementById('stageFill'); if (!fill) return;
    fill.onerror = () => { fill.style.display = 'none'; };
    fill.src = src;
  }

  // If anything fails (no canvas, missing files, slow network), show a still photo: the voice and captions keep working.
  function showFallback(reason, code = 'unknown') {
    fallback = true; if (teleOn) { tele.fallback = true; tele.fallbackReason = code; }
    emit({ type: 'fallback', code });
    if (CFG.embedded) {                                  // inside a page that has its own still photo: just step aside
      if (canvas) canvas.remove();
      const fill = document.getElementById('stageFill'); if (fill) fill.remove();
      setStatus('Still image mode: ' + reason);
      return;
    }
    const img = document.createElement('img');
    img.src = ASSETS + 'base.webp'; img.onerror = () => { img.onerror = null; img.src = ASSETS + 'base.jpg'; };
    img.alt = 'AI interviewer'; img.id = 'fallback';
    img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
    if (canvas) canvas.replaceWith(img);
    fitStage();
    setStatus('Still image mode: ' + reason);
  }

  // The mouth pictures also redraw the neck, with slightly different edges, so the neck shifted while talking. Keep only
  // the part inside meta.mouthClip (picture pixels), with a soft edge, minus meta.mouthHoles ([x, y, radius]: marks
  // painted into some pictures). The clip runs just OUTSIDE the moving jaw line: cutting across it left the jaw half
  // moved. The edge blur is drawn as a shadow of an off-canvas shape, which also works where canvas filters do not.
  function clipPatch(img, p, points, holes = []) {
    try {
      const make = () => { const c = document.createElement('canvas'); c.width = p.w; c.height = p.h; return c; };
      const mask = make(), m = mask.getContext('2d'), off = 4 * p.w;
      m.shadowColor = '#000'; m.shadowBlur = 6; m.shadowOffsetX = off;
      m.beginPath();
      points.forEach(([x, y], i) => m[i ? 'lineTo' : 'moveTo'](x - p.x - off, y - p.y));
      m.closePath(); m.fill();
      m.globalCompositeOperation = 'destination-out';
      for (const [x, y, r] of holes) { m.beginPath(); m.arc(x - p.x - off, y - p.y, r, 0, 2 * Math.PI); m.fill(); }
      const out = make(), g = out.getContext('2d');
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(mask, 0, 0);
      return out;
    } catch (e) { return img; }                              // very old browser: unclipped picture
  }

  async function load() {
    if (!ctx) { showFallback('this browser cannot draw the animation', 'no_canvas'); return; }
    if (wantHD()) {
      try { const r = await fetch(BASE + 'assets_hd/patches.json'); if (r.ok) { meta = await r.json(); ASSETS = BASE + 'assets_hd/'; } } catch (e) { /* keep normal set */ }
    }
    if (!meta) meta = await (await fetch(ASSETS + 'patches.json')).json();
    const files = Object.entries(meta.patches);
    // load everything in parallel (faster on slow networks)
    const [b, ...imgs] = await Promise.all([loadImage(ASSETS + (meta.base || 'base.jpg')),
      ...files.map(([n, p]) => loadImage(ASSETS + (p.file || n + '.png')))]);
    base = b;
    files.forEach(([n, p], i) => { patches[n] = { ...p, img: p.group === 'mouth' && meta.mouthClip ? clipPatch(imgs[i], p, meta.mouthClip, meta.mouthHoles) : imgs[i] }; });
    // optional layers: person cut-out + background, so the head can sway while the room stays still
    if (meta.layers) {
      try {
        const [person, bg] = await Promise.all([loadImage(ASSETS + meta.layers.person), loadImage(ASSETS + meta.layers.background)]);
        layers = { person, bg, pivot: meta.pivot || { x: meta.width / 2, y: meta.height * 0.75 } };
        splitPerson(layers, meta.height);
        setStageFill(ASSETS + meta.layers.background);
      } catch (e) { layers = null; /* no sway, still works */ }
    }
    canvas.width = meta.width; canvas.height = meta.height;
    fitStage();
    available = MOUTHS.filter((m) => patches[m]);
    // jaw ladder: fine steps if generated, else the 3 basic shapes
    ladder = LADDER.filter((m) => patches[m]);
    if (ladder.length < 4) ladder = ['base_closed', 'mouth_slight', 'mouth_ah'].filter((m) => patches[m]);
    else available = available.filter((m) => m !== 'mouth_slight' && m !== 'mouth_ah');
    if (!patches.base_closed || ladder.length < 2) throw new Error('avatar files incomplete');
    for (const m of available) weights[m] = m === 'base_closed' ? 1 : 0;
    ctx.drawImage(base, 0, 0);
    buildShapeButtons();
    const kb = performance.getEntriesByType('resource').filter((e) => e.name.includes(ASSETS.startsWith('/') ? ASSETS : '/' + ASSETS) && !e.name.endsWith('.wav') && !e.name.endsWith('.jpg'))
      .reduce((s, e) => s + (e.encodedBodySize || e.transferSize || 0), 0) / 1024;
    if ($('kb')) $('kb').textContent = kb ? kb.toFixed(0) : '-';
    setStatus(`Loaded ${available.length} mouth shapes${patches.eyes_closed ? ' + blink' : ''}.`);
    scheduleBlink(performance.now());
    if (destroyed) return;                                   // page closed while files were loading
    if (teleOn) Object.assign(tele, { loadMs: Math.round(performance.now() - T0), set: ASSETS.includes('hd') ? 'hd' : 'phone', kb: Math.round(kb) || null, shapes: available.length });
    emit({ type: 'load', ms: tele.loadMs, set: tele.set, kb: tele.kb, shapes: tele.shapes });
    rafId = requestAnimationFrame(frame);
  }

  function buildShapeButtons() {
    const box = $('shapes'); if (!box) return;
    for (const m of available) {
      const b = document.createElement('button'); b.textContent = LABEL[m] || m; b.setAttribute('aria-pressed', 'false');
      b.onclick = () => {
        heldShape = heldShape === m ? null : m;
        for (const x of box.children) { const on = x === b && heldShape === m; x.setAttribute('aria-pressed', String(on)); x.classList.toggle('primary', on); }
      };
      box.appendChild(b);
    }
  }

  // ---------- audio ----------
  // The avatar never plays sound itself in production: it LISTENS to the page's existing voice node.
  // attach() puts a short delay on the audible path so the lips (which need ~70 ms to react) lead the voice.
  let lips = null, analyser = null, timeBuf = null, link = null, destroyed = false, lastQuestion = '', lastClosing = '';
  const CLOSING_RE = /\b(thank you for your time|thanks for your time|all the best|good luck|goodbye|good bye|have a (great|good|nice) day)\b/i;
  // Test-page tuning (sliders). Defaults = production behaviour.
  // glanceMode (eyes, since 27 Nov 2026):
  //   'human'  (default) = like a real interviewer on a video call: eye contact most of the time; while listening a rare,
  //            slow look DOWN as if noting (at most every 15-20 s); while speaking at most ONE slow, small look down at the
  //            start of a turn (as if recalling); gentle look up-aside while thinking. No sideways looks (see below).
  //            Every look-away is small and slow (300 ms ease), never a fast left-right dart.
  //   'off'    = eye contact only: always looks straight at the student, thinking included (careerbot-web uses this).
  //   'legacy' = the old random glances (quick 90 ms darts left/right/down every 5-10 s).
  // warmth: 1 = greeting smile on the first sentence, acknowledgement smile + nod when the student finishes an answer,
  //         warm smile on the closing line (react('closing') or a goodbye caption). 0 = old smiles only.
  // steady: 1 = mouth filter on (at most mouthCap mouth pictures per 30 fps frame, default 1.25); 0 = old direct mouth (for comparison only).
  // Test page: ?glanceMode=off|legacy, ?warmth=0, ?steady=0. Embedded pages: CareerBOTAvatarConfig.glanceMode / .warmth / .steady.
  const GLANCE_MODES = ['human', 'off', 'legacy'];
  // mouthCap: mouth pictures per 30 fps frame (1.25 = default; 1 = smoothest but under-articulated; 1.5 = livelier)
  // leadMs: how much later the voice is heard than the lips see it (default = lipsync.js audioDelayMs, 110 ms)
  const TUNE_DEFAULT = { voice: 1, mouth: 1, open: 1, leadMs: typeof createLipSync === 'function' ? createLipSync({}).cfg.audioDelayMs : 110, volume: 1, glanceMode: 'human', warmth: 1, steady: 1, mouthCap: 1.25 };
  const num = (v, d) => (v === undefined || v === null || v === '' || !isFinite(+v) ? d : +v);
  const pickMode = (v) => (GLANCE_MODES.includes(String(v).toLowerCase()) ? String(v).toLowerCase() : 'human');
  TUNE_DEFAULT.glanceMode = pickMode(CFG.glanceMode ?? params.get('glanceMode'));
  TUNE_DEFAULT.warmth = num(CFG.warmth ?? params.get('warmth'), 1);
  TUNE_DEFAULT.steady = num(CFG.steady ?? params.get('steady'), 1);
  TUNE_DEFAULT.mouthCap = clamp(num(CFG.mouthCap ?? params.get('mouthCap'), 1.25), 0.5, 3);
  const tune = { ...TUNE_DEFAULT };
  let baseSpring = null;
  function applyMouthSpeed() {
    if (!lips) return;
    if (!baseSpring) baseSpring = { openHz: lips.cfg.openHz, closeHz: lips.cfg.closeHz, maxSpeed: lips.cfg.maxSpeed };
    lips.cfg.openHz = baseSpring.openHz * tune.mouth;
    lips.cfg.closeHz = baseSpring.closeHz * tune.mouth;
    lips.cfg.maxSpeed = baseSpring.maxSpeed * tune.mouth;
  }

  // opts.routeOwned = true: the page did NOT connect sourceNode to the speakers; the avatar owns that route (recommended).
  // Without it, the avatar assumes sourceNode -> destination exists and moves that one route behind the delay.
  // Returns a disposer for THIS link only: an old caller's cleanup after a re-attach must not tear down the new link.
  // After destroy() attach links nothing; with routeOwned the plain speaker route is kept so the voice is never silent.
  function attach(context, sourceNode, opts = {}) {
    detach();
    if (!context || !sourceNode || context.state === 'closed') return () => {};
    if (destroyed) {
      if (opts.routeOwned) { try { sourceNode.connect(context.destination); } catch (e) { /* context gone */ } }
      return () => {};
    }
    try { return attachInner(context, sourceNode, opts); }
    catch (e) {
      // never leave the voice silent: fall back to the plain speaker route
      try { sourceNode.connect(context.destination); } catch (e2) { /* context gone */ }
      link = null; analyser = null; lips = null; setStatus('Avatar audio link failed; voice unaffected'); teleError('audio_link_failed');
      return () => {};
    }
  }
  function attachInner(context, sourceNode, opts) {
    const delayMs = opts.delayAudible === false ? 0 : (opts.delayMs ?? tune.leadMs);   // setTune({ leadMs }) before attach counts
    analyser = context.createAnalyser();
    analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0;
    timeBuf = new Float32Array(analyser.fftSize);
    // opts.analyserSource: listen to a node BEFORE the page's mute gain, so muting the voice
    // does not freeze the mouth. Default: listen to sourceNode itself.
    const listenNode = opts.analyserSource || sourceNode;
    // The loudness engine must see the voice about when it is HEARD (plus a small lead for the lips). The tap is taken before
    // the audible delay and, with the speakers' own latency, that made the fallback mouth move ~165 ms ahead of the words.
    const analyserDelay = context.createDelay(1);
    analyserDelay.delayTime.value = Math.max(0, delayMs - 30) / 1000;
    listenNode.connect(analyserDelay); analyserDelay.connect(analyser);   // listen only: nothing here reaches the speakers
    let delay = null;
    if (delayMs > 0) {
      // Always drop a direct route first: the page's own (routeOwned false) or the one an earlier detach() restored
      // (routeOwned true). Skipping it for routeOwned made attach -> detach -> attach play the voice twice.
      try { sourceNode.disconnect(context.destination); } catch (e) { /* was not connected directly */ }
      delay = context.createDelay(1);
      delay.delayTime.value = delayMs / 1000;
      sourceNode.connect(delay); delay.connect(context.destination);   // still ONE audible route, just later
    } else if (opts.routeOwned) {
      sourceNode.connect(context.destination);
    }
    lips = createLipSync({ sampleRate: context.sampleRate });
    applyMouthSpeed();
    startSpeechModel();                                    // load now, so it is ready before the first words
    const myLink = link = { context, sourceNode, listenNode, delay, delayMs, analyserDelay };
    return () => { if (link === myLink) detach(); };
  }

  function detach() {
    if (!link) return;
    const { context, sourceNode, listenNode, delay, analyserDelay } = link;
    try { listenNode.disconnect(analyserDelay); analyserDelay.disconnect(); } catch (e) { /* already gone */ }
    if (delay) {
      try { sourceNode.disconnect(delay); } catch (e) { /* already gone */ }
      try { delay.disconnect(); } catch (e) { /* already gone */ }
      try { sourceNode.connect(context.destination); } catch (e) { /* context closed */ }   // restore the original direct route
    }
    link = null; analyser = null; lips = null;
    resetSpeech();
  }

  // Page unmount / navigation: stop everything and release memory. Safe to call twice.
  function destroy() {
    destroyed = true; playGen++;                          // cancels a demo stream that is still loading
    detach();
    if (speech) closeSpeechWorker(speech);
    speech = null;
    if (rafId) cancelAnimationFrame(rafId); rafId = 0;
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', fitStage); if (resizeObs) resizeObs.disconnect();
    if (demo) { stopDemo(); try { demo.ctx.close(); } catch (e) { /* closed */ } demo = null; }
    patches = {}; layers = null; base = null; available = []; ladder = [];
  }

  // interviewer_interrupted / end of interview: close the mouth now and forget old loudness.
  function interrupt() { resetSpeech(); if (lips) lips.reset(); if (mouthFilter) mouthFilter.reset(); jaw = 0; closingPending = greetPending = false; setState('Listening'); }

  function analyse(dt) {
    if (!analyser || !lips) return { open: 0, ee: 0, oo: 0 };
    analyser.getFloatTimeDomainData(timeBuf);
    return lips.features(timeBuf, dt);
  }

  // ---------- speech sounds ----------
  // The page hands over each piece of interviewer audio with the time it is scheduled to play (feedSpeech). A trained
  // model in a worker (visemes/) names the sounds in it, so the mouth can show the sound being HEARD instead of guessing
  // from loudness. Whenever the model has nothing for this moment (no Worker, still loading, failed, audio not fed),
  // updateMouth falls back to the loudness-based engine in lipsync.js.
  const VISEME_LEAD_MS = 30;    // lips move this much before the sound, like a real speaker (and one frame of display lag)
  const SPEECH_LOAD_MS = 20000; // not ready by then: give up, so audio does not pile up in a stalled worker
  let speech = null;            // { worker, gen, events: [{ ms, id }], env: [{ ms, db }], q, covered, end, flushed, failed, ready, timer }

  function startSpeechModel() {
    if (speech || destroyed || typeof Worker !== 'function') return;
    const s = speech = { worker: null, gen: 0, events: [], env: [], q: 0, covered: 0, end: 0, flushed: true, failed: false, ready: false };
    const fail = () => {
      if (s.failed) return;
      s.failed = true; s.events = []; closeSpeechWorker(s); teleError('speech_model_failed');
    };
    try {
      s.worker = new Worker(BASE + 'visemes/worker.js');
      s.timer = setTimeout(fail, SPEECH_LOAD_MS);
      s.worker.onerror = fail;
      s.worker.onmessage = ({ data }) => {
        if (data.type === 'ready') { s.ready = true; clearTimeout(s.timer); }
        else if (data.type === 'error') fail();
        else if (data.gen !== s.gen) return;                       // from before an interruption
        else if (data.type === 'covered') s.covered = data.ms;
        else if (data.type === 'viseme') {
          while (s.events.length && s.events[s.events.length - 1].ms >= data.ms) s.events.pop();
          s.events.push({ ms: data.ms, id: data.id });
        }
      };
      // absolute address: inside a worker a relative one would be resolved against the worker's own folder
      s.worker.postMessage({ type: 'load', url: new URL(BASE + 'visemes/viseme-model.bin', location.href).href });
    } catch (e) { fail(); }
  }

  function closeSpeechWorker(s) { clearTimeout(s.timer); if (s.worker) s.worker.terminate(); s.worker = null; }

  // samples: the mono audio just scheduled; startAt: its start on the attached AudioContext's clock (seconds)
  function feedSpeech(samples, sampleRate, startAt) {
    if (!link || !samples || !samples.length) return;
    startSpeechModel();
    if (!speech || speech.failed) return;
    const copy = new Float32Array(samples);                       // the page keeps its own buffer
    // loudness in 20 ms pieces, on the same clock as the sounds: the mouth dips between syllables (see syllableLevel)
    const hop = Math.round(sampleRate * 0.02);
    for (let i = 0; i + hop <= copy.length; i += hop) {
      let e = 0; for (let k = i; k < i + hop; k++) e += copy[k] * copy[k];
      speech.env.push({ ms: (startAt + (i + hop / 2) / sampleRate) * 1000, db: 10 * Math.log10(e / hop + 1e-10) });
    }
    speech.end = startAt + copy.length / sampleRate; speech.flushed = false;
    const old = (link.context.currentTime - 5) * 1000;
    while (speech.events.length > 1 && speech.events[1].ms < old) speech.events.shift();   // not drawing (hidden tile)
    while (speech.env.length && speech.env[0].ms < old) speech.env.shift();
    speech.worker.postMessage({ type: 'audio', gen: speech.gen, samples: copy, rate: sampleRate, startMs: startAt * 1000 }, [copy.buffer]);
  }

  // A person does not make a new mouth pose for every sound: speech runs at 10 or more sounds a second and the lips
  // only visibly hit the important ones. So a pose is held for MIN_POSE_MS, and the next one is the sound that matters
  // most in the time it will be on screen (known in advance: audio arrives before it is heard). Lip closures and f/v
  // count most, then rounded lips and vowels; tongue sounds barely show. A closure may cut in after CLOSURE_CUT_MS.
  const MIN_POSE_MS = 150, CLOSURE_CUT_MS = 90;
  //                  id: 0  1  2  3  4  5    6  7  8  9 10 11  12  13  14  15  16  17 18  19  20 21
  const POSE_WEIGHT = [1, 3.5, 3.5, 2.5, 2.5, 2, 2.5, 3, 3, 3.5, 3, 3.5, .2, .6, .2, .4, .4, .6, 5, .2, .2, 5];
  let pose_ = { id: null, since: 0 };
  function choosePose(ev, q, covered) {
    const isClosure = (id) => id === 21 || id === 18, age = q - pose_.since;
    const closureNow = ev.some((e) => isClosure(e.id) && e.id !== pose_.id && e.ms <= q + 34);
    if (pose_.id !== null && age >= 0 && age < MIN_POSE_MS && !(closureNow && age >= CLOSURE_CUT_MS)) return pose_.id;
    const score = {};
    for (let i = 0; i < ev.length && ev[i].ms < q + MIN_POSE_MS; i++) {
      const from = Math.max(ev[i].ms, q), to = Math.min(i + 1 < ev.length ? ev[i + 1].ms : covered, q + MIN_POSE_MS);
      if (to > from) score[ev[i].id] = (score[ev[i].id] || 0) + (to - from) * (POSE_WEIGHT[ev[i].id] || 1);
    }
    const best = Object.keys(score).reduce((a, b) => (a === null || score[b] > score[a] ? b : a), null);
    const id = best === null ? ev[0].id : +best;
    if (id !== pose_.id) pose_ = { id, since: q };
    return id;
  }

  // The id (0..21) of the mouth pose for the sounds heard at this moment plus the lead, or null when the model cannot say.
  function speechAt() {
    if (!speech || speech.failed || !link) return null;
    const c = link.context;
    // all fed audio has been handed to the speakers' delay line: ask for the last sounds
    if (!speech.flushed && c.currentTime >= speech.end - 0.02) { speech.flushed = true; speech.worker.postMessage({ type: 'flush', gen: speech.gen }); }
    const q = (c.currentTime - link.delayMs / 1000 - (c.outputLatency || 0)) * 1000 + VISEME_LEAD_MS;
    const ev = speech.events; speech.q = q;
    while (ev.length > 1 && ev[1].ms <= q) ev.shift();
    if (!(ev.length && ev[0].ms <= q && q <= speech.covered)) { pose_.id = null; return null; }
    return choosePose(ev, q, speech.covered);
  }

  // 1 on a syllable's loud centre, 0 in the quietest dips between syllables (relative to the loudest nearby)
  const SYLLABLE_RANGE_DB = 16;
  function syllableLevel() {
    if (!speech || !speech.env.length) return 1;
    const q = speech.q; let near = -100, nearN = 0, peak = -100;
    for (const f of speech.env) {
      if (f.ms < q - 300) continue; if (f.ms > q + 300) break;
      if (f.db > peak) peak = f.db;
      if (Math.abs(f.ms - q) <= 30) { near = nearN ? Math.max(near, f.db) : f.db; nearN++; }
    }
    if (!nearN || peak < -60) return 1;
    return clamp((near - (peak - SYLLABLE_RANGE_DB)) / SYLLABLE_RANGE_DB, 0, 1);
  }

  function resetSpeech() {
    if (!speech) return;
    speech.gen++; speech.events = []; speech.env = []; speech.covered = 0; speech.end = 0; speech.flushed = true; pose_.id = null;
    if (!speech.failed) speech.worker.postMessage({ type: 'reset' });
  }

  // ---------- demo audio (this test page only; production uses attach()) ----------
  let demo = null;   // { ctx, bus, el, elSource, sources, nextTime, timer }
  // playGen: every Stop / new play / destroy bumps it; an async play that wakes up with an old number gives up
  let playGen = 0;
  function ensureDemoAudio() {
    if (demo) return demo;
    const c = new (window.AudioContext || window.webkitAudioContext)();
    const bus = c.createGain(); bus.connect(c.destination);       // like the interview page: one gain node -> speakers
    demo = { ctx: c, bus, el: new Audio(DEMO_VOICE), elSource: null, sources: [], nextTime: 0, timer: null };
    demo.el.onended = () => setState('Listening');
    attach(c, bus);
    return demo;
  }

  async function playElement(src) {
    if (destroyed) return;
    const d = ensureDemoAudio(); stopDemo(); const gen = playGen;
    window.CareerBOTAvatar.setCaption('Great. Could you please tell me about yourself?');
    await d.ctx.resume();
    if (gen !== playGen) return;
    if (src) d.el.src = src;
    if (!d.elSource) { d.elSource = d.ctx.createMediaElementSource(d.el); d.elSource.connect(d.bus); }
    d.el.currentTime = 0;
    d.el.playbackRate = tune.voice; d.el.preservesPitch = true;
    await d.el.play();
    if (gen !== playGen) return;                         // stale: Stop already paused it; a newer play owns the element
    setState('Speaking');
  }

  // Same shape as the real interview: PCM16 mono chunks arriving over time, scheduled back to back.
  function feedPCM16(int16, sampleRate = 24000) {
    if (destroyed) return;
    const d = ensureDemoAudio();
    const buf = d.ctx.createBuffer(1, int16.length, sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < int16.length; i++) ch[i] = int16[i] / 32768;
    const src = d.ctx.createBufferSource();
    src.buffer = buf; src.connect(d.bus);
    src.playbackRate.value = tune.voice;               // test slider (stream: pitch changes with speed)
    const startAt = Math.max(d.ctx.currentTime + 0.04, d.nextTime);
    src.start(startAt);
    d.nextTime = startAt + buf.duration / tune.voice;
    d.sources.push(src);
    src.onended = () => { d.sources = d.sources.filter((s) => s !== src); };
    setState('Speaking');
  }

  async function playAsStream() {
    if (destroyed) return;
    const d = ensureDemoAudio(); stopDemo(); const gen = playGen;
    const live = () => gen === playGen;                 // false once Stop / destroy / another play happened
    await d.ctx.resume(); if (!live()) return;
    const res = await fetch(DEMO_VOICE); if (!live()) return;
    const raw = await res.arrayBuffer(); if (!live()) return;
    const decoded = await d.ctx.decodeAudioData(raw); if (!live()) return;
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 24000), 24000);
    const s = off.createBufferSource(); s.buffer = decoded; s.connect(off.destination); s.start();
    const pcm = (await off.startRendering()).getChannelData(0); if (!live()) return;
    const int16 = new Int16Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) int16[i] = clamp(pcm[i], -1, 1) * 32767;
    const chunk = 2400;                                 // 100 ms per chunk
    let i = 0;
    d.timer = setInterval(() => {
      if (i >= int16.length) { clearInterval(d.timer); d.timer = null; return; }
      feedPCM16(int16.subarray(i, i + chunk)); i += chunk;
    }, 100 / tune.voice);
  }

  function stopDemo() {
    playGen++;
    if (!demo) return;
    demo.el.pause();
    if (demo.timer) { clearInterval(demo.timer); demo.timer = null; }
    for (const s of demo.sources) { try { s.stop(); } catch (e) { /* already stopped */ } }
    demo.sources = []; demo.nextTime = 0;
    interrupt();
  }

  // ---------- animation ----------
  const BLINK_HALF = 0.25, BLINK_SHUT = 0.8;   // blink amount (0 open .. 1 shut) from which the half-closed / closed picture shows
  // a blink every 1.8 to 4.5 s (about 19 a minute): people blink a little more often while talking
  function scheduleBlink(now) { nextBlinkAt = now + 1800 + Math.random() * 2700; }

  // 0 = eyes open, 1 = shut. Close in 70 ms, stay shut 30 ms, open in 130 ms (real blinks open slower than they close).
  function blinkCurve(ms) {
    return ms < 0 ? 0 : ms < 70 ? Math.sin((Math.PI / 2) * ms / 70) : ms < 100 ? 1 : ms < 230 ? Math.cos((Math.PI / 2) * (ms - 100) / 130) : 0;
  }

  function updateBlink(now) {
    if (blinkStart < 0 && now >= nextBlinkAt) blinkStart = now;
    if (blinkStart >= 0) {
      // real blinks close fast and open slower: 70 ms close, 30 ms shut, 130 ms open (230 ms total)
      const ms = now - blinkStart, t = ms / 230;
      blink = blinkCurve(ms);
      if (t >= 1) { blinkStart = -1; scheduleBlink(now); if (Math.random() < 0.15) nextBlinkAt = now + 220; }
    }
  }

  // Smile: only when the mouth is at rest. Triggered by events (react('smile'): greeting, "Great", encouragement)
  // and, while listening, an occasional soft smile every 9-18 s. Never driven by loudness.
  let smileLevel = 0, smileUntil = 0, smileStrength = 0.7, quietSince = 0, nextIdleSmile = performance.now() + 9000, smileCount = 0;
  // smiles only show while the mouth is (nearly) closed (updateMouth fades them out as the mouth opens): no fight with lip shapes
  function warmSmile(now, ms, strength) {
    smileStrength = now < smileUntil ? Math.max(smileStrength, strength) : strength;   // never weaken a smile already on
    smileUntil = Math.max(smileUntil, now + ms); smileCount++;
  }
  function react(kind = 'smile', ms = 2000) {
    const now = performance.now();
    if (kind === 'smile') { smileUntil = now + ms; smileStrength = 0.75; smileCount++; }
    else if (kind === 'question') {                                       // eyebrows lift briefly, at most every 6 s
      if (now - lastBrowAt > 6000) { browsUntil = now + Math.min(ms, 800); lastBrowAt = now; glance = null; }   // eyes back to the student
    }
    else if (kind === 'nod') nodNow(1);
    else if (kind === 'closing') { closingPending = true; closingSawSpeech = mode === 'speaking'; closingAt = now; }   // goodbye: smile once the last words are spoken
  }
  function updateSmile(now, dt) {
    if (jaw > 0.03) quietSince = now;
    if (!reducedMotion && now - quietSince > 2000 && now > nextIdleSmile && now > smileUntil) {
      smileUntil = now + 1600; smileStrength = 0.45; nextIdleSmile = now + 9000 + Math.random() * 9000; smileCount++;
    }
    const want = now < smileUntil ? smileStrength : 0;
    smileLevel += (want - smileLevel) * (1 - Math.exp(-dt / 260));      // smiles grow and fade gently
  }

  // ---------- behaviour: speaking / listening / thinking / idle ----------
  // speaking  = interviewer voice active        -> eye contact (one slow recall look at a turn start), gentle head rhythm
  // listening = student talking (studentSpeaking) -> eye contact, small nods; warmth on: nod + smile once the answer ends
  // thinking  = student finished, interviewer not yet speaking -> look up and aside, slight head tilt
  let lastSpeechAt = -1e9, studentActiveUntil = 0, studentStart = 0, lastStudentEnd = -1e9, studentWasActive = false;
  let gazeW = { look_left: 0, look_right: 0, look_down: 0, look_think: 0 }, glance = null, nextGlanceAt = performance.now() + 6000;
  let lastBrowAt = -1e9, browsW = 0, browsUntil = 0, nodStart = -1, nodAmp = 1, nextListenNod = 0, mode = 'idle';
  // 'human' gaze state: turn-start look, rare note-taking look down. Looks go DOWN only: a half-blended sideways eye
  // picture shows a faint double iris (picture check 27 Nov 2026), and down never reads as left-right darting.
  let speakEndAt = -1e9, prevMode = 'idle', turnLook = null, nextNoteAt = 0, greeted = false, greetPending = false, closingPending = false, closingSawSpeech = false, closingAt = 0, answerStart = 0, answerAcked = true, lookCount = { speaking: 0, listening: 0, idle: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const microW = { look_down: 0 }, microPhase = Math.random() * 100;

  function studentSpeaking(level) {                 // page calls this with the student's mic level (0..1), ~10x per second
    const now = performance.now();
    if (level > 0.08) { if (now > studentActiveUntil) studentStart = now; studentActiveUntil = now + STUDENT_HOLD_MS; }   // word gaps don't end the turn
  }
  let nodCount = 0;
  // Eyebrow lift on questions is off: a part-strength blend of the raised and normal brows showed grey, doubled brows.
  const BROW_LIFT = 0;
  // The whole figure stays fixed: head, neck, shoulders and chair (no breathing, sway, nods or thinking lift). They are
  // one person picture, so any movement dragged the neck and chair along. Lips and blinks still animate.
  const STILL_BODY = true;
  const STUDENT_HOLD_MS = 450, ANSWER_GAP_MS = 1200, ACK_QUIET_MS = ANSWER_GAP_MS;   // ack only once the answer is over
  function nodNow(amp = 1) { if (!reducedMotion && !STILL_BODY) { nodStart = performance.now(); nodAmp = amp; nodCount++; } }

  function updateBehaviour(now, dt) {
    if (jaw > 0.03) lastSpeechAt = now;
    const studentActive = now < studentActiveUntil;
    // an ANSWER = student talk with no silence longer than 1.2 s (a thinking pause inside an answer is not its end)
    if (studentActive && !studentWasActive && now - lastStudentEnd > ANSWER_GAP_MS) { answerStart = now; answerAcked = false; }
    if (studentWasActive && !studentActive) {        // student just paused: warmth off = old nod (most of the time)
      lastStudentEnd = now;
      if (!(tune.warmth > 0) && now - studentStart > 1200 && Math.random() < 0.7) nodNow(1);
    }
    // warmth: after a real answer (2+ s of talk) the answer has ENDED: small nod + acknowledgement smile, once.
    // Ended = quiet for ANSWER_GAP_MS after lastStudentEnd (the same rule that starts a new answer), so a thinking pause
    // inside an answer never uses up the ack. lastStudentEnd is STUDENT_HOLD_MS after the last loud sample: ~1.65 s of quiet.
    if (tune.warmth > 0 && !studentActive && !answerAcked && answerStart > 0 && now - lastStudentEnd >= ACK_QUIET_MS &&
        lastStudentEnd - STUDENT_HOLD_MS - answerStart > 2000 && lastStudentEnd > lastSpeechAt) {   // 2 s of real talk, hold excluded
      answerAcked = true; nodNow(1); warmSmile(now, 1400, 0.5);
    }
    studentWasActive = studentActive;
    mode = now - lastSpeechAt < 800 ? 'speaking' : studentActive ? 'listening'
      : (lastStudentEnd > lastSpeechAt && now - lastStudentEnd < 2500) ? 'thinking' : 'idle';
    if (mode === 'listening' && now - studentStart > 1500 && now > nextListenNod) {   // small nods while listening
      nodNow(0.55); nextListenNod = now + rnd(3500, 6500);
    }
    // a new speaking TURN = voice starts after at least 1.5 s of not speaking (a breath inside a turn is not a new turn)
    if (prevMode === 'speaking' && mode !== 'speaking') speakEndAt = now;
    const turnStart = mode === 'speaking' && prevMode !== 'speaking' && now - speakEndAt > 1500;
    // greeting: warm smile when her first sentence ends (smiles stay off while she talks, see updateMouth)
    if (turnStart && !greeted) { greeted = true; greetPending = tune.warmth > 0; }
    if (mode !== 'speaking' && prevMode === 'speaking' && greetPending) { greetPending = false; warmSmile(now, 2200, 0.75); }
    // closing line: the warm smile starts when the closing sentence has been spoken (or now, if she is not talking)
    // (the caption may arrive before the voice: wait for the closing sentence to be spoken; if no voice comes in 1.5 s, smile anyway)
    if (closingPending && mode === 'speaking') closingSawSpeech = true;
    if (closingPending && mode !== 'speaking' && (closingSawSpeech || now - closingAt > 1500)) {
      closingPending = false; smileUntil = now + 4000; smileStrength = 0.85; smileCount++;
    }
    if (mode === 'listening' && prevMode !== 'listening' && nextNoteAt < now) nextNoteAt = now + rnd(4000, 9000);
    prevMode = mode;

    // gaze: see tune.glanceMode. Quick random sideways glances read as "eyes moving", so they are gone by default.
    let want = null, strength = 0;
    if (mode === 'thinking' && tune.glanceMode !== 'off') { want = 'look_think'; strength = 0.85; glance = null; }
    else if (tune.glanceMode === 'human') {
      // speaking: at most ONE slow look aside/down at the start of a turn (as if recalling), then eye contact
      if (turnStart && Math.random() < 0.7) {
        turnLook = { name: 'look_down', at: now + rnd(250, 600), len: rnd(500, 800) };
      }
      if (mode !== 'speaking') turnLook = null;
      if (turnLook && !glance && now >= turnLook.at) {
        if (browsW < 0.1) { glance = { name: turnLook.name, until: now + turnLook.len, strength: 0.5 }; lookCount.speaking++; turnLook = null; }
        else if (now > turnLook.at + 1500) turnLook = null;                      // eyebrows still up (question): skip it
      }
      // listening: a rare, slow look down as if noting (at most every 15-20 s)
      if (mode === 'listening' && !glance && now > nextNoteAt && now - studentStart > 3000 && browsW < 0.1) {
        glance = { name: 'look_down', until: now + rnd(600, 1000), strength: 0.45 }; nextNoteAt = now + rnd(15000, 20000); lookCount.listening++;
      }
      if (glance && (now > glance.until || (mode !== 'speaking' && mode !== 'listening'))) glance = null;
      if (glance) { want = glance.name; strength = glance.strength; }
    }
    else if (tune.glanceMode !== 'legacy') { glance = null; }
    else {
      if (!glance && now > nextGlanceAt && browsW < 0.1) {   // no glance while the eyebrows are up
        // mostly sideways; looking down is rare (can read as bored)
        const pool = mode === 'speaking' ? ['look_left', 'look_right', 'look_left', 'look_right', 'look_down'] : mode === 'listening' ? ['look_down'] : ['look_left', 'look_right'];
        if (mode !== 'listening' || Math.random() < 0.2) { glance = { name: pool[Math.floor(Math.random() * pool.length)], until: now + rnd(200, 600) }; lookCount[mode in lookCount ? mode : 'idle']++; }
        nextGlanceAt = now + (mode === 'listening' ? rnd(6000, 10000) : rnd(5000, 10000));
      }
      if (glance && now > glance.until) glance = null;
      if (glance) { want = glance.name; strength = 0.7; }
    }
    // eye life ('human' only): a tiny, slow up-down drift so the gaze is not locked like a photo. Smooth sines
    // (3-11 s periods), look_down 0..0.10: far below a visible look-away (0.2), never a dart. Vertical only: even a
    // faint sideways blend shows a ghost iris (picture check 27 Nov 2026).
    microW.look_down = 0;
    if (tune.glanceMode === 'human' && !reducedMotion && mode !== 'thinking') {
      const t = now / 1000 + microPhase, TAU = Math.PI * 2;
      microW.look_down = 0.10 * (0.5 + 0.3 * Math.sin(TAU * t / 5.7 + 0.4) + 0.12 * Math.sin(TAU * t / 3.1 + 1.3) + 0.08 * Math.sin(TAU * t / 11.3 + 2));
    }
    // legacy glances: quick saccade (90 ms). 'human' / 'off': every look-away eases in and back slowly (300 ms).
    const kg = 1 - Math.exp(-dt / (tune.glanceMode === 'legacy' ? 90 : 300));
    for (const n of Object.keys(gazeW)) gazeW[n] += (Math.max(n === want ? strength : 0, microW[n] || 0) - gazeW[n]) * kg;
    browsW += ((now < browsUntil ? BROW_LIFT : 0) - browsW) * (1 - Math.exp(-dt / 150));
  }

  function nodOffset(now) {                         // one soft nod: down and back up in 450 ms
    if (nodStart < 0) return 0;
    const t = (now - nodStart) / 450;
    if (t >= 1) { nodStart = -1; return 0; }
    return Math.sin(Math.PI * t) * nodAmp;
  }

  let jaw = 0, eeS = 0, ooS = 0, fvS = 0, mouthFilter = null, smileGate = 1, shape = null;
  // share of the gap between two mouth steps over which they blend: 0 = never (looks stuck), 1 = always (looks doubled)
  const MOUTH_BLEND = 0.5;
  // The resting mouth is always the neutral picture (it has a slight smile of its own). The smile picture was drawn
  // see-through over it at 45-85%, so both sets of lips showed.
  const SHOW_SMILE = false;
  // [on, off] strength for each lip shape, in order of priority
  // Calm mode: only the closed mouth, open_1..open_MAX_STEP and f/v are used. The widest pictures and the oo / oh / ee
  // shapes differ in lip width, lip height and skin shading, and swapping between them while talking made the lips and the
  // skin under them look like they were shrinking and breathing. open_7 and up also show the LOWER teeth, so the range
  // reaches open_8: the teeth then move with the lips (upper teeth on small openings, both rows on the open vowels).
  const MAX_STEP = 8;
  const SHAPE_LEVELS = { mouth_fv: [0.5, 0.35] };
  // speech sound id -> [opening step on the 12-step ladder, lip picture that replaces the ladder]
  // ids: 0 silence, 1-5, 9, 11 vowels, 6 ee, 7 oo/w, 8 oh, 10 oy, 12 h, 13 r, 14 l, 15 s/z, 16 sh/ch, 17 th,
  //      18 f/v, 19 t/d/n, 20 k/g, 21 p/b/m
  // ee, oo/w and oh/oy use their gentle lip pictures (mouth_*_soft: only the lips are reshaped, the skin around them is the
  // same as the ladder pictures), so rounded and spread vowels no longer all look alike
  const VISEME_MOUTH = [[0], [5], [6], [5], [4], [3], [3, 'mouth_ee'], [2, 'mouth_oo'], [3, 'mouth_oh'], [6], [4, 'mouth_oh'], [6],
    [3], [2], [3], [2], [2], [2], [1, 'mouth_fv'], [2], [3], [0]];
  const SPEECH_OPEN = 0.85;     // share of the opening above that is shown (rounded to whole pictures, so none are mixed)
  const SPEECH_CAP = 2;         // mouth steps per 30 fps frame while the model drives: bigger jumps looked shaky and rushed
  const SYLLABLE_DIP = 0.5;     // how far the opening drops in the quietest part between syllables (0 = never, 1 = fully closed)
  const CLOSE_CAP = 5;          // lips closing for p/b/m: faster, because that closure is short and easy to see missing
  // h, l, t/d/n, k/g are made with the tongue: between other sounds the lips keep the opening they had (their own small
  // opening made the mouth flutter between vowels)
  const TONGUE_SOUNDS = [12, 14, 19, 20];
  // The clearly open sounds "aa" (2), "aw" (9) and "ay" (11) use the widest allowed picture; everything else stays smaller.
  const WIDE_SOUNDS = [2, 9, 11], WIDE_STEP = 7;    // open_7: lower teeth show, the lips stay fuller than at open_8
  const WIDE_CAP = 3;           // steps per frame to or from the widest opening, so it is reached while the pose is still up
  let heldStep = 0, speechFrames = 0, fallbackFrames = 0, dipSmooth = 0, shownStep = null;
  const DIP_SMOOTH_MS = 50, DIP_STICK = 0.65;   // dip smoothing time, and how far past a step the target must be to change it
  function updateMouth(now, dt) {
    if (link && link.analyserDelay) {                     // follow the speakers' real latency, which the browser reports and can change
      const want = Math.max(0, link.delayMs + (link.context.outputLatency || 0) * 1000 - 30) / 1000;
      if (Math.abs(link.analyserDelay.delayTime.value - want) > 0.004) link.analyserDelay.delayTime.value = Math.min(0.9, want);
    }
    if (heldShape) {                                      // checking one shape by hand
      const k = 1 - Math.exp(-dt / 60);
      for (const m of available) weights[m] += ((m === heldShape ? 1 : 0) - weights[m]) * k;
      target = heldShape; return;
    }
    const a = analyse(dt);
    const out = lips ? lips.step(a, dt) : { jaw: 0, ee: 0, oo: 0 };
    // jawScale (per face set, patches.json): sets with bigger mouth steps open less far, so the mouth does not jump
    jaw = Math.min(1, out.jaw * tune.open * ((meta && meta.jawScale) || 1)); eeS = out.ee; ooS = out.oo; fvS = out.fv || 0;
    // the sound being heard, when the speech model knows it: it then sets opening and lip shape
    const sound = speechAt(), spoken = sound === null ? null : VISEME_MOUTH[sound] || VISEME_MOUTH[0];
    if (a.open > 0.1) { if (spoken) speechFrames++; else fallbackFrames++; }       // while the voice is sounding: who drove the mouth
    if (spoken) {
      // a tongue sound keeps the opening before it, except after closed lips or a wide opening: then it takes its own
      if (!(TONGUE_SOUNDS.includes(sound) && heldStep && heldStep < WIDE_STEP)) {
        heldStep = WIDE_SOUNDS.includes(sound) ? WIDE_STEP : Math.round(spoken[0] * SPEECH_OPEN);
      }
      // between syllables the jaw dips (not for lip closures, f/v or silence), so a run of sounds that share one opening
      // does not freeze the mouth
      // The dip is smoothed over time and a step only changes once the target is clearly past it: a raw loudness reading flips
      // the rounded step between two pictures from one frame to the next, which made the mouth look fast.
      const dipNow = sound === 0 || sound === 21 || sound === 18 ? 0 : SYLLABLE_DIP * (1 - syllableLevel());
      dipSmooth += (dipNow - dipSmooth) * (1 - Math.exp(-dt / DIP_SMOOTH_MS));
      const want = heldStep * (1 - dipSmooth);
      if (shownStep === null || Math.abs(want - shownStep) > DIP_STICK) shownStep = Math.round(want);
      jaw = clamp((shownStep / 12) * tune.open, 0, 1);
    } else { heldStep = 0; shownStep = null; dipSmooth = 0; }
    jaw = Math.min(jaw, MAX_STEP / 12);                   // both the speech model and the loudness engine stay in calm range
    const sealed = spoken ? sound === 0 || sound === 21 : out.seal;       // lips meet (silence, p/b/m): may close fast
    // mouth filter (lipsync.js): at most tune.mouthCap ladder pictures per 30 fps frame (default 1.25), faster only for "m"/"p"/"b" closures,
    // tiny turnarounds ignored. Without it the mouth jumped 2-3 pictures in one frame (looked like shaking lips).
    if (tune.steady > 0 && typeof createMouthFilter === 'function') {
      if (!mouthFilter || mouthFilter.cfg.steps !== ladder.length - 1) mouthFilter = createMouthFilter({ steps: ladder.length - 1 });
      const wide = Math.max(jaw, mouthFilter.value) > 3.5 / 12;   // going to, or coming from, a wide opening
      mouthFilter.cfg.maxUp = mouthFilter.cfg.maxDown = spoken ? (wide ? WIDE_CAP : SPEECH_CAP) : clamp(tune.mouthCap, 0.5, 3);
      mouthFilter.cfg.maxSeal = sound === 21 ? CLOSE_CAP : 3;      // 3 = the filter's own closing speed
      jaw = mouthFilter.step(jaw, dt, sealed);
    } else mouthFilter = null;

    // Mostly ONE mouth picture, with a short blend only between two NEIGHBOURING steps. The pictures differ in lip,
    // chin and neck edges, so a see-through mix looks soft and doubled; but with no mix at all the mouth stood still
    // whenever the opening changed by less than a step (12 steps), which looked stuck.
    // openness -> position on the ladder [closed, open_1..open_N]; between two steps the upper picture fades in over the
    // middle MOUTH_BLEND of the gap, outside it a single picture shows
    const pos = clamp(jaw, 0, 1) * (ladder.length - 1);
    const lo = Math.min(ladder.length - 2, Math.floor(pos));
    const up = clamp((pos - lo - (1 - MOUTH_BLEND) / 2) / MOUTH_BLEND, 0, 1);   // share of the upper picture
    // lip shapes "f"/"v", "oo", "ee" replace the ladder pictures: on above the first level, off below the second
    const tint = Math.min(1, jaw * 2.5);
    const strength = { mouth_fv: fvS, mouth_oo: ooS * tint, mouth_ee: eeS * tint };
    const usable = (m) => available.includes(m) && !out.seal && (pos >= 0.5 || m === 'mouth_fv');
    if (spoken) shape = spoken[1] && available.includes(spoken[1]) ? spoken[1] : null;
    else {
      if (shape && (!usable(shape) || strength[shape] < SHAPE_LEVELS[shape][1])) shape = null;
      const next = Object.keys(SHAPE_LEVELS).find((m) => usable(m) && strength[m] >= SHAPE_LEVELS[m][0]);
      if (next && (!shape || next === 'mouth_fv')) shape = next;
    }

    for (const m of available) weights[m] = 0;
    if (shape) weights[shape] = 1;
    else { weights[ladder[lo]] = 1 - up; weights[ladder[lo + 1]] = up; }
    target = shape || ladder[up > 0.5 ? lo + 1 : lo];
    // closed <-> smile, only while the mouth rests (off: see SHOW_SMILE)
    if (SHOW_SMILE && available.includes('mouth_smile')) {
      // slow gate (250 ms) instead of the instant mouth opening: the smile must not flicker at every syllable
      smileGate += ((mode === 'speaking' || jaw > 0.03 ? 0 : 1) - smileGate) * (1 - Math.exp(-dt / 250));
      const sm = weights.base_closed === 1 ? smileLevel * smileGate * clamp(1 - jaw * 6, 0, 1) : 0;
      if (sm > 0.002) { weights.base_closed = 1 - sm; weights.mouth_smile = sm; if (sm > 0.5) target = 'mouth_smile'; }
    }
  }

  function drawGroup(names, w, baseW = 0) {
    // Draw a weighted mix: the base (already on screen) counts as baseW, then each shape is layered
    // with alpha = its share of the total so far. Weights of base + shapes should add up to 1.
    let total = baseW;
    for (const n of names) {
      const wi = w[n] || 0; if (wi <= 0.002) continue;
      total += wi;
      const p = patches[n];
      ctx.globalAlpha = clamp(wi / total, 0, 1);
      ctx.drawImage(p.img, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  // Head and shoulders move separately: the person picture is split at the neck into two soft-edged copies.
  // Torso copy: chin down (fades out above the chin). Head copy: everything above the lower neck (fades out below).
  // Where both are fully opaque (chin to neck) the head copy simply covers the torso copy, so no seam shows.
  function splitPerson(L, h) {
    const mk = (y0, a0, y1, a1) => {
      const c = document.createElement('canvas'); c.width = L.person.width; c.height = L.person.height;
      const g = c.getContext('2d'); g.drawImage(L.person, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      const grad = g.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, `rgba(0,0,0,${a0})`); grad.addColorStop(1, `rgba(0,0,0,${a1})`);
      g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
      return c;
    };
    const py = L.pivot.y;
    if (STILL_BODY) { L.torso = null; L.head = null; return; }   // nothing moves: draw the person once, uncut
    try {
      L.torso = mk(py - 0.095 * h, 0, py - 0.035 * h, 1);
      L.head = mk(py + 0.03 * h, 1, py + 0.09 * h, 0);
    } catch (e) { L.torso = null; L.head = null; }       // very old browser: whole person moves as one
  }
  // Both poses move in WHOLE source pixels and never rotate: a fraction of a pixel or any tilt makes the canvas
  // resample the picture, which blurs the whole face (lips, eyes and brows together). Nothing follows the jaw.
  function bodyPose(now) {
    if (!layers || reducedMotion || STILL_BODY) return { x: 0, y: 0 };
    const t = now / 1000, TAU = Math.PI * 2;
    // shoulders: breathing rise/fall (the sideways shift of earlier versions was under half a pixel)
    return { x: 0, y: Math.round(1.1 * Math.sin(TAU * t / 4.2)) };
  }
  let body = { x: 0, y: 0 };

  // Gentle head motion: slow idle sway, nods, and a slight lift while thinking. A few pixels only.
  function headPose(now, dt) {
    if (!layers || reducedMotion || STILL_BODY) return { x: 0, y: 0, r: 0 };
    const t = now / 1000, TAU = Math.PI * 2;
    const x = 1.2 * Math.sin(TAU * 0.11 * t) + 0.5 * Math.sin(TAU * 0.23 * t + 1);
    const breath = 0.9 * Math.sin(TAU * t / 4.2);                         // ~14 breaths a minute, under 1 px
    const nod = nodOffset(now);
    const think = mode === 'thinking' ? 1 : 0;
    thinkS += (think - thinkS) * (1 - Math.exp(-dt / 400));
    const y = 0.8 * Math.sin(TAU * 0.09 * t + 2) + breath + 3.2 * nod - 0.8 * thinkS;
    return { x: Math.round(x), y: Math.round(y), r: 0 };
  }
  let pose = { x: 0, y: 0, r: 0 }, thinkS = 0, lastPerfEmit = 0;

  function frame(now) {
    if (paused) { rafId = 0; return; }
    rafId = requestAnimationFrame(frame);
    const busy = jaw > 0.02 || blinkStart >= 0 || heldShape || mode !== 'idle' || nodStart >= 0 || browsW > 0.01 ||
      Object.keys(gazeW).some((n) => gazeW[n] - (microW[n] || 0) > 0.05) || Math.abs(smileLevel - (performance.now() < smileUntil ? smileStrength : 0)) > 0.01;
    const cap = fpsGuard ? capFps : (p95 > 55 ? 20 : 30);  // slow phone: settle at 20 fps (guard: with a settling time)
    FRAME_MS = 1000 / (busy ? cap : 15);                   // idle (listening): 15 fps is enough for gentle sway
    if (now - lastDraw < FRAME_MS - 2) return;
    const dt = lastDraw ? Math.min(100, now - lastDraw) : FRAME_MS;
    lastDraw = now; frameCount++;
    frameTimes.push(dt); if (frameTimes.length > 150) frameTimes.shift();
    // Slow-phone check (lipsync.js createFpsGuard): talking frames only, at 30 OR 20 fps. Idle frames are 66 ms ON
    // PURPOSE (15 fps) and are skipped, also at a busy<->idle change; 20 fps frames must count, or the player could never climb back to 30 fps.
    if (fpsGuard) fpsGuard.record(dt, lastRateMs, FRAME_MS);   // slower of the two targets labels the gap
    lastRateMs = FRAME_MS;

    updateBlink(now);
    updateBehaviour(now, dt);
    updateSmile(now, dt);
    updateMouth(now, dt);
    if (demo && demo.el.paused && demo.sources.length === 0 && !demo.timer && $('state') && $('state').textContent === 'Speaking') setState('Listening');

    // eye area: gaze + eyebrows share the open-eye weight; a blink takes over the whole area while it lasts
    // ONE eye picture at a time during a blink (open, half closed, closed): fading the lid pictures into each other at part
    // strength drew ghosted double eyelids and a smeared eye in the middle frames
    const half = blink >= BLINK_SHUT ? 0 : blink >= BLINK_HALF ? 1 : 0, shut = blink >= BLINK_SHUT ? 1 : 0;
    const open = 1 - half - shut, eyeW = { eyes_half: half, eyes_closed: shut };
    for (const [n, g] of Object.entries(gazeW)) eyeW[n] = g * open;
    eyeW.brows_up = browsW * open;
    const eyeNames = ['look_left', 'look_right', 'look_down', 'look_think', 'brows_up', 'eyes_half', 'eyes_closed'].filter((n) => patches[n]);
    let eyeSum = 0; for (const n of eyeNames) eyeSum += eyeW[n] || 0;
    if (eyeSum > 1) for (const n of eyeNames) eyeW[n] /= eyeSum;
    const eyeBase = Math.max(0, 1 - Math.min(1, eyeSum));
    if (layers) {
      // full redraw: still background, then the person (with mouth and eyes) moved together by the head pose
      pose = headPose(now, dt);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(layers.bg, 0, 0);
      const { x: px, y: py } = layers.pivot;
      if (layers.torso) {                                   // shoulders: their own small movement
        body = bodyPose(now);
        ctx.setTransform(1, 0, 0, 1, body.x, body.y);
        ctx.drawImage(layers.torso, 0, 0);
      }
      const c = Math.cos(pose.r), sn = Math.sin(pose.r);
      // rotate about the neck pivot, then shift by (x, y)
      ctx.setTransform(c, sn, -sn, c, px - c * px + sn * py + pose.x, py - sn * px - c * py + pose.y);
      ctx.drawImage(layers.head || layers.person, 0, 0);
      drawGroup(available, weights);
      drawGroup(eyeNames, eyeW, eyeBase);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      const m = patches.base_closed;
      ctx.drawImage(base, m.x, m.y, m.w, m.h, m.x, m.y, m.w, m.h);          // reset mouth area
      drawGroup(available, weights);
      const e = patches.eyes_half || patches.eyes_closed;
      if (e) {
        ctx.drawImage(base, e.x, e.y, e.w, e.h, e.x, e.y, e.w, e.h);        // reset eye area
        drawGroup(eyeNames, eyeW, eyeBase);
      }
    }

    if (frameTimes.length > 30 && Math.round(now / 1000) !== Math.round((now - dt) / 1000)) {
      const sorted = [...frameTimes].sort((a, b) => a - b);
      fps = 1000 / (frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length);
      p95 = fpsGuard ? fpsGuard.p95() : 0;                    // slow-phone check: talking frames only (see above)
      if (fpsGuard) capFps = fpsGuard.update(now);            // 30 or 20 fps, with a settling time (lipsync.js)
      if ($('fps')) $('fps').textContent = fps.toFixed(0);
      const p50 = sorted[Math.floor(sorted.length * 0.5)];
      if (teleOn) { tele.fpsP50 = +(1000 / p50).toFixed(1); tele.fpsP95ms = +p95.toFixed(1); }
      if (now - lastPerfEmit > 15000) { lastPerfEmit = now; emit({ type: 'perf', fpsP50: tele.fpsP50, p95ms: tele.fpsP95ms, mode }); }
      if ($('p95')) $('p95').textContent = p95.toFixed(0);
    }
    if ($('viseme')) $('viseme').textContent = LABEL[target] || target;
  }

  // Hidden tab = no drawing (saves phone battery). The voice keeps playing; lips catch up instantly on return.
  function onVisibility() {
    if (document.hidden || paused) { cancelAnimationFrame(rafId); rafId = 0; }
    else if (!rafId && base && !destroyed) { lastDraw = 0; rafId = requestAnimationFrame(frame); }
  }
  // The page hid the avatar (e.g. the coding round covers its tile): stop drawing until shown again.
  let paused = false;
  function setPaused(on) { paused = !!on; onVisibility(); }
  document.addEventListener('visibilitychange', onVisibility);

  // ---------- demo page UI ----------
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('play', () => playElement(DEMO_VOICE).catch((e) => setStatus('Audio blocked: ' + e.message)));
  on('stream', () => playAsStream().catch((e) => setStatus('Stream test failed: ' + e.message)));
  on('stop', stopDemo);
  on('student', () => {                               // demo: fake 4 s of student speech with short word gaps
    const t0 = performance.now();
    const id = setInterval(() => {
      const t = performance.now() - t0;
      if (t > 4000) { clearInterval(id); return; }
      studentSpeaking(t % 900 < 750 ? 0.4 : 0.02);
    }, 100);
    setState('Listening to student');
  });
  // Tuning sliders (test page only)
  const TUNE_UI = [
    ['tVoice', 'oVoice', 'voice', (v) => v.toFixed(2) + 'x'],
    ['tMouth', 'oMouth', 'mouth', (v) => v.toFixed(2) + 'x'],
    ['tOpen', 'oOpen', 'open', (v) => v.toFixed(2) + 'x'],
    ['tLead', 'oLead', 'leadMs', (v) => Math.round(v) + ' ms'],
    ['tVol', 'oVol', 'volume', (v) => Math.round(v * 100) + '%'],
  ];
  function applyTune() {
    applyMouthSpeed();
    if (demo) {
      demo.el.playbackRate = tune.voice;
      demo.bus.gain.value = tune.volume;
    }
    if (link && link.delay) { link.delay.delayTime.value = tune.leadMs / 1000; link.delayMs = tune.leadMs; }
    for (const [inp, out, key, fmt] of TUNE_UI) { if ($(out)) $(out).textContent = fmt(tune[key]); }
  }
  for (const [inp, , key] of TUNE_UI) {
    const el = $(inp); if (!el) continue;
    el.oninput = () => { tune[key] = parseFloat(el.value); ensureDemoAudio(); applyTune(); };
  }
  on('tReset', () => {
    Object.assign(tune, TUNE_DEFAULT);
    for (const [inp, , key] of TUNE_UI) { if ($(inp)) $(inp).value = tune[key]; }
    applyTune();
  });
  let uploadUrl = null;
  if ($('upload')) $('upload').onchange = (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    if (uploadUrl) URL.revokeObjectURL(uploadUrl);
    uploadUrl = URL.createObjectURL(f);
    playElement(uploadUrl).catch((e) => setStatus('Audio blocked: ' + e.message));
  };

  // Public API for careerbot-web (see docs/INTEGRATION_AND_AUDIO_CONTRACT.md).
  window.CareerBOTAvatar = {
    attach,                 // attach(audioContext, interviewerGainNode) -> detach function
    detach,
    destroy,                // page unmount: stop drawing, release everything
    blinkNow() { blinkStart = performance.now(); },   // test hook
    blinkCurve,             // test hook
    getTune: () => ({ ...tune, openHz: lips && lips.cfg.openHz }),   // test hook
    setTune(t) {           // test page / tests
      for (const k of Object.keys(t || {})) {
        if (k === 'glanceMode') tune.glanceMode = pickMode(t[k]);
        else if (k in tune) tune[k] = num(t[k], tune[k]);
      }
      applyTune();
    },
    react,                  // react('smile' | 'question' | 'nod') on greetings / encouragement (event-based, not loudness)
    interrupt,              // on interviewer_interrupted, session end, reconnect
    feedSpeech,             // page: each piece of interviewer audio and when it will play (drives the speech model)
    setCaption(text) {     // re-check caption fits; a question lifts the eyebrows once
      const el = $('caption'); if (el) el.textContent = text; fitStage();
      if (/\?\s*$/.test(String(text)) && text !== lastQuestion) { lastQuestion = text; react('question'); }
      // closing line ("Thank you for your time", "All the best", "Good luck", "Goodbye"): warm smile once.
      // Only the last 60 characters are checked (a goodbye phrase early in a long line is missed; questions never match).
      const t = String(text).trim();
      if (tune.warmth > 0 && !/\?\s*$/.test(t) && CLOSING_RE.test(t.slice(-60)) && text !== lastClosing) { lastClosing = text; react('closing'); }
    },
    studentSpeaking,        // page: student's mic level 0..1 (~10x/s) -> listening nods, thinking pose after
    getBehaviour: () => ({ mode, gaze: { ...gazeW }, brows: browsW, nodding: nodStart >= 0, nodCount, smile: smileLevel, smileCount, lookCount: { ...lookCount }, glanceMode: tune.glanceMode }),
    feedPCM16,              // demo page only: play PCM16 24 kHz chunks through the demo audio path
    stop: stopDemo,         // demo page only
    getStats: () => ({ speechFrames, fallbackFrames, speechModel: !speech ? 'off' : speech.failed ? 'failed' : speech.ready ? 'ready' : 'loading', assets: ASSETS, fps, p95, frames: frameCount, fullRateFrames: fpsGuard ? fpsGuard.count : 0, blink, smile: smileLevel, shapes: available.length, mouth: target, fallback, running: !!rafId,
                       headMotion: !!layers && !reducedMotion, pose, body, shoulders: !!(layers && layers.torso) }),
    getAudioInfo: () => ({ attached: !!link, audioDelayMs: link ? link.delayMs : null }),
    setPaused,              // page: true while the avatar's tile is hidden (no drawing, no battery use)
    // AI notice on the tile: "<name> · AI interviewer" (name can be changed; label cannot be switched off in production)
    setName(name) { const el = $('aiName'); if (el) el.textContent = name ? String(name).slice(0, 40) + ' \u00b7 ' : ''; },
    // telemetry: numbers only (load time, picture set, size, frame rate, fallback, error codes). Never audio, text or images.
    onTelemetry(fn) { teleListeners.push(fn); return () => { const i = teleListeners.indexOf(fn); if (i >= 0) teleListeners.splice(i, 1); }; },
    getTelemetry: () => ({ ...tele, errors: [...tele.errors] }),
    setTelemetry(onOff) {                            // kill switch: off = nothing collected, nothing kept, nothing sent
      teleOn = !!onOff;
      if (!teleOn) Object.assign(tele, { loadMs: null, set: null, kb: null, shapes: 0, fallback: false, fallbackReason: null, errors: [], fpsP50: null, fpsP95ms: null });
    },
  };

  window.CareerBOTAvatar.setName(CFG.name !== undefined ? CFG.name : params.has('name') ? params.get('name') : 'Ananya');
  if ($('teleLog')) window.CareerBOTAvatar.onTelemetry((e) => { const el = $('teleLog'); el.textContent = JSON.stringify(e); });
  load().catch((e) => { teleError('assets_failed'); showFallback(e.message, 'assets_failed'); });
})();
