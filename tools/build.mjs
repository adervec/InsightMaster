// tools/build.mjs — assemble insight-hunter.html from src/ + content/starter.json.
//
// The output is one self-contained file: the app, plus the starter module inlined. It also
// looks for a content-pack.js sitting next to it, which ADDS TO the starter (or replaces it, when
// the pack says replace: true) — that is how
// you load a library of your own without touching the app. An empty placeholder ships so a
// deployed copy never 404s looking for one.
//
// Run: node tools/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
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
    } else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) out[k] = { ...a, ...b };
    else out[k] = b;
  });
  return out;
}
const IH_C = (() => {
  const w = typeof window !== 'undefined' ? window : {};
  const base = w.IH_STARTER, pack = w.IH_CONTENT;
  if (!pack || pack === base) return base || pack || {};
  if (!base || pack.replace === true) return pack;
  return mergeContent(base, pack);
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
const HAS_CONTENT = exercises.length > 0;
`;

/* ---------- load and check the starter module ---------- */
const starter = JSON.parse(read('content', 'starter.json'));
for (const key of Object.keys(starter)) {
  if (key.startsWith('_')) delete starter[key]; // notes to humans don't ship
}
const missing = CONTENT_KEYS.filter((k) => starter[k] === undefined);
if (missing.length) throw new Error('content/starter.json is missing: ' + missing.join(', '));
if (!starter.exercises.length) throw new Error('content/starter.json has no practices');
for (const ex of starter.exercises) {
  const hasSteps = (ex.general && ex.general.movement) || (ex.variations || []).some((v) => v.movement);
  if (!hasSteps) throw new Error(`practice "${ex.id}" has no atomic steps`);
  if (!starter.megaLabels[ex.mega]) throw new Error(`practice "${ex.id}" is in unlabelled category "${ex.mega}"`);
}
const exIds = new Set(starter.exercises.map((e) => e.id));
for (const plan of starter.seedPlans) {
  for (const step of plan.steps) {
    if (!exIds.has(step.exId)) throw new Error(`plan "${plan.id}" points at unknown practice "${step.exId}"`);
  }
}

/* ---------- assemble ---------- */
const shell = read('src', 'shell.html');
const app = ['avatar.js', 'sync.js', 'app.js'].map((f) => read('src', f)).join('\n');
const content = `<script>window.IH_STARTER = window.IH_CONTENT = ${JSON.stringify(starter)};</script>
<script src="content-pack.js" onerror="window.IH_PACK_MISSING=1"></script>`;

const html = shell
  .replace('<!--CONTENT-->', () => content)
  .replace('<!--DATA-->', () => BINDINGS + '\n' + read('src', 'render-helpers.js'))
  .replace('<!--APP-->', () => app);

writeFileSync(join(root, 'insight-hunter.html'), html);
console.log(`wrote insight-hunter.html (${(html.length / 1024).toFixed(0)} KB) — `
  + `${starter.exercises.length} practice(s), `
  + `${starter.exercises.reduce((n, e) => n + (e.variations || []).length, 0)} variations, `
  + `${starter.glossary.length} glossary terms`);
