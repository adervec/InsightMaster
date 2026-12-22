// tools/build.mjs — assemble insight-hunter.html from src/ + the content/ folder (see CONTENT.md).
//
// The output is one self-contained file: the app, plus the starter module inlined. It also
// looks for a content-pack.js sitting next to it, which ADDS TO the starter (or replaces it, when
// the pack says replace: true) — that is how
// you load a library of your own without touching the app. An empty placeholder ships so a
// deployed copy never 404s looking for one.
//
// Run: node tools/build.mjs
import { validMotion } from './motions.mjs';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (...p) => readFileSync(join(root, ...p), 'utf8');

// The whole content contract. A pack must be able to supply all of it; the bindings below
// give every key an empty default so a partial pack — or none at all — still runs.
const CONTENT_KEYS = [
  'icons', 'importanceMap', 'importanceDefaults', 'difficultyOverrides', 'esotericMap',
  'esotericDefaults', 'bodyLabels', 'equipLabels', 'positionDefaults', 'exercises',
  'subFiltersByMega', 'glossary', 'glossaryCategories', 'seedPlans', 'megaLabels',
  'megaColors', 'avatarClips', 'avatarByEx', 'avatarDefaultsByMega',
];
const BINDINGS = `/* Content comes from window.IH_CONTENT. Every binding has an empty default, so the app
   runs with a partial pack or with none at all — it owns no practice content of its own. */
/* The starter module is inlined as window.IH_STARTER; a content-pack.js beside the app may set
   window.IH_CONTENT. A pack ADDS to the starter: lists are joined (a pack item with the same id
   replaces the starter's), lookup tables are merged. A pack with replace: true stands alone. */
function mergeContent(base, pack) {
  const keyOf = (x) => x && (x.id != null ? 'id:' + x.id : x.term != null ? 'term:' + String(x.term).toLowerCase() : null);
  const out = {};
  new Set([...Object.keys(base), ...Object.keys(pack)]).forEach((k) => {
    const a = base[k], b = pack[k];
    if (b === undefined) { out[k] = a; return; }
    if (Array.isArray(a) && Array.isArray(b)) {
      const seen = new Map();
      a.concat(b).forEach((x, i) => { const key = keyOf(x) || 'i:' + i; if (seen.has(key)) seen.delete(key); seen.set(key, x); });
      out[k] = [...seen.values()];
    } else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) out[k] = mergeContent(a, b); // nested lists join too (mantraBank.intentions, ladders)
    else out[k] = b;
  });
  return out;
}
/* Packs load in order: a content-pack.js beside the app (window.IH_CONTENT), then every pack
   imported in Settings (window.IH_PACKS, served by the worker). Each practice remembers its pack. */
const IH_PACKS_LOADED = [];
const IH_C = (() => {
  const w = typeof window !== 'undefined' ? window : {};
  let c = w.IH_STARTER || {};
  const packs = [];
  if (w.IH_CONTENT && w.IH_CONTENT !== w.IH_STARTER) packs.push({ id: 'file', name: 'content-pack.js', content: w.IH_CONTENT });
  (Array.isArray(w.IH_PACKS) ? w.IH_PACKS : []).forEach((p) => { if (p && p.content && typeof p.id === 'string') packs.push(p); });
  packs.forEach((p) => {
    (p.content.exercises || []).forEach((ex) => { if (ex) ex.pack = p.id; });
    c = p.content.replace === true || !Object.keys(c).length ? p.content : mergeContent(c, p.content);
    IH_PACKS_LOADED.push({ id: p.id, name: String(p.name || p.id), practices: (p.content.exercises || []).length });
  });
  return c;
})();
/* Interface text is English, translated by font.js (window.t) into the reader's language. Offline,
   or in a downloaded copy that can't reach font.js, this fallback just fills in {placeholders}. */
const t = (typeof window !== 'undefined' && window.t) || (() => {
  const fill = (s, p) => String(s).replace(/\\{(\\w+)\\}/g, (m, k) => (p && Object.prototype.hasOwnProperty.call(p, k) ? String(p[k]) : m));
  const f = (key, p) => fill(key, p);
  f.n = (one, other, n, p) => fill(n === 1 ? one : other, Object.assign({ n: n }, p));
  return f;
})();
const icons = IH_C.icons || {};
const importanceMap = IH_C.importanceMap || {};
const importanceDefaults = IH_C.importanceDefaults || {};
const difficultyOverrides = IH_C.difficultyOverrides || {};
const esotericMap = IH_C.esotericMap || {};
const esotericDefaults = IH_C.esotericDefaults || {};
const bodyLabels = IH_C.bodyLabels || {};
const equipLabels = IH_C.equipLabels || {};
const positionDefaults = IH_C.positionDefaults || {};
const exercises = IH_C.exercises || [];
const subFiltersByMega = IH_C.subFiltersByMega || {};
const glossary = IH_C.glossary || [];
const glossaryCategories = IH_C.glossaryCategories || [{ id: 'all', label: 'All' }];
const LADDERS = IH_C.ladders || {};          // school -> practice ids, first rung first
const SEATS = IH_C.seats || [];              // the seats and postures compendium
const MANTRA_BANK = IH_C.mantraBank || { intentions: [], sounds: [] };
const COURSES = IH_C.courses || [];          // day-by-day programmes
const HAS_CONTENT = exercises.length > 0;
`;

/* ---------- load, merge and check the content folder ---------- */
// The same rule a content pack follows: lists join (a later item with the same id replaces an
// earlier one), lookup tables merge. Order: base, practices/*, then seats, mantras, plans, courses.
function mergeInto(base, add) {
  const keyOf = (x) => x && (x.id != null ? 'id:' + x.id : x.term != null ? 'term:' + String(x.term).toLowerCase() : null);
  for (const [k, b] of Object.entries(add)) {
    if (k.startsWith('_')) continue; // notes to humans don't ship
    const a = base[k];
    if (Array.isArray(a) && Array.isArray(b)) {
      const seen = new Map();
      a.concat(b).forEach((x, i) => { const key = keyOf(x) || 'i:' + i; if (seen.has(key)) seen.delete(key); seen.set(key, x); });
      base[k] = [...seen.values()];
    } else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) base[k] = mergeInto({ ...a }, b);
    else base[k] = b;
  }
  return base;
}
const readJson = (...p) => { try { return JSON.parse(read(...p)); } catch (e) { throw new Error(`content/${p.slice(1).join('/')}: ${e.message}`); } };
const contentFiles = ['base.json']
  .concat(readdirSync(join(root, 'content', 'practices')).filter((f) => f.endsWith('.json')).sort().map((f) => 'practices/' + f))
  .concat(['seats.json', 'mantras.json', 'plans.json', 'courses.json'].filter((f) => existsSync(join(root, 'content', f))));
const starter = contentFiles.reduce((acc, f) => mergeInto(acc, readJson('content', ...f.split('/'))), {});
// --with-pack <file>: check a content pack against this library. The pack is merged exactly as the
// browser merges one (it adds; replace: true stands alone), the merged library is validated, and
// nothing is written. Pack practices that replace a library one by id are listed, not refused.
const packArg = process.argv.indexOf('--with-pack');
if (packArg > 0) {
  const file = process.argv[packArg + 1];
  const win = {};
  new Function('window', readFileSync(file, 'utf8'))(win);
  const pack = win.IH_CONTENT;
  if (!pack || typeof pack !== 'object') throw new Error(`${file} does not set window.IH_CONTENT`);
  const own = new Set(starter.exercises.map((e) => e.id));
  const replaced = (pack.exercises || []).filter((e) => own.has(e.id)).map((e) => e.id);
  if (pack.replace === true) { for (const k of Object.keys(starter)) delete starter[k]; }
  mergeInto(starter, pack);
  console.log(`pack: ${(pack.exercises || []).length} practices` + (replaced.length ? `; replaces library practice(s): ${replaced.join(', ')}` : ''));
  if (!process.argv.includes('--dry')) process.argv.push('--dry');
}
const missing = CONTENT_KEYS.filter((k) => starter[k] === undefined);
if (missing.length) throw new Error('content/ is missing: ' + missing.join(', '));
if (!starter.exercises.length) throw new Error('content/ has no practices');

const problems = [];
const bad = (m) => problems.push(m);
const exIds = new Set(starter.exercises.map((e) => e.id));
const seatIds = new Set((starter.seats || []).map((s) => s.id));
const NEEDS = ['calm', 'focus', 'sleep', 'kind', 'energy', 'reset'];
const stepOk = (s) => typeof s === 'string' ? s.length > 0 : s && typeof s.t === 'string' && s.t && (s.s == null || (Number.isFinite(s.s) && s.s > 0));
const pacerOk = (p) => Array.isArray(p) && p.length === 4 && p.every((n) => Number.isFinite(n) && n >= 0 && n <= 20) && p[0] > 0 && p[2] > 0;
const ids = new Set();
for (const ex of starter.exercises) {
  const where = `practice "${ex.id}"`;
  if (ids.has(ex.id)) bad(`${where} is defined twice`); ids.add(ex.id);
  if (!/^[a-z0-9-]+$/.test(ex.id)) bad(`${where}: ids are kebab-case`);
  const hasSteps = (ex.general && ex.general.movement) || (ex.variations || []).some((v) => v.movement);
  if (!hasSteps) bad(`${where} has no atomic steps`);
  if (!starter.megaLabels[ex.mega]) bad(`${where} is in unlabelled school "${ex.mega}"`);
  if (!starter.icons[ex.icon]) bad(`${where} uses missing icon "${ex.icon}"`);
  for (const list of [ex.general && ex.general.movement, ...(ex.variations || []).map((v) => v.movement)]) {
    if (list && !list.every(stepOk)) bad(`${where}: a step must be text or { t, s } with s in seconds`);
  }
  if (ex.pacer && !pacerOk(ex.pacer)) bad(`${where}: pacer is [in, hold, out, hold] seconds`);
  (ex.variations || []).forEach((v) => { if (v.pacer && !pacerOk(v.pacer)) bad(`${where}/${v.id}: pacer is [in, hold, out, hold] seconds`); });
  for (const m of [ex.stepMode, ...(ex.variations || []).map((v) => v.stepMode)]) if (m && m !== 'cycle' && m !== 'scale') bad(`${where}: stepMode is "cycle" or "scale"`);
  if (!validMotion(ex.motion)) bad(`${where}: every practice needs a motion for the shared figure, e.g. "down-dog" or "mudra:kind=jnana|seat" (tools/motions.mjs fills them in)`);
  (ex.needs || []).forEach((n) => { if (!NEEDS.includes(n)) bad(`${where}: unknown need "${n}" (use ${NEEDS.join(', ')})`); });
  (ex.seats || []).forEach((s) => { if (seatIds.size && !seatIds.has(s)) bad(`${where}: unknown seat "${s}"`); });
  (ex.stages || []).forEach((st, i) => {
    if (!st || !st.name || !st.goal || !(st.goal.sessions >= 1) || !(st.goal.minutes >= 1)) bad(`${where}: stage ${i + 1} needs a name and a goal { sessions, minutes }`);
  });
}
for (const [school, list] of Object.entries(starter.ladders || {})) {
  if (!starter.megaLabels[school]) bad(`ladder for unknown school "${school}"`);
  list.forEach((id) => { if (!exIds.has(id)) bad(`ladder "${school}" names unknown practice "${id}"`); });
}
for (const s of starter.seats || []) {
  if (!s.id || !s.title || !Array.isArray(s.enter) || !s.enter.length || !Array.isArray(s.exit) || !s.exit.length) bad(`seat "${s.id}" needs a title, enter and exit steps`);
  if (s.motion !== undefined && !validMotion(s.motion)) bad(`seat "${s.id}": motion names a shared figure movement, e.g. "seat:lotus"`);
  if (s.requires && !seatIds.has(s.requires.seat)) bad(`seat "${s.id}" requires unknown seat "${s.requires.seat}"`);
  (s.prep || []).forEach((p) => { if (p.exId && !exIds.has(p.exId)) bad(`seat "${s.id}" preps with unknown practice "${p.exId}"`); });
}
const checkSteps = (where, steps) => steps.forEach((step) => {
  if (!exIds.has(step.exId)) bad(`${where} points at unknown practice "${step.exId}"`);
  else if (step.varId && !(starter.exercises.find((e) => e.id === step.exId).variations || []).some((v) => v.id === step.varId)) bad(`${where} points at unknown variation "${step.exId}/${step.varId}"`);
  if (!(step.min >= 1)) bad(`${where} has a step without minutes`);
});
for (const plan of starter.seedPlans) checkSteps(`plan "${plan.id}"`, plan.steps);
for (const c of starter.courses || []) (c.days || []).forEach((d, i) => checkSteps(`course "${c.id}" day ${i + 1}`, d.steps || []));
for (const it of (starter.mantraBank && starter.mantraBank.intentions) || []) {
  if (!it.id || !it.label || !(it.words || []).length) bad(`mantra intention "${it.id}" needs an id, a label and words`);
}
if (problems.length) throw new Error('content problems:\n  ' + problems.join('\n  '));

// The library's "guide order": schools in their declared order, and each school's practices up its ladder.
const schoolRank = Object.keys(starter.megaLabels);
const rungRank = (ex) => { const l = (starter.ladders || {})[ex.mega] || []; const i = l.indexOf(ex.id); return i < 0 ? 1e6 : i; };
starter.exercises = starter.exercises.map((ex, i) => [ex, i])
  .sort((x, y) => (schoolRank.indexOf(x[0].mega) - schoolRank.indexOf(y[0].mega)) || (rungRank(x[0]) - rungRank(y[0])) || (x[1] - y[1]))
  .map((p) => p[0]);

/* ---------- assemble ---------- */
const shell = read('src', 'shell.html');
const app = ['sync.js', 'guide.js', 'seats.js', 'mantra.js', 'progress.js', 'cowork.js', 'packs.js', 'study.js', 'app.js'].map((f) => read('src', f)).join('\n');
const content = `<script>window.IH_STARTER = window.IH_CONTENT = ${JSON.stringify(starter)};</script>
<script src="content-pack.js" onerror="window.IH_PACK_MISSING=1"></script>`;

const html = shell
  .replace('<!--CONTENT-->', () => content)
  .replace('<!--DATA-->', () => BINDINGS + '\n' + read('src', 'render-helpers.js'))
  .replace('<!--APP-->', () => app);

if (process.argv.includes('--dry')) { console.log('content ok (dry run, nothing written)'); process.exit(0); } // validate only
writeFileSync(join(root, 'insight-hunter.html'), html);
console.log(`wrote insight-hunter.html (${(html.length / 1024).toFixed(0)} KB) — `
  + `${starter.exercises.length} practice(s), `
  + `${starter.exercises.reduce((n, e) => n + (e.variations || []).length, 0)} variations, `
  + `${starter.glossary.length} glossary terms, ${(starter.seats || []).length} seats, ${(starter.courses || []).length} courses`);
