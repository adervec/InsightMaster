/* ==================================================================
   MANTRA GENERATOR — pick an intention and a style; the app suggests a word, a breath-paired
   phrase, a short phrase or a sound from the content's word banks (secular only). Save the ones
   you like; use one as the anchor of a word-anchor sit, shown in the timer.
   ================================================================== */

// i18n-keys: A word | With the breath | A phrase | A sound
const MANTRA_STYLES = [['words', 'A word'], ['pairs', 'With the breath'], ['phrases', 'A phrase'], ['sounds', 'A sound']];
const MANTRA_PRACTICE = 'word-anchor';
let mIntent = '', mStyle = 'words', mNow = '';

function mantraPool(intentId, style) {
  if (style === 'sounds') return (MANTRA_BANK.sounds || []).map((s) => s.text);
  const it = (MANTRA_BANK.intentions || []).find((x) => x.id === intentId) || (MANTRA_BANK.intentions || [])[0];
  if (!it) return [];
  return (it[style] || []).map((x) => (Array.isArray(x) ? x.join(' / ') : x));
}
function mantraPick(pool, seed) {
  if (!pool.length) return '';
  const i = seed == null ? Math.floor(Math.random() * pool.length) : seed % pool.length; // ponytail: a suggestion, not a secret
  return pool[i];
}
// the same suggestion all day, a different one tomorrow
function mantraOfTheDay() {
  const its = MANTRA_BANK.intentions || [];
  if (!its.length) return null;
  let h = 7; for (const c of todayStr()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const it = its[h % its.length], pool = (it.pairs || []).map((x) => x.join(' / ')).concat(it.phrases || []);
  return { intent: it, text: mantraPick(pool, h >>> 3) };
}

function renderMantras(main) {
  const its = MANTRA_BANK.intentions || [];
  if (!its.length) { main.innerHTML = `<div class="no-results">${esc(t('No mantra word banks in this library.'))}</div>`; return; }
  if (!mIntent) mIntent = its[0].id;
  if (!mNow) mNow = mantraPick(mantraPool(mIntent, mStyle));
  const day = mantraOfTheDay();
  const saved = state.mantras || [];
  main.innerHTML = `
    <div class="card mantra-card">
      ${day ? `<div class="muted">${esc(t('Today’s mantra · {intent}', { intent: day.intent.label }))}</div><div class="mantra-day">${esc(day.text)}</div>` : ''}
      <div class="field-label">${esc(t('I would like'))}</div>
      <div class="filter-pills" id="m-intent">${its.map((it) => `<button type="button" class="pill ${it.id === mIntent ? 'active' : ''}" data-v="${esc(it.id)}" aria-pressed="${it.id === mIntent}">${esc(it.label)}</button>`).join('')}</div>
      <div class="field-label">${esc(t('As'))}</div>
      <div class="filter-pills" id="m-style">${MANTRA_STYLES.map(([id, label]) => `<button type="button" class="pill ${id === mStyle ? 'active' : ''}" data-v="${id}" aria-pressed="${id === mStyle}">${esc(t(label))}</button>`).join('')}</div>
      <div class="mantra-now" id="m-now" aria-live="polite">${esc(mNow || '…')}</div>
      <div class="btn-row">
        <button class="btn" id="m-again">🎲 ${esc(t('Another'))}</button>
        <button class="btn" id="m-save">♡ ${esc(t('Save'))}</button>
        <button class="btn accent" id="m-use">⏱ ${esc(t('Sit with it'))}</button>
      </div>
      <input class="text-input" id="m-own" maxlength="80" placeholder="${esc(t('Or type your own'))}" aria-label="${esc(t('Your own mantra'))}">
    </div>
    ${saved.length ? `<div class="card"><h2>♡ ${esc(t('Saved'))}</h2>${saved.map((m, i) => `
      <div class="entry-row"><div class="e-name">${esc(m.text)}</div>
        <button class="btn small" onclick="useMantra(${i})">⏱</button>
        <button class="entry-x" onclick="dropMantra(${i})" aria-label="${esc(t('Remove'))}">✕</button></div>`).join('')}</div>` : ''}`;
  const pills = (sel, set) => main.querySelectorAll(sel + ' .pill').forEach((b) => b.addEventListener('click', () => { set(b.dataset.v); mNow = mantraPick(mantraPool(mIntent, mStyle)); renderMantras(main); }));
  pills('#m-intent', (v) => { mIntent = v; });
  pills('#m-style', (v) => { mStyle = v; });
  $('m-again').addEventListener('click', () => {
    const pool = mantraPool(mIntent, mStyle).filter((x) => x !== mNow);
    mNow = mantraPick(pool.length ? pool : mantraPool(mIntent, mStyle));
    $('m-now').textContent = mNow;
    fx($('m-now'), 'swap');
  });
  const current = () => ($('m-own').value || '').trim().slice(0, 80) || mNow;
  $('m-save').addEventListener('click', () => {
    const text = current();
    if (!text) return;
    state.mantras = (state.mantras || []).filter((m) => m.text !== text).concat([{ text: text, at: Date.now() }]).slice(-30);
    mNow = text; // what you saved stays the one on screen
    saveState(); toast(t('Mantra saved')); renderMantras(main);
  });
  $('m-use').addEventListener('click', () => sitWithMantra(current()));
}
function sitWithMantra(text) {
  if (!text) return;
  state.mantra = text;
  saveState();
  const ex = EX_BY_ID[MANTRA_PRACTICE];
  startTimer({ exId: ex ? ex.id : CUSTOM_PREFIX + t('Mantra sit'), min: ex ? suggestedMin(ex, (ex.variations || [])[0]) : 10, mantra: text });
}
function useMantra(i) { const m = (state.mantras || [])[i]; if (m) sitWithMantra(m.text); }
function dropMantra(i) {
  const gone = (state.mantras || [])[i];
  if (!gone) return;
  state.mantras.splice(i, 1); saveState(); renderLibrary();
  toast(t('Removed {name}', { name: gone.text }), () => { state.mantras.splice(i, 0, gone); saveState(); renderLibrary(); });
}
// the anchor the timer shows: the mantra the sit was started with, or your current one for a word-anchor sit
function timerMantra(step) { return step.mantra || (step.exId === MANTRA_PRACTICE ? state.mantra || '' : ''); }
