/* ==================================================================
   SEATS — the postures compendium and its readiness ladder.
   Safety first: a seat higher on the ladder is suggested only after enough pain-free sits of
   enough minutes in the seat below, and any "it hurt" in recent sits holds the suggestion back.
   Only an explicit "comfortable" counts as pain-free. Every seat stays open to read.
   ================================================================== */

const SEAT_BY_ID = {};
SEATS.forEach((s) => { SEAT_BY_ID[s.id] = s; });
function seatTitle(id) { return (SEAT_BY_ID[id] && SEAT_BY_ID[id].title) || id; }

function seatRows(seatId) {
  const out = [];
  allSessions().forEach((s) => s.entries.forEach((e) => { if (e.seat === seatId) out.push(e); }));
  return out;
}
const painRecent = (seatId) => seatRows(seatId).slice(-3).some((e) => e.comfort === 'pain');
// { open, ready, have, need, pain, below }
function seatStatus(s) {
  if (!s.requires) return { open: true, ready: true, pain: painRecent(s.id) };
  const r = s.requires, below = SEAT_BY_ID[r.seat];
  const have = seatRows(r.seat).filter((e) => e.min >= r.minutes && e.comfort === 'ok').length;
  const pain = painRecent(r.seat) || painRecent(s.id);
  return { open: false, ready: have >= r.sits && !pain, have: Math.min(have, r.sits), need: r.sits, minutes: r.minutes, pain: pain, below: below };
}
function seatStatusText(s) {
  const st = seatStatus(s);
  if (st.pain) return '⚠️ ' + t('A recent sit hurt. Stay a step down and work on the preparation first.');
  if (st.open) return '';
  if (st.ready) return '✓ ' + t('Ready to try, after {n} pain-free sits in {seat}', { n: st.need, seat: st.below ? st.below.title : '' });
  return '🔒 ' + t('Suggested after {need} pain-free sits of {min}+ minutes in {seat} ({have} so far)', { need: st.need, min: st.minutes, seat: st.below ? st.below.title : '', have: st.have });
}

function renderSeats(main) {
  const ladder = SEATS.filter((s) => s.requires || s.rung === 0).slice().sort((a, b) => (a.rung || 0) - (b.rung || 0));
  main.innerHTML = `<div class="muted" style="margin:4px 0 10px">${esc(t('Any of these is a complete practice. Climb only as far as your hips and knees are happy to go.'))}</div>`
    + ladder.map((s) => `
      <div class="seat-card" tabindex="0" role="button" onclick="openSeat('${esc(s.id)}')">
        <div class="seat-rung">${s.requires || s.rung ? esc(String(s.rung)) : '·'}</div>
        <div class="seat-info"><div class="seat-title">${esc(s.title)}</div><div class="muted">${esc(s.suits || '')}</div>
          ${seatStatusText(s) ? `<div class="seat-status">${esc(seatStatusText(s))}</div>` : ''}</div>
      </div>`).join('');
}

function openSeat(id) {
  const s = SEAT_BY_ID[id];
  if (!s) return;
  const list = (arr, tag) => (arr && arr.length ? `<${tag}>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</${tag}>` : '');
  const section = (title, body, cls) => (body ? `<div class="section"><div class="section-title ${cls || ''}">${title}</div><div class="section-content">${body}</div></div>` : '');
  const used = seatRows(id).length;
  showOverlay(`
    <div class="overlay" id="seat-ov">
      <div class="sheet">
        <div class="sheet-head"><div class="t">${esc(s.title)}</div><button class="btn small" id="seat-close" aria-label="${esc(t('Close'))}">✕</button></div>
        <div class="sheet-body">
          ${figureHtml(s.motion)}
          <div class="quick-cue" style="margin-top:0">${esc(s.suits || '')}</div>
          ${seatStatusText(s) ? `<div class="seat-status">${esc(seatStatusText(s))}</div>` : ''}
          ${used ? `<div class="muted">${esc(t.n('You have sat here {n} time', 'You have sat here {n} times', used))}</div>` : ''}
          ${section('🧺 ' + esc(t('Props')), list(s.props, 'ul'))}
          ${section('⬇ ' + esc(t('Getting in')), list(s.enter, 'ol'))}
          ${section('✔ ' + esc(t('Check')), list(s.checks, 'ul'))}
          ${section('⬆ ' + esc(t('Getting out')), list(s.exit, 'ol'))}
          ${section('🩹 ' + esc(t('If something aches')), (s.aches || []).length ? `<ul>${s.aches.map((a) => `<li><strong>${esc(a.issue)}:</strong> ${esc(a.fix)}</li>`).join('')}</ul>` : '')}
          ${section('🧘 ' + esc(t('Preparation')), (s.prep || []).length ? `<ul>${s.prep.map((p) => p.exId && EX_BY_ID[p.exId]
            ? `<li><button type="button" class="linkish" onclick="openRecipe('${esc(p.exId)}')">${esc(EX_BY_ID[p.exId].title)}</button></li>`
            : `<li>${esc(p.text || '')}</li>`).join('')}</ul>` : '')}
          ${section('⚠️ ' + esc(t('Not for you if')), list(s.avoid, 'ul'), 'warn')}
        </div>
        <div class="sheet-foot"><button class="btn accent" id="seat-use">🪑 ${esc(t('Sit here next time'))}</button></div>
      </div>
    </div>`);
  $('seat-close').addEventListener('click', closeOverlay);
  $('seat-ov').addEventListener('click', (e) => { if (e.target.id === 'seat-ov') closeOverlay(); });
  mountFigures($('seat-ov'));
  $('seat-use').addEventListener('click', () => { state.lastSeat = id; saveState(); closeOverlay(); toast(t('{seat} is your seat for the next sit', { seat: s.title })); });
}

// the seat picker in the log sheet: the practice's suggested seats first, then the rest
function seatPickerHtml(ex) {
  if (!SEATS.length) return '';
  const pref = (ex && ex.seats) || [];
  const order = pref.filter((id) => SEAT_BY_ID[id]).concat(SEATS.map((s) => s.id).filter((id) => pref.indexOf(id) < 0));
  const pick = state.lastSeat && SEAT_BY_ID[state.lastSeat] ? state.lastSeat : (pref[0] || '');
  return `<div class="field-label">${esc(t('Seat'))}</div>
    <select class="var-select" id="ls-seat" aria-label="${esc(t('Seat'))}">
      <option value="">${esc(t('No particular seat'))}</option>
      ${order.map((id) => `<option value="${esc(id)}" ${id === pick ? 'selected' : ''}>${esc(seatTitle(id))}${seatStatus(SEAT_BY_ID[id]).pain ? ' ⚠️' : ''}</option>`).join('')}
    </select>`;
}

function seatLadderHtml() {
  const ladder = SEATS.filter((s) => s.requires).sort((a, b) => a.rung - b.rung);
  if (!ladder.length) return '';
  const first = SEATS.find((s) => s.rung === 0 && SEATS.some((x) => x.requires && x.requires.seat === s.id));
  const rungs = [first].concat(ladder).filter(Boolean);
  const top = rungs.filter((s) => seatStatus(s).ready).pop();
  return `<div class="card"><h2>🪑 ${esc(t('Seat ladder'))}</h2>
    <ol class="ladder">${rungs.map((s) => {
      const st = seatStatus(s), cur = s === top;
      return `<li class="${st.ready && !cur ? 'done' : cur ? 'cur' : ''}" tabindex="0" role="button" onclick="openSeat('${esc(s.id)}')">
        <span class="rung-name">${cur ? '▶ ' : st.ready ? '✓ ' : ''}${esc(s.title)}</span>
        ${!st.open && !st.ready ? `<span class="muted">${esc(t('{have}/{need} pain-free sits', { have: st.have, need: st.need }))}</span>` : ''}
        ${st.pain ? '<span class="muted">⚠️</span>' : ''}
      </li>`;
    }).join('')}</ol>
    <div class="muted">${esc(t('A chair, a bench or a cushion is a complete practice. The ladder is there if you want it, never a test.'))}</div></div>`;
}
