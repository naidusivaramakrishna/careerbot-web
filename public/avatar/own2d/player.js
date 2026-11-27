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
  const MOUTHS = [...LADDER, 'mouth_slight', 'mouth_ah', 'mouth_ee', 'mouth_oo', 'mouth_fv', 'mouth_smile'];
  const LABEL = { mouth_smile: 'smile', base_closed: 'closed', mouth_slight: 'slight', mouth_ah: 'ah', mouth_ee: 'ee', mouth_oo: 'oo', mouth_fv: 'f/v' };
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
    files.forEach(([n, p], i) => { patches[n] = { ...p, img: imgs[i] }; });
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
  //   'off'    = eye contact only (thinking look kept).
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
    listenNode.connect(analyser);                         // listen only: the analyser is not connected to the speakers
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
    const myLink = link = { context, sourceNode, listenNode, delay, delayMs };
    return () => { if (link === myLink) detach(); };
  }

  function detach() {
    if (!link) return;
    const { context, sourceNode, listenNode, delay } = link;
    try { listenNode.disconnect(analyser); } catch (e) { /* already gone */ }
    if (delay) {
      try { sourceNode.disconnect(delay); } catch (e) { /* already gone */ }
      try { delay.disconnect(); } catch (e) { /* already gone */ }
      try { sourceNode.connect(context.destination); } catch (e) { /* context closed */ }   // restore the original direct route
    }
    link = null; analyser = null; lips = null;
  }

  // Page unmount / navigation: stop everything and release memory. Safe to call twice.
  function destroy() {
    destroyed = true; playGen++;                          // cancels a demo stream that is still loading
    detach();
    if (rafId) cancelAnimationFrame(rafId); rafId = 0;
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', fitStage); if (resizeObs) resizeObs.disconnect();
    if (demo) { stopDemo(); try { demo.ctx.close(); } catch (e) { /* closed */ } demo = null; }
    patches = {}; layers = null; base = null; available = []; ladder = [];
  }

  // interviewer_interrupted / end of interview: close the mouth now and forget old loudness.
  function interrupt() { if (lips) lips.reset(); if (mouthFilter) mouthFilter.reset(); jaw = 0; closingPending = greetPending = false; setState('Listening'); }

  function analyse(dt) {
    if (!analyser || !lips) return { open: 0, ee: 0, oo: 0 };
    analyser.getFloatTimeDomainData(timeBuf);
    return lips.features(timeBuf, dt);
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
  function scheduleBlink(now) { nextBlinkAt = now + 2500 + Math.random() * 3500; }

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
  const STUDENT_HOLD_MS = 450, ANSWER_GAP_MS = 1200, ACK_QUIET_MS = ANSWER_GAP_MS;   // ack only once the answer is over
  function nodNow(amp = 1) { if (!reducedMotion) { nodStart = performance.now(); nodAmp = amp; nodCount++; } }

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
    if (mode === 'thinking') { want = 'look_think'; strength = 0.85; glance = null; }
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
    browsW += ((now < browsUntil ? 0.55 : 0) - browsW) * (1 - Math.exp(-dt / 150));
  }

  function nodOffset(now) {                         // one soft nod: down and back up in 450 ms
    if (nodStart < 0) return 0;
    const t = (now - nodStart) / 450;
    if (t >= 1) { nodStart = -1; return 0; }
    return Math.sin(Math.PI * t) * nodAmp;
  }

  let jaw = 0, eeS = 0, ooS = 0, fvS = 0, mouthFilter = null, smileGate = 1;
  function updateMouth(now, dt) {
    if (heldShape) {                                      // checking one shape by hand
      const k = 1 - Math.exp(-dt / 60);
      for (const m of available) weights[m] += ((m === heldShape ? 1 : 0) - weights[m]) * k;
      target = heldShape; return;
    }
    const a = analyse(dt);
    const out = lips ? lips.step(a, dt) : { jaw: 0, ee: 0, oo: 0 };
    // jawScale (per face set, patches.json): sets with bigger mouth steps open less far, so the mouth does not jump
    jaw = Math.min(1, out.jaw * tune.open * ((meta && meta.jawScale) || 1)); eeS = out.ee; ooS = out.oo; fvS = out.fv || 0;
    // mouth filter (lipsync.js): at most tune.mouthCap ladder pictures per 30 fps frame (default 1.25), faster only for "m"/"p"/"b" closures,
    // tiny turnarounds ignored. Without it the mouth jumped 2-3 pictures in one frame (looked like shaking lips).
    if (tune.steady > 0 && typeof createMouthFilter === 'function') {
      if (!mouthFilter || mouthFilter.cfg.steps !== ladder.length - 1) mouthFilter = createMouthFilter({ steps: ladder.length - 1 });
      mouthFilter.cfg.maxUp = mouthFilter.cfg.maxDown = clamp(tune.mouthCap, 0.5, 3);
      jaw = mouthFilter.step(jaw, dt, out.seal);
    } else mouthFilter = null;

    const w = {}; for (const m of available) w[m] = 0;
    // openness -> position on the ladder [closed, open_1..open_N]; blend only the two nearest steps
    const pos = clamp(jaw, 0, 1) * (ladder.length - 1);
    const i = Math.min(ladder.length - 2, Math.floor(pos)), f = pos - i;
    w[ladder[i]] += 1 - f; w[ladder[i + 1]] += f;
    // lip shape: move part of the open mouth toward "ee" or "oo"
    const tint = Math.min(1, jaw * 2.5);
    const e = (w.mouth_ee !== undefined ? eeS : 0) * tint, u = (w.mouth_oo !== undefined ? ooS : 0) * tint;
    const openShare = 1 - w.base_closed;
    if (e + u > 0) {
      for (const m of ladder) if (m !== 'base_closed') w[m] *= (1 - e - u);
      if (w.mouth_ee !== undefined) w.mouth_ee = e * openShare;
      if (w.mouth_oo !== undefined) w.mouth_oo = u * openShare;
    }
    // "f"/"v": lower lip under the upper teeth; takes over the mouth while it lasts
    if (w.mouth_fv !== undefined && fvS > 0.02) {
      const f = Math.min(1, fvS);
      for (const m of available) if (m !== 'mouth_fv') w[m] *= (1 - f);
      w.mouth_fv = f;
    }
    // smile blends in only while the mouth is (nearly) closed, fading out as speech opens the mouth
    if (w.mouth_smile !== undefined) {
      // slow gate (250 ms) instead of the instant mouth opening: the smile must not flicker at every syllable
      smileGate += ((mode === 'speaking' || jaw > 0.03 ? 0 : 1) - smileGate) * (1 - Math.exp(-dt / 250));
      const sm = smileLevel * smileGate * clamp(1 - jaw * 6, 0, 1);
      if (sm > 0.002) { for (const m of available) if (m !== 'mouth_smile') w[m] *= (1 - sm); w.mouth_smile = sm; }
    }
    for (const m of available) weights[m] = w[m];
    target = available.reduce((b, m) => (w[m] > w[b] ? m : b), 'base_closed');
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
    try {
      L.torso = mk(py - 0.095 * h, 0, py - 0.035 * h, 1);
      L.head = mk(py + 0.03 * h, 1, py + 0.09 * h, 0);
    } catch (e) { L.torso = null; L.head = null; }       // very old browser: whole person moves as one
  }
  function bodyPose(now) {
    if (!layers || reducedMotion) return { x: 0, y: 0 };
    const t = now / 1000, TAU = Math.PI * 2;
    // shoulders: breathing rise/fall, a slight lift while talking, a very slow weight shift
    return { x: 0.35 * Math.sin(TAU * 0.05 * t + 0.5), y: 1.1 * Math.sin(TAU * t / 4.2) + 0.7 * jawSlow };
  }
  let body = { x: 0, y: 0 };

  // Gentle head motion: slow idle sway, plus a slight dip and tilt rhythm while talking. A few pixels only.
  let jawSlow = 0;
  function headPose(now, dt) {
    if (!layers || reducedMotion) return { x: 0, y: 0, r: 0 };
    jawSlow += (jaw - jawSlow) * (1 - Math.exp(-dt / 300));
    const t = now / 1000, TAU = Math.PI * 2;
    const x = 1.2 * Math.sin(TAU * 0.11 * t) + 0.5 * Math.sin(TAU * 0.23 * t + 1);
    const breath = 0.9 * Math.sin(TAU * t / 4.2);                         // ~14 breaths a minute, under 1 px
    const nod = nodOffset(now);
    const think = mode === 'thinking' ? 1 : 0;
    thinkS += (think - thinkS) * (1 - Math.exp(-dt / 400));
    const y = 0.8 * Math.sin(TAU * 0.09 * t + 2) + 1.8 * jawSlow + breath + 3.2 * nod - 0.8 * thinkS;
    const r = (0.30 * Math.sin(TAU * 0.07 * t) + 0.45 * jawSlow * Math.sin(TAU * 0.45 * t) + 0.35 * nod + 0.4 * thinkS) * Math.PI / 180;
    return { x, y, r };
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
    const half = clamp(blink * 2, 0, 1) * (1 - clamp(blink * 2 - 1, 0, 1)), shut = clamp(blink * 2 - 1, 0, 1);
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
    getStats: () => ({ assets: ASSETS, fps, p95, frames: frameCount, fullRateFrames: fpsGuard ? fpsGuard.count : 0, blink, smile: smileLevel, shapes: available.length, mouth: target, fallback, running: !!rafId,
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
