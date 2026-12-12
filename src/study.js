/* ==================================================================
   STUDY: read / unread, and "Listen" — the unread glossary terms and practice
   write-ups spoken one after another like a podcast (GymTracker's study podcast).
   An entry counts as read once it was heard to the end, or ticked by hand.
   state.studyRead = { 'g:<term>' | 'p:<exId>': { at, src: 'manual' | 'listen' } }
   ================================================================== */
// i18n-keys: Glossary and practices | Glossary only | Practices only | In order | Shuffled

const studyKey = (kind, id) => (kind === 'g' ? 'g:' : 'p:') + id;
const isStudyRead = (k) => !!(state.studyRead || {})[k];
function setStudyRead(k, on, src) {
  state.studyRead = { ...(state.studyRead || {}) };
  if (on) state.studyRead[k] = { at: appFont && appFont.fmt ? appFont.fmt.iso(new Date()) : new Date().toISOString(), src: src || 'manual' }; // iso-ok: fallback before font.js
  else delete state.studyRead[k];
  saveState();
}
const plain = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const spoken = (s) => plain(s).replace(/(\d)\s*[-–—]\s*(\d)/g, '$1 to $2').replace(/%/g, ' percent').replace(/&/g, ' and ')
  .replace(/~/g, 'about ').replace(/→/g, ' then ').replace(/\be\.g\.,?/gi, 'for example').replace(/\bi\.e\.,?/gi, 'that is').replace(/[“”"]/g, '');
const sentence = (s) => { s = spoken(s); return s && !/[.!?]$/.test(s) ? s + '.' : s; };

function practiceNarration(ex) {
  const g = ex.general || {};
  const part = (lead, list) => (list && list.length ? lead + ' ' + list.map(sentence).join(' ') + ' ' : '');
  return `${spoken(ex.title)}. ${sentence(ex.quickCue)} ${part('To set up:', g.setup)}${part('The method:', g.movement)}${part('Watch out for this:', g.mistakes)}${ex.caution ? 'A caution: ' + sentence(ex.caution) : ''}`;
}
const glossNarration = (g) => `${spoken(g.term)}${g.aka ? ', also called ' + spoken(g.aka) + ',' : ''}. ${sentence(g.def)}`;

// the unread queue: glossary terms (by category, then A to Z), then practices (by school, library order)
function studyQueue(what, order) {
  let items = [];
  if (what !== 'p') {
    const cats = glossaryCategories.map((c) => c.id);
    items = items.concat(glossary.filter((g) => !isStudyRead(studyKey('g', g.term)))
      .sort((a, b) => (cats.indexOf(a.cat) - cats.indexOf(b.cat)) || a.term.localeCompare(b.term))
      .map((g) => ({ key: studyKey('g', g.term), label: g.term, text: glossNarration(g) })));
  }
  if (what !== 'g') {
    const megas = Object.keys(MEGA_LABELS);
    items = items.concat(exercises.filter((ex) => !isStudyRead(studyKey('p', ex.id)))
      .map((ex, i) => ({ ex, i })).sort((a, b) => (megas.indexOf(a.ex.mega) - megas.indexOf(b.ex.mega)) || a.i - b.i)
      .map(({ ex }) => ({ key: studyKey('p', ex.id), label: ex.title, text: practiceNarration(ex) })));
  }
  if (order === 'shuffle') for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; } // ponytail: shuffle order, not a secret
  return items;
}
const studyUnread = (what) => studyQueue(what || 'all', 'order').length;

/* ---------- the player ---------- */
let POD = null; // { items, idx, chunks, ci, paused, gen }
const podOk = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
// long text is spoken in sentence groups: some engines stop a single utterance after about 15 seconds
const chunks = (s) => (s.match(/[^.!?]+[.!?]*\s*/g) || [s]).reduce((out, snt) => {
  if (out.length && (out[out.length - 1] + snt).length < 220) out[out.length - 1] += snt; else out.push(snt);
  return out;
}, []).map((x) => x.trim()).filter(Boolean);

function studyListen() {
  if (!podOk()) { toast(t('Speech is not available in this browser')); return; }
  const p = state.studyPod || {};
  let items = studyQueue(p.what || 'all', p.order || 'order');
  if (!items.length) { toast(t('Nothing unread. You are all caught up.')); return; }
  const at = p.resumeKey ? items.findIndex((it) => it.key === p.resumeKey) : -1;
  if (at > 0) items = items.slice(at).concat(items.slice(0, at)); // pick up where you left off
  POD = { items, idx: 0, ci: 0, paused: false, gen: 0 };
  closeGloss();
  podSay(0);
}
function podSay(idx, fromChunk) {
  if (!POD) return;
  if (idx >= POD.items.length) { studyStop(); toast(t('That is everything unread. Well done.')); return; }
  const gen = ++POD.gen, it = POD.items[idx];
  POD.idx = idx; POD.ci = fromChunk || 0; POD.chunks = chunks(it.text); POD.paused = false;
  state.studyPod = { ...(state.studyPod || {}), resumeKey: it.key }; saveState();
  speechSynthesis.cancel();
  const next = () => {
    if (!POD || POD.gen !== gen) return;
    if (POD.ci >= POD.chunks.length) { setStudyRead(it.key, true, 'listen'); renderPodBar(); setTimeout(() => POD && POD.gen === gen && podSay(idx + 1), 700); return; }
    const u = new SpeechSynthesisUtterance(POD.chunks[POD.ci]);
    u.lang = 'en'; u.rate = 0.95; // the library's text is English
    u.volume = Math.min(1, ((state.sound && state.sound.volume) || 0.5) * 1.6);
    u.onend = () => { if (POD && POD.gen === gen && !POD.paused) { POD.ci++; next(); } };
    u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled' && POD && POD.gen === gen) { POD.ci++; next(); } };
    speechSynthesis.speak(u);
  };
  renderPodBar();
  next();
}
function podPause() {
  if (!POD) return;
  POD.paused = !POD.paused;
  if (POD.paused) { POD.gen++; speechSynthesis.cancel(); } // cancel, not pause: paused speech is lost on some phones
  else podSay(POD.idx, POD.ci); // resumes at the sentence group it stopped in
  renderPodBar();
}
function studyStop() { if (POD) POD.gen++; POD = null; try { speechSynthesis.cancel(); } catch (e) { /* none */ } renderPodBar(); }

function renderPodBar() {
  let bar = $('pod-bar');
  if (!POD) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'pod-bar'; bar.className = 'pod-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', t('Listening')); document.body.appendChild(bar); }
  const it = POD.items[POD.idx];
  bar.innerHTML = `<span class="pod-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><div class="pod-info"><div class="pod-n">🎧 ${esc(t('{n} of {total}', { n: POD.idx + 1, total: POD.items.length }))}</div><div class="pod-t">${esc(it.label)}</div></div>
    <button class="btn small" id="pod-play" aria-label="${esc(POD.paused ? t('Play') : t('Pause'))}">${POD.paused ? '▶' : '⏸'}</button>
    <button class="btn small" id="pod-next" aria-label="${esc(t('Next'))}">⏭</button>
    <button class="btn small" id="pod-stop" aria-label="${esc(t('Stop'))}">✕</button>`;
  bar.querySelector('.pod-eq').classList.toggle('on', !POD.paused);
  $('pod-play').onclick = podPause;
  $('pod-next').onclick = () => podSay(POD.idx + 1);
  $('pod-stop').onclick = studyStop;
}

// the study row at the top of the glossary panel
function renderStudyRow() {
  const el = $('study-row');
  if (!el) return;
  const p = state.studyPod || {}, what = p.what || 'all', order = p.order || 'order';
  el.innerHTML = `<button class="btn accent small" id="study-listen">🎧 ${esc(t.n('Listen to {n} unread', 'Listen to {n} unread', studyUnread(what)))}</button>
    <select class="mini" id="study-what" aria-label="${esc(t('What to listen to'))}">${[['all', 'Glossary and practices'], ['g', 'Glossary only'], ['p', 'Practices only']]
      .map(([v, l]) => `<option value="${v}" ${v === what ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}</select>
    <select class="mini" id="study-order" aria-label="${esc(t('Order'))}">${[['order', 'In order'], ['shuffle', 'Shuffled']]
      .map(([v, l]) => `<option value="${v}" ${v === order ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}</select>`;
  $('study-listen').onclick = studyListen;
  const set = (k) => (e) => { state.studyPod = { ...(state.studyPod || {}), [k]: e.target.value, resumeKey: '' }; saveState(); renderStudyRow(); };
  $('study-what').onchange = set('what');
  $('study-order').onchange = set('order');
}
// the read tick shown on a glossary term and in a practice's sheet
const readTickHtml = (k) => `<button type="button" class="read-tick ${isStudyRead(k) ? 'on' : ''}" data-read="${esc(k)}" aria-pressed="${isStudyRead(k)}">${isStudyRead(k) ? '✓ ' + esc(t('Read')) : esc(t('Mark read'))}</button>`;
function bindReadTicks(root) {
  root.querySelectorAll('.read-tick').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); const k = b.dataset.read; setStudyRead(k, !isStudyRead(k)); b.outerHTML = readTickHtml(k); bindReadTicks(root); renderStudyRow();
      fx(root.querySelector(`.read-tick[data-read="${CSS.escape(k)}"]`), 'pop'); };
  });
}
