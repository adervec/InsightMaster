/* ==================================================================
   CONTENT PACKS — import a pack in Settings, so the hosted app can use one.

   A pack is DATA. Every app on this site shares one origin, so an imported file is never run as
   code: it is read as JSON (the `window.IH_CONTENT = {…};` wrapper a pack build writes is cut
   away), cleaned (no markup in any text; icons only as plain SVG drawings), and stored in Cache
   Storage. The service worker answers the page's request for content-pack.js with that stored
   copy, rebuilt from the cleaned JSON, so the app loads it on every launch, offline too.
   ================================================================== */
const PACK_CACHE = 'ih-pack-v1';
const PACK_KEY = 'imported-pack.js';
const PACK_META = 'ih_pack_meta';
const PACK_MAX = 30 * 1024 * 1024;

const SVG_TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const SVG_ATTRS = new Set(['xmlns', 'viewBox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
  'opacity', 'fill-opacity', 'stroke-opacity', 'transform', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points']);
// an icon survives only as a plain drawing: known shapes, known geometry attributes, nothing that can run or link
function cleanSvg(s) {
  if (typeof s !== 'string' || s.length > 20000 || !/^\s*<svg[\s>]/i.test(s)) return null;
  try {
    const doc = new DOMParser().parseFromString(s, 'image/svg+xml');
    if (doc.getElementsByTagName('parsererror').length) return null;
    const all = [doc.documentElement, ...doc.documentElement.getElementsByTagName('*')];
    for (const el of all) {
      if (!SVG_TAGS.has(el.localName)) return null;
      for (const a of [...el.attributes]) if (!SVG_ATTRS.has(a.name) || /javascript:|url\(/i.test(a.value)) return null;
    }
    return new XMLSerializer().serializeToString(doc.documentElement);
  } catch (e) { return null; }
}
// every string loses its angle brackets, so no text in a pack can become markup
function cleanPackValue(v, depth) {
  if (depth > 12) return null;
  if (typeof v === 'string') return v.replace(/[<>]/g, '').slice(0, 20000);
  if (Array.isArray(v)) return v.slice(0, 20000).map((x) => cleanPackValue(x, depth + 1));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue; out[k] = cleanPackValue(x, depth + 1); }
    return out;
  }
  return typeof v === 'number' || typeof v === 'boolean' || v === null ? v : null;
}
function packFromText(text) {
  text = String(text || '').replace(/^﻿/, '');
  if (text.length > PACK_MAX) throw new Error(t('That file is too large to be a content pack.'));
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error(t('That file does not look like a content pack.'));
  let raw;
  try { raw = window.appFont && appFont.parseJSON ? appFont.parseJSON(text.slice(a, b + 1), PACK_MAX) : JSON.parse(text.slice(a, b + 1)); } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.exercises) || !raw.exercises.length) throw new Error(t('That file does not look like a content pack.'));
  const icons = raw.icons && typeof raw.icons === 'object' ? raw.icons : {};
  const pack = cleanPackValue({ ...raw, icons: {} }, 0);
  pack.icons = {};
  for (const [k, svg] of Object.entries(icons)) { const c = cleanSvg(svg); if (c && /^[\w-]{1,60}$/.test(k)) pack.icons[k] = c; }
  return pack;
}
function packMeta() { try { return JSON.parse(localStorage.getItem(PACK_META) || 'null'); } catch (e) { return null; } }
const packImportReady = () => 'caches' in window && !!(navigator.serviceWorker && navigator.serviceWorker.controller);

async function importPackFile(file) {
  if (!file) return;
  if (!packImportReady()) { toast(t('Importing a pack works in the installed or hosted app, after it has loaded once online.')); return; }
  let pack;
  try { pack = packFromText(await file.text()); } catch (e) { toast(e.message || t('That file does not look like a content pack.')); return; }
  const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029); // line and paragraph separators, written as escapes
  const body = JSON.stringify(pack).split(LS).join('\\u2028').split(PS).join('\\u2029');
  const js = '/* imported content pack, cleaned on import */\nwindow.IH_CONTENT = ' + body + ';\n';
  try {
    const c = await caches.open(PACK_CACHE);
    await c.put(PACK_KEY, new Response(js, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } }));
    localStorage.setItem(PACK_META, JSON.stringify({ name: String(file.name || '').slice(0, 120), practices: pack.exercises.length, at: Date.now() }));
  } catch (e) { toast(t('The pack could not be stored on this device.')); return; }
  toast(t.n('Pack imported: {n} practice. Reloading…', 'Pack imported: {n} practices. Reloading…', pack.exercises.length));
  setTimeout(() => location.reload(), 900);
}
async function removePack() {
  const ok = await choiceDialog({ title: t('Remove the content pack?'), msg: t('Its practices leave the library on this device. Your own log keeps every session.'),
    buttons: [{ label: t('Remove'), value: true, kind: 'danger' }, { label: t('Cancel'), value: false }] });
  if (!ok) return;
  try { await caches.delete(PACK_CACHE); } catch (e) { /* none */ }
  localStorage.removeItem(PACK_META);
  location.reload();
}
function packCardHtml() {
  const m = packMeta();
  return `
    <div class="card">
      <h2>📦 ${t('Content packs')}</h2>
      <div class="muted">${t('Add a library of your own: import a content pack file, and its practices, schools, seats and courses join the library on this device.')}</div>
      ${m ? `<div class="set-row"><div class="sl">${esc(t('Imported: {name}', { name: m.name || 'content-pack.js' }))}<br><span class="d">${esc(t.n('{n} practice', '{n} practices', m.practices || 0))} · ${esc(dateLabel(todayStr(new Date(m.at))))}</span></div></div>` : ''}
      <div class="btn-row">
        <button class="btn" id="set-pack-import">📥 ${m ? t('Replace pack') : t('Import a content pack')}</button>
        ${m ? `<button class="btn danger" id="set-pack-remove">${t('Remove pack')}</button>` : ''}
      </div>
      <input type="file" id="set-pack-file" accept=".js,.json,application/json,text/javascript" style="display:none">
      ${packImportReady() ? '' : `<div class="muted" style="margin-top:6px">${t('Importing a pack works in the installed or hosted app, after it has loaded once online.')}</div>`}
    </div>`;
}
function bindPackCard() {
  const f = $('set-pack-file');
  if (!f) return;
  $('set-pack-import').addEventListener('click', () => f.click());
  f.addEventListener('change', (e) => { const file = e.target.files[0]; e.target.value = ''; importPackFile(file); });
  const rm = $('set-pack-remove');
  if (rm) rm.addEventListener('click', removePack);
}
