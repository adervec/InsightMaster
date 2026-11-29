/* ==================================================================
   CONTENT PACKS — import a pack in Settings, so the hosted app can use one.

   A pack is DATA. Every app on this site shares one origin, so an imported file is never run as
   code: it is read as JSON (the `window.IH_CONTENT = {…};` wrapper a pack build writes is cut
   away), cleaned (no markup in any text; icons only as plain SVG drawings), and stored in Cache
   Storage. The service worker adds every stored pack to the page's request for content-pack.js,
   so the app loads them on every launch, offline too. Each practice remembers its pack (ex.pack).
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
// Several packs: each is stored as pack-<id>.js (window.IH_PACKS.push({id, name, content})), and the
// worker serves them all, in import order, after any content-pack.js beside the app.
const packKey = (id) => 'pack-' + id + '.js';
const packImportReady = () => 'caches' in window && !!(navigator.serviceWorker && navigator.serviceWorker.controller);
const packLabel = (id) => (IH_PACKS_LOADED.find((p) => p.id === id) || {}).name || id;

function packScript(id, name, pack) {
  const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029); // line and paragraph separators, written as escapes
  const body = JSON.stringify({ id: id, name: name, content: pack }).split(LS).join('\\u2028').split(PS).join('\\u2029');
  return '/* imported content pack, cleaned on import */\n(window.IH_PACKS = window.IH_PACKS || []).push(' + body + ');\n';
}
async function packCacheKeys() {
  if (!('caches' in window)) return [];
  const c = await caches.open(PACK_CACHE);
  return (await c.keys()).map((k) => k.url);
}

async function importPackFiles(files) {
  files = [...(files || [])];
  if (!files.length) return;
  if (!packImportReady()) { toast(t('Importing a pack works in the installed or hosted app, after it has loaded once online.')); return; }
  const c = await caches.open(PACK_CACHE);
  let added = 0;
  for (const file of files) {
    let pack;
    try { pack = packFromText(await file.text()); } catch (e) { toast((file.name ? file.name + ': ' : '') + (e.message || t('That file does not look like a content pack.'))); continue; }
    const name = String(file.name || 'content-pack.js').replace(/[<>]/g, '').slice(0, 120);
    // the same file name again replaces that pack (a rebuilt pack), so packs never pile up twice
    const same = IH_PACKS_LOADED.find((p) => p.id !== 'file' && p.name === name);
    const id = same ? same.id : (window.appFont && appFont.randomId ? appFont.randomId() : String(Date.now())).replace(/[^\w-]/g, '').slice(0, 40);
    try { await c.put(packKey(id), new Response(packScript(id, name, pack), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } })); added++; } catch (e) { toast(t('The pack could not be stored on this device.')); }
  }
  if (!added) return;
  toast(t.n('{n} pack imported. Reloading…', '{n} packs imported. Reloading…', added));
  setTimeout(() => location.reload(), 900);
}
async function removePack(id) {
  const ok = await choiceDialog({ title: t('Remove {name}?', { name: packLabel(id) }), msg: t('Its practices leave the library on this device. Your own log keeps every session.'),
    buttons: [{ label: t('Remove'), value: true, kind: 'danger' }, { label: t('Cancel'), value: false }] });
  if (!ok) return;
  try { (await caches.open(PACK_CACHE)).delete(packKey(id)); } catch (e) { /* none */ }
  setTimeout(() => location.reload(), 50);
}
// build 12 kept one pack as imported-pack.js: move it into the list once, then reload with it
async function migrateOldPack() {
  try {
    if (!packImportReady()) return;
    const c = await caches.open(PACK_CACHE);
    const old = await c.match(PACK_KEY);
    if (!old) return;
    const pack = packFromText(await old.text());
    let name = 'content-pack.js';
    try { name = (JSON.parse(localStorage.getItem(PACK_META) || 'null') || {}).name || name; } catch (e) { /* keep the default */ }
    await c.put(packKey('pack1'), new Response(packScript('pack1', name, pack), { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } }));
    await c.delete(PACK_KEY);
    localStorage.removeItem(PACK_META);
    location.reload();
  } catch (e) { /* leave it; the old copy stays until the next try */ }
}

function packCardHtml() {
  const packs = IH_PACKS_LOADED;
  return `
    <div class="card">
      <h2>📦 ${t('Content packs')}</h2>
      <div class="muted">${t('Add libraries of your own: import content pack files, and their practices, schools, seats and courses join the library on this device. Import a file with the same name again to update it.')}</div>
      ${packs.map((p) => `<div class="set-row"><div class="sl">${esc(p.name)}<br><span class="d">${esc(t.n('{n} practice', '{n} practices', p.practices))}${p.id === 'file' ? ' · ' + esc(t('beside the app')) : ''}</span></div>
        ${p.id === 'file' ? '' : `<button class="btn small danger" data-pack-remove="${esc(p.id)}">${t('Remove')}</button>`}</div>`).join('')}
      <div class="btn-row">
        <button class="btn" id="set-pack-import">📥 ${t('Import content packs')}</button>
      </div>
      <input type="file" id="set-pack-file" multiple accept=".js,.json,application/json,text/javascript" style="display:none">
      ${packImportReady() ? '' : `<div class="muted" style="margin-top:6px">${t('Importing a pack works in the installed or hosted app, after it has loaded once online.')}</div>`}
    </div>`;
}
function bindPackCard() {
  const f = $('set-pack-file');
  if (!f) return;
  $('set-pack-import').addEventListener('click', () => f.click());
  f.addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; importPackFiles(files); });
  document.querySelectorAll('[data-pack-remove]').forEach((b) => b.addEventListener('click', () => removePack(b.dataset.packRemove)));
}
if (typeof window !== 'undefined') setTimeout(migrateOldPack, 0);
