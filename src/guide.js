/* ==================================================================
   GUIDED TIMER — timed steps, the breath pacer, spoken guidance and background sound.

   A step in the content is text, or { t: text, s: seconds }. At load the text replaces the
   object, so every list still renders as plain strings, and the seconds ride along on the array
   as __sec. A practice's stepMode decides how the timer uses them:
     scale (default)  the steps run once, stretched to the sit in proportion to their seconds
     cycle            the steps repeat at their exact seconds for the whole sit (a breath count)
   Nothing here needs the network: the voice is the browser's own, the sound is generated.
   ================================================================== */
const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function normalizeSteps() {
  const fix = (list) => {
    if (!Array.isArray(list) || list.__sec) return;
    const sec = list.map((s) => (s && typeof s === 'object' && Number.isFinite(s.s) && s.s > 0 ? s.s : null));
    list.forEach((s, i) => { if (s && typeof s === 'object') list[i] = String(s.t || ''); });
    if (sec.some((x) => x != null)) Object.defineProperty(list, '__sec', { value: sec });
  };
  exercises.forEach((ex) => {
    if (ex.general) { fix(ex.general.movement); fix(ex.general.setup); fix(ex.general.mistakes); }
    (ex.variations || []).forEach((v) => { fix(v.movement); fix(v.setup); fix(v.mistakes); });
  });
}

// how the timer should run one queued step: its step weights, mode and breath pacer
function stepMeta(step) {
  const ex = exFor(step.exId) || {}, v = getVar(step.exId, step.varId);
  const list = (v && v.movement) || (ex.general && ex.general.movement) || [];
  return {
    weights: list.__sec || list.map(() => null),
    mode: (v && v.stepMode) || ex.stepMode || 'scale',
    pacer: (v && v.pacer) || ex.pacer || null,
  };
}

// which step is current, elapsed ms into the sit (dur null = an open sit with no set length)
function cueIndexAt(el, dur) {
  const n = (T.steps || []).length;
  if (!n) return -1;
  const m = T.meta || { weights: [], mode: 'scale' };
  const given = (m.weights || []).filter((x) => x != null);
  const avg = given.length ? given.reduce((a, b) => a + b, 0) / given.length : 1;
  const w = Array.from({ length: n }, (_, i) => (m.weights && m.weights[i] != null ? m.weights[i] : (m.mode === 'cycle' ? 4 : avg)));
  const total = w.reduce((a, b) => a + b, 0);
  let pos;
  if (m.mode === 'cycle') pos = (el / 1000) % total;             // seconds into the current round
  else if (dur) pos = Math.min(0.9999, el / dur) * total;          // proportion of the sit
  else pos = Math.min(total - 0.001, el / 1000);                  // open sit: real seconds, then stay on the last step
  for (let i = 0; i < n; i++) { if (pos < w[i]) return i; pos -= w[i]; }
  return n - 1;
}

/* ---------- breath pacer ---------- */
// i18n-keys: Breathe in | Hold | Breathe out
const PACER_WORDS = ['Breathe in', 'Hold', 'Breathe out', 'Hold'];
function pacerHtml() {
  // the orb, a faint ring at the size it is heading for, an arc that closes as the phase ends, and the seconds left
  return `<div class="pacer" id="t-pacer" aria-live="off"><div class="pacer-orb">
    <svg class="pacer-ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="pr-track" cx="50" cy="50" r="46"/><circle class="pr-arc" id="t-pacer-arc" cx="50" cy="50" r="46" pathLength="100"/></svg>
    <div class="pacer-target" id="t-pacer-target"></div><div class="pacer-dot" id="t-pacer-dot"></div>
  </div><div class="pacer-line"><span class="pacer-word" id="t-pacer-word"></span><span class="pacer-count" id="t-pacer-count"></span></div></div>`;
}
function pacerTick(el) {
  const p = T && T.meta && T.meta.pacer;
  if (!p) return;
  const cyc = p.reduce((a, b) => a + b, 0);
  let x = (el / 1000) % cyc, ph = 0;
  while (ph < 3 && x >= p[ph]) { x -= p[ph]; ph++; } // zero-length holds are skipped on their own
  const arc = $('t-pacer-arc'), count = $('t-pacer-count');
  if (arc) { // every tick: the arc closes and the count runs down, so the end of the breath never surprises
    const fresh = ph !== T.pacerPh;
    arc.style.transition = fresh || REDUCED_MOTION ? 'none' : 'stroke-dashoffset 0.3s linear';
    arc.style.strokeDashoffset = String(100 - Math.min(100, (x / p[ph]) * 100));
    count.textContent = String(Math.max(1, Math.ceil(p[ph] - x)));
  }
  if (ph === T.pacerPh) return;
  T.pacerPh = ph;
  const dot = $('t-pacer-dot'), word = $('t-pacer-word');
  if (!dot) return;
  word.textContent = t(PACER_WORDS[ph]);
  $('t-pacer-target').classList.toggle('big', ph < 2);
  $('t-pacer').dataset.ph = ph;
  dot.style.transitionDuration = (REDUCED_MOTION ? 0 : Math.max(0.2, p[ph] - x)) + 's';
  dot.classList.toggle('big', ph < 2); // grows on the in-breath, stays full on the hold, shrinks on the out-breath
  if (state.sound.haptics && navigator.vibrate && (ph === 0 || ph === 2)) { try { navigator.vibrate(ph === 0 ? 25 : [12, 50, 12]); } catch (e) { /* no motor */ } }
}

/* ---------- spoken guidance ---------- */
function guideStep(i) {
  if (!state.guide.voice || !('speechSynthesis' in window) || !T || !T.steps[i]) return;
  try {
    const u = new SpeechSynthesisUtterance(T.steps[i]);
    u.lang = 'en'; // the library's own text is English for now (catalogue content is not translated)
    u.rate = 0.9;
    u.volume = Math.min(1, state.sound.volume * 1.6);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch (e) { /* no voice available */ }
}
function quietVoice() { try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { /* none */ } }

/* ---------- background sound, generated ---------- */
// i18n-keys: Rain | Brown noise | Waves
const AMBIENTS = [['off', 'Off'], ['rain', 'Rain'], ['brown', 'Brown noise'], ['waves', 'Waves']];
let _amb = null;
function ambientStart() {
  const kind = state.guide.ambient;
  if (!kind || kind === 'off' || _amb) return;
  try {
    _actx = _actx || new (window.AudioContext || window.webkitAudioContext)();
    if (_actx.state === 'suspended') _actx.resume();
    const ctx = _actx, len = ctx.sampleRate * 6, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { // ponytail: noise for sound only, so Math.random is right here
      const white = Math.random() * 2 - 1;
      if (kind === 'rain') d[i] = white * 0.45;
      else { last = (last + 0.02 * white) / 1.02; d[i] = last * 3.5; }
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = kind === 'rain' ? 'bandpass' : 'lowpass';
    filt.frequency.value = kind === 'rain' ? 1800 : 700;
    const g = ctx.createGain();
    const level = Math.max(0.02, state.sound.volume * 0.35);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 3);
    let lfo = null;
    if (kind === 'waves') { // a slow swell, about one wave every nine seconds
      const swell = ctx.createGain(); swell.gain.value = 0.6;
      lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
      const depth = ctx.createGain(); depth.gain.value = 0.4;
      lfo.connect(depth); depth.connect(swell.gain); lfo.start();
      src.connect(filt); filt.connect(swell); swell.connect(g);
    } else { src.connect(filt); filt.connect(g); }
    g.connect(ctx.destination);
    src.start();
    _amb = { src: src, g: g, lfo: lfo };
  } catch (e) { _amb = null; /* audio unavailable */ }
}
function ambientStop() {
  if (!_amb) return;
  const a = _amb; _amb = null;
  try {
    a.g.gain.setTargetAtTime(0.0001, _actx.currentTime, 0.5);
    setTimeout(() => { try { a.src.stop(); if (a.lfo) a.lfo.stop(); } catch (e) { /* already stopped */ } }, 2500);
  } catch (e) { /* gone */ }
}

/* ---------- the hooks the timer calls ---------- */
function guideStart() { if (POD) studyStop(); T.pacerPh = -1; ambientStart(); }
function guidePause() { quietVoice(); ambientStop(); if (T) T.pacerPh = -1; }
function guideResume() { ambientStart(); }
function guideStop() { quietVoice(); ambientStop(); }

function guideSettingsHtml() {
  return `
    <div class="card">
      <h2>🎧 ${t('Guidance')}</h2>
      ${'speechSynthesis' in window ? `<div class="set-row">
        <div class="sl">${t('Speak each step')}<br><span class="d">${t('Your device reads the next step aloud as the timer reaches it')}</span></div>
        <label class="switch"><input type="checkbox" id="set-voice" aria-label="${t('Speak each step')}" ${state.guide.voice ? 'checked' : ''}><span class="sl-track"></span></label>
      </div>` : ''}
      <div class="set-row">
        <div class="sl">${t('Background sound')}<br><span class="d">${t('Plays quietly while the timer runs')}</span></div>
        <select class="mini" id="set-ambient" aria-label="${t('Background sound')}">
          ${AMBIENTS.map(([id, label]) => `<option value="${id}" ${state.guide.ambient === id ? 'selected' : ''}>${esc(t(label))}</option>`).join('')}
        </select>
      </div>
    </div>`;
}
function bindGuideSettings() {
  const v = $('set-voice');
  if (v) v.addEventListener('change', (e) => { state.guide.voice = e.target.checked; saveState(); });
  $('set-ambient').addEventListener('change', (e) => { state.guide.ambient = e.target.value; saveState(); });
}
