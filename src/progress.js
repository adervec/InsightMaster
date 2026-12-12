/* ==================================================================
   PROGRESSION — three layers, all computed from the log (nothing here is a second source of truth):
     1. stages within one practice (each with a goal of qualifying sits, and an optional yes/no check)
     2. a ladder of practices within each school (the content's `ladders`), recommending the next rung
     3. levels per school and overall, from practice time plus a bonus for every stage passed
   The only stored state is which stage you have chosen to stand on (state.progress), so moving up
   is always the reader's decision. Courses (day-by-day programmes) live here too.
   ================================================================== */

const STAGE_BONUS = 30;            // minutes of credit for each stage passed
const STAGELESS_SITS = 5;          // a practice with no stages counts as done after this many sits…
const STAGELESS_MIN = 5;           // …of at least this many minutes
const LEVEL_CAP = 20;

function exEntries(exId) {
  const out = [];
  allSessions().forEach((s) => s.entries.forEach((e) => { if (e.exId === exId) out.push({ e: e, date: s.date }); }));
  return out;
}
function stagesOf(exId) { const ex = exFor(exId); return (ex && ex.stages) || []; }
function stageIndex(exId) { const p = (state.progress || {})[exId]; return p ? Math.min(p.stage, stagesOf(exId).length) : 0; }

// where you stand on one practice: { stages, idx, stage, done, need, mastered, ready }
function stageStatus(exId) {
  const stages = stagesOf(exId);
  const rows = exEntries(exId);
  if (!stages.length) {
    const done = rows.filter((r) => r.e.min >= STAGELESS_MIN).length;
    return { stages: stages, idx: 0, stage: null, done: Math.min(done, STAGELESS_SITS), need: STAGELESS_SITS, mastered: done >= STAGELESS_SITS, ready: false };
  }
  const idx = stageIndex(exId);
  if (idx >= stages.length) return { stages: stages, idx: idx, stage: null, done: 0, need: 0, mastered: true, ready: false };
  const st = stages[idx], since = ((state.progress || {})[exId] || {}).since || '';
  const done = rows.filter((r) => r.date >= since && r.e.min >= st.goal.minutes && (!st.check || r.e.check === true)).length;
  return { stages: stages, idx: idx, stage: st, done: Math.min(done, st.goal.sessions), need: st.goal.sessions, mastered: false, ready: done >= st.goal.sessions };
}
function moveUp(exId) {
  const s = stageStatus(exId);
  if (!s.ready) return;
  state.progress = state.progress || {};
  state.progress[exId] = { stage: s.idx + 1, since: todayStr() };
  saveState();
  const next = stagesOf(exId)[s.idx + 1];
  celebrate(!next);
  toast(next ? t('Moved up to stage {n}: {name}', { n: s.idx + 2, name: next.name }) : t('Every stage of {name} done', { name: (exFor(exId) || {}).title || exId }));
  renderAll();
}
function stageLineHtml(exId) {
  const s = stageStatus(exId);
  if (!s.stages.length) return '';
  if (s.mastered) return `<div class="stage-line done">🏁 ${esc(t('Every stage done'))}</div>`;
  return `<div class="stage-line">
    <span>🪜 ${esc(t('Stage {i} of {n}: {name}', { i: s.idx + 1, n: s.stages.length, name: s.stage.name }))}</span>
    <span class="muted">${esc(t.n('{done} of {n} sit of {min}+ min', '{done} of {n} sits of {min}+ min', s.need, { done: s.done, min: s.stage.goal.minutes }))}</span>
    ${s.ready ? `<button class="btn small accent" onclick="event.stopPropagation(); moveUp('${esc(exId)}')">⬆ ${esc(t('Move up'))}</button>` : ''}
  </div>`;
}

/* ---------- ladders and levels ---------- */
function schoolOf(exId) { const ex = exFor(exId); return ex && ex.mega; }
function ladderFor(school) { return (LADDERS[school] || []).filter((id) => EX_BY_ID[id]); }
function rungDone(exId) { return stageStatus(exId).mastered; }
function nextRung(school) { return ladderFor(school).find((id) => !rungDone(id)) || null; }
function schoolXp(school) {
  let xp = 0;
  allSessions().forEach((s) => s.entries.forEach((e) => { if (schoolOf(e.exId) === school) xp += e.min; }));
  exercises.forEach((ex) => { if (ex.mega === school) xp += STAGE_BONUS * Math.min(stageIndex(ex.id), (ex.stages || []).length); });
  return xp;
}
// level 1 at 0, each level a little further than the last; level 20 is roughly 100 hours in one school
function levelOf(xp) {
  const lv = Math.min(LEVEL_CAP, 1 + Math.floor(Math.sqrt(xp / 16)));
  const at = (l) => 16 * (l - 1) * (l - 1);
  return { level: lv, into: xp - at(lv), span: lv >= LEVEL_CAP ? 0 : at(lv + 1) - at(lv), xp: xp };
}

/* ---------- courses ---------- */
function courseState(id) { return ((state.courses || {})[id]) || { day: 0, last: '' }; }
function courseToday(c) {
  const st = courseState(c.id);
  if (st.day >= c.days.length) return { done: true };
  return { day: st.day, available: st.last < todayStr(), done: false };
}
function startCourseDay(id) {
  const c = COURSES.find((x) => x.id === id);
  if (!c) return;
  const now = courseToday(c);
  if (now.done || !now.available) return;
  const d = c.days[now.day];
  startPlanQueue(d.steps.map((s) => ({ ...s })), 'course:' + c.id + ':' + now.day, t('{course}, day {n}', { course: c.name, n: now.day + 1 }));
}
// called when a timer queue finishes: a course day counts once its last step is done
function courseDayFinished(planId) {
  const m = /^course:(.+):(\d+)$/.exec(planId || '');
  if (!m) return;
  const c = COURSES.find((x) => x.id === m[1]);
  if (!c || courseState(c.id).day !== +m[2]) return;
  state.courses = state.courses || {};
  state.courses[c.id] = { day: +m[2] + 1, last: todayStr() };
  saveState();
  toast(+m[2] + 1 >= c.days.length ? t('Course complete: {name}', { name: c.name }) : t('Day {n} of {total} done', { n: +m[2] + 1, total: c.days.length }));
}

/* ---------- the Path tab ---------- */
function renderPath() {
  const p = $('panel-path');
  if (!p) return;
  const schools = Object.keys(MEGA_LABELS).filter((m) => exercises.some((ex) => ex.mega === m));
  const total = schools.reduce((a, m) => a + schoolXp(m), 0);
  const all = levelOf(total);
  const bar = (lv) => `<div class="mile-bar"><div class="f" style="width:${lv.span ? Math.round(lv.into / lv.span * 100) : 100}%"></div></div>`;
  p.innerHTML = `
    <div class="card path-hero">
      <h2>🧭 ${esc(t('Your path'))}</h2>
      <div class="path-level"><span class="lv">${all.level}</span><span>${esc(t('Overall level'))}<br><span class="muted">${esc(t('{xp} points · practice minutes plus every stage you pass', { xp: fmtNum(all.xp, 0) }))}</span></span></div>
      ${bar(all)}
      <div class="muted" style="margin-top:6px">${esc(t('Every sit also counts toward Focus (PSI) on the hub’s character sheet.'))}</div>
    </div>
    ${COURSES.length ? `<div class="card"><h2>📅 ${esc(t('Courses'))}</h2>${COURSES.map((c) => {
      const now = courseToday(c), st = courseState(c.id);
      const day = now.done ? null : c.days[now.day];
      return `<div class="course-row">
        <div class="ci"><strong>${esc(c.name)}</strong><br><span class="muted">${esc(c.desc || '')}</span>
          <div class="mile-bar"><div class="f" style="width:${Math.round(st.day / c.days.length * 100)}%"></div></div>
          <span class="muted">${now.done ? esc(t('Complete')) : esc(t('Day {n} of {total}: {title}', { n: now.day + 1, total: c.days.length, title: day.title }))}</span></div>
        ${now.done ? '' : now.available
          ? `<button class="btn small accent" onclick="startCourseDay('${esc(c.id)}')">▶ ${esc(st.day ? t('Today’s session') : t('Start'))}</button>`
          : `<span class="muted">${esc(t('Next day unlocks tomorrow'))}</span>`}
      </div>`;
    }).join('')}</div>` : ''}
    ${seatLadderHtml()}
    ${schools.map((m) => {
      const lv = levelOf(schoolXp(m)), rungs = ladderFor(m), next = nextRung(m);
      return `<div class="card school-card" style="${megaVar(m)}">
        <h2><span class="school-dot"></span>${esc(MEGA_LABELS[m] || m)} <span class="muted">${esc(t('Level {n}', { n: lv.level }))}</span></h2>
        ${bar(lv)}
        <ol class="ladder">${rungs.map((id) => {
          const ex = EX_BY_ID[id], done = rungDone(id), cur = id === next, s = stageStatus(id);
          return `<li class="${done ? 'done' : cur ? 'cur' : ''}" tabindex="0" role="button" onclick="openRecipe('${esc(id)}')">
            <span class="rung-name">${done ? '✓ ' : cur ? '▶ ' : ''}${esc(ex.title)}</span>
            ${cur && s.stages.length ? `<span class="muted">${esc(t('Stage {i} of {n}', { i: s.idx + 1, n: s.stages.length }))} · ${esc(t('{done}/{n} sits', { done: s.done, n: s.need }))}</span>` : ''}
            ${cur && !s.stages.length ? `<span class="muted">${esc(t('{done}/{n} sits', { done: s.done, n: s.need }))}</span>` : ''}
          </li>`;
        }).join('')}</ol>
        ${next ? `<div class="muted">${esc(t('Recommended next: {name}. Everything stays open in the library.', { name: EX_BY_ID[next].title }))}</div>` : `<div class="muted">🏁 ${esc(t('Every rung of this school done'))}</div>`}
      </div>`;
    }).join('')}`;
}

/* ---------- after the sit: one short check-in ---------- */
// asks only what applies: how you feel now, each stage's yes/no check, how the seat felt, and a reflection
function afterSit(entries) {
  const asks = [];
  if (state.checkin) asks.push({ kind: 'feel' });
  entries.forEach((e) => {
    const s = stageStatus(e.exId);
    if (s.stage && s.stage.check && e.min >= s.stage.goal.minutes) asks.push({ kind: 'check', e: e, q: s.stage.check });
    if (e.seat) asks.push({ kind: 'seat', e: e });
    const ex = exFor(e.exId);
    if (ex && ex.prompt) asks.push({ kind: 'prompt', e: e, q: ex.prompt });
  });
  if (!asks.length || !active) return;
  showOverlay(`
    <div class="overlay center" id="as-ov">
      <div class="sheet">
        <div class="sheet-head"><div class="t">✨ ${esc(t('After the sit'))}</div></div>
        <div class="sheet-body">
          ${asks.map((a, i) => a.kind === 'feel' ? `
            <div class="field-label">${esc(t('How do you feel now?'))}</div>
            <div class="feel-row">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="feel as-feel" data-n="${n}">${FEELS[n].i}<span class="fl">${esc(t(FEELS[n].l))}</span></button>`).join('')}</div>`
          : a.kind === 'check' ? `
            <div class="field-label">${esc(a.q)}</div>
            <div class="btn-row"><button type="button" class="btn small as-yn" data-i="${i}" data-v="1">${esc(t('Yes'))}</button><button type="button" class="btn small as-yn" data-i="${i}" data-v="0">${esc(t('Not yet'))}</button></div>`
          : a.kind === 'seat' ? `
            <div class="field-label">${esc(t('How did {seat} feel?', { seat: seatTitle(a.e.seat) }))}</div>
            <div class="btn-row">${[['ok', '🙂', t('Comfortable')], ['ache', '😐', t('Achy')], ['pain', '⚠️', t('It hurt')]].map(([v, icon, label]) =>
              `<button type="button" class="btn small as-seat" data-i="${i}" data-v="${v}">${icon} ${esc(label)}</button>`).join('')}</div>`
          : `
            <div class="field-label">${esc(a.q)}</div>
            <textarea class="session-note as-prompt" data-i="${i}" placeholder="${esc(t('A few words are plenty'))}"></textarea>`).join('')}
        </div>
        <div class="sheet-foot"><button class="btn primary" id="as-done">${esc(t('Done'))}</button><button class="btn" id="as-skip">${esc(t('Skip'))}</button></div>
      </div>
    </div>`);
  const pick = (sel, fn) => document.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => {
    b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    fn(b);
  }));
  pick('.as-feel', (b) => { active.feel = +b.dataset.n; });
  pick('.as-yn', (b) => { asks[+b.dataset.i].e.check = b.dataset.v === '1'; });
  pick('.as-seat', (b) => { asks[+b.dataset.i].e.comfort = b.dataset.v; });
  const finish = () => {
    document.querySelectorAll('.as-prompt').forEach((ta) => {
      const text = ta.value.trim();
      if (text) active.notes = (active.notes ? active.notes + '\n' : '') + asks[+ta.dataset.i].q + ' ' + text;
    });
    active.updatedAt = Date.now();
    savePending();
    closeOverlay();
    renderAll();
    const pain = entries.find((e) => e.comfort === 'pain');
    if (pain) toast(t('Noted. Next time try a gentler seat; the Seats guide shows one a step down.'));
    else { const ready = entries.find((e) => stageStatus(e.exId).ready); if (ready) toast(t('Stage goal reached. Move up from the library or the Path tab.')); }
  };
  $('as-done').addEventListener('click', finish);
  $('as-skip').addEventListener('click', () => { closeOverlay(); renderAll(); });
}
