/* ==================================================================
   CLOUD SYNC — through font.js's shared cloud door, appFont.cloud (house standards 1 and 30).

   The app talks to no vendor itself. Everything that syncs is a record with an id and an
   updatedAt; a deletion is a record too (a tombstone), so a stale phone can never bring a deleted
   session back or overwrite a week of newer desktop practice. appFont.cloud.syncDoc reads the
   cloud copy first whenever it changed, merges record by record, and writes only what differs.

   Change tracking lives in one place: saveState() calls stampChanges(), which compares the state
   with the last save and stamps whatever changed. No edit path in the app has to remember to.
   ================================================================== */

const SYNC_DOC = 'insight-hunter-sync.json';
const LEGACY_BACKUP = 'insight-hunter-backup.json'; // the old whole-snapshot backup: read once and merged in, never written or deleted
const SYNC_PREFS = ['sound', 'goal', 'reminder', 'avatar', 'hideCount', 'seededPlanIds', 'guide',
  'progress', 'courses', 'mantras', 'mantra', 'lastSeat', 'checkin', 'planAsk', 'studyRead']; // settings and progress that follow the reader across devices
// ponytail: studyRead syncs as one record (newest device wins); per-entry records if lost read marks ever matter
const TOMB_DAYS = 90;
const cloudReady = () => !!(window.appFont && appFont.cloud && appFont.cloud.syncDoc);

/* ---------- change stamping ---------- */
let _shadow = null; // what the last save looked like
const idMap = (arr) => { const m = {}; (arr || []).forEach((r) => { if (r && r.id) m[r.id] = JSON.stringify(r); }); return m; };
function syncShadow() {
  return {
    sessions: idMap(state.sessions), plans: idMap(state.plans), fav: { ...state.favorites },
    prefs: Object.fromEntries(SYNC_PREFS.map((k) => [k, JSON.stringify(state[k])])),
  };
}
// -> true when something that syncs changed since the last save
function stampChanges() {
  state.tombs = state.tombs || []; state.prefsAt = state.prefsAt || {}; state.favAt = state.favAt || {};
  if (!_shadow) { _shadow = syncShadow(); return false; }
  const now = Date.now();
  let changed = false;
  for (const kind of ['sessions', 'plans']) {
    const before = _shadow[kind], here = new Set();
    state[kind].forEach((r) => {
      if (!r || !r.id) return;
      here.add(r.id);
      if (!before[r.id]) { // new here, or brought back by an undo
        const tomb = state.tombs.find((x) => x.id === r.id);
        if (tomb) { state.tombs = state.tombs.filter((x) => x !== tomb); r.updatedAt = now; } // must beat its own tombstone
        else r.updatedAt = r.updatedAt || now;
        changed = true;
      } else if (before[r.id] !== JSON.stringify(r)) { r.updatedAt = Math.max(now, r.updatedAt || 0); changed = true; }
    });
    Object.keys(before).forEach((id) => {
      if (!here.has(id)) { state.tombs.push({ id: id, kind: kind, deleted: true, updatedAt: now }); changed = true; }
    });
  }
  const favIds = new Set([...Object.keys(_shadow.fav), ...Object.keys(state.favorites)]);
  favIds.forEach((id) => { if (!!_shadow.fav[id] !== !!state.favorites[id]) { state.favAt[id] = now; changed = true; } });
  SYNC_PREFS.forEach((k) => { if (_shadow.prefs[k] !== JSON.stringify(state[k])) { state.prefsAt[k] = now; changed = true; } });
  state.tombs = state.tombs.filter((x) => now - x.updatedAt < TOMB_DAYS * DAY_MS);
  _shadow = syncShadow();
  return changed;
}
// Local data was replaced wholesale (an overwrite import, Erase everything): forget what the cloud
// was last seen as, so the next sync reads and merges it instead of pushing this copy over it.
function forgetSyncBaseline() {
  _shadow = null;
  try { Object.keys(localStorage).filter((k) => k.startsWith('maker-sync:') && k.endsWith(':' + SYNC_DOC)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* private mode */ }
}

/* ---------- the synced document ---------- */
function toDoc() {
  const tombs = (kind) => (state.tombs || []).filter((x) => x.kind === kind).map((x) => ({ id: x.id, deleted: true, updatedAt: x.updatedAt }));
  const favAt = state.favAt || {}, prefsAt = state.prefsAt || {};
  return {
    schema: 2, app: 'InsightHunter',
    sessions: state.sessions.concat(tombs('sessions')),
    plans: state.plans.concat(tombs('plans')),
    favorites: [...new Set([...Object.keys(favAt), ...Object.keys(state.favorites)])].map((id) => ({ id: id, on: !!state.favorites[id], updatedAt: favAt[id] || 0 })),
    prefs: SYNC_PREFS.map((k) => ({ id: k, value: state[k], updatedAt: prefsAt[k] || 0 })),
  };
}
// Cloud data is outside data (house standard 22): keep only well-formed records and known settings.
function cleanDoc(d) {
  d = d && typeof d === 'object' ? d : {};
  const str = (v, n) => typeof v === 'string' && v.length <= n;
  const keep = (arr, ok) => (Array.isArray(arr) ? arr : []).filter((r) => r && typeof r === 'object' && str(r.id, 80) && (r.deleted === true || ok(r)));
  const okSession = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s.date || '') && Array.isArray(s.entries)
    && s.entries.every((e) => e && str(e.exId, 200) && Number.isFinite(e.min));
  const okPlan = (p) => str(p.name, 200) && Array.isArray(p.steps) && p.steps.every((x) => x && str(x.exId, 200) && Number.isFinite(x.min));
  return {
    schema: 2, app: 'InsightHunter',
    sessions: keep(d.sessions, okSession), plans: keep(d.plans, okPlan),
    favorites: keep(d.favorites, (f) => typeof f.on === 'boolean'),
    prefs: keep(d.prefs, (p) => SYNC_PREFS.includes(p.id)),
  };
}
function mergeDocs(local, remote) {
  const M = appFont.cloud.mergeRecords;
  remote = cleanDoc(remote);
  return { schema: 2, app: 'InsightHunter', sessions: M(local.sessions, remote.sessions), plans: M(local.plans, remote.plans),
    favorites: M(local.favorites, remote.favorites), prefs: M(local.prefs, remote.prefs) };
}
function applyDoc(d) {
  d = cleanDoc(d);
  const live = (arr) => arr.filter((r) => !r.deleted);
  const dead = (arr, kind) => arr.filter((r) => r.deleted).map((r) => ({ id: r.id, kind: kind, deleted: true, updatedAt: r.updatedAt }));
  state.sessions = live(d.sessions); sortSessions();
  state.plans = live(d.plans);
  state.tombs = dead(d.sessions, 'sessions').concat(dead(d.plans, 'plans'));
  state.favorites = {}; state.favAt = {};
  d.favorites.forEach((f) => { state.favAt[f.id] = f.updatedAt; if (f.on) state.favorites[f.id] = true; });
  state.prefsAt = state.prefsAt || {};
  const defs = defaultState();
  d.prefs.forEach((p) => {
    const def = defs[p.id];
    state[p.id] = def && typeof def === 'object' && !Array.isArray(def) ? { ...def, ...(p.value || {}) } : p.value;
    state.prefsAt[p.id] = p.updatedAt;
  });
}

/* ---------- syncing ---------- */
let _syncing = null, _syncT = 0;
// The first sync on a device also folds in the old whole-snapshot backup, if there is one, so the
// move to record sync loses nothing. Its records count as old (no updatedAt wins over them).
async function mergeLegacyBackup() {
  if (state.sync.legacyDone) return;
  const text = await appFont.cloud.read(LEGACY_BACKUP);
  const obj = text ? appFont.parseJSON(text, 20e6) : null;
  const old = obj && obj.state;
  if (old && Array.isArray(old.sessions)) {
    const legacy = {
      sessions: old.sessions, plans: old.plans || [],
      favorites: Object.keys(old.favorites || {}).map((id) => ({ id: id, on: true, updatedAt: 0 })),
      prefs: SYNC_PREFS.filter((k) => old[k] !== undefined).map((k) => ({ id: k, value: old[k], updatedAt: 0 })),
    };
    applyDoc(mergeDocs(toDoc(), legacy));
    _shadow = null;
  }
  state.sync.legacyDone = true;
  saveState();
}
function syncNow(opts) {
  const silent = !!(opts && opts.silent);
  if (!cloudReady() || !state.sync.on) return Promise.resolve(false);
  if (_syncing) return _syncing;
  _syncing = (async () => {
    try {
      if (!appFont.cloud.signedIn()) await appFont.cloud.signIn({ silent: silent });
      await mergeLegacyBackup();
      const r = await appFont.cloud.syncDoc(SYNC_DOC, {
        load: () => toDoc(),
        save: (doc) => { applyDoc(doc); _shadow = null; saveState(); renderAll(); renderLibrary(); },
        merge: mergeDocs,
      });
      state.sync.lastSync = Date.now();
      state.lastExportAt = Date.now(); // a cloud copy counts as a backup for the nudge
      state.backupNudgedAt = 0;
      saveState();
      if (!silent) { toast(r.pulled ? t('Synced. Changes from your other devices are in.') : t('Synced')); renderSettings(); }
      return true;
    } catch (e) {
      if (!silent) toast(t('Sync failed: {why}', { why: String((e && e.message) || e).slice(0, 120) }));
      return false;
    } finally { _syncing = null; }
  })();
  return _syncing;
}
// shortly after a change, so a burst of edits goes up as one write
function scheduleSync() {
  if (!state.sync.on || !cloudReady()) return;
  clearTimeout(_syncT);
  _syncT = setTimeout(() => syncNow({ silent: true }), 4000);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow({ silent: true }); });
window.addEventListener('online', () => syncNow({ silent: true }));

/* ---------- settings card ---------- */
function syncSettingsHtml() {
  if (!cloudReady()) {
    return `<div class="card"><h2>☁️ ${t('Cloud sync')}</h2><div class="muted">${t('Cloud sync is available on the hosted copy, when online.')}</div></div>`;
  }
  const label = appFont.cloud.label(), signed = appFont.cloud.signedIn(), last = state.sync.lastSync;
  return `
    <div class="card">
      <h2>☁️ ${t('Cloud sync')} <span class="muted">${esc(label)}</span></h2>
      <div class="set-row">
        <div class="sl">${signed ? esc(t('Signed in to {cloud}', { cloud: label })) : t('Not connected')}
          <br><span class="d">${last ? esc(t('Last synced {day}, {time}', { day: dateLabel(todayStr(new Date(last))), time: fmtTime(new Date(last)) })) : t('Not synced yet.')}</span></div>
      </div>
      <div class="set-row">
        <div class="sl">${t('Keep this device in sync')}<br><span class="d">${t('Your practice log, plans, favourites and settings, merged with your other devices. Nothing is ever overwritten by an older copy.')}</span></div>
        <label class="switch"><input type="checkbox" id="set-sync-on" aria-label="${t('Keep this device in sync')}" ${state.sync.on ? 'checked' : ''}><span class="sl-track"></span></label>
      </div>
      <div class="btn-row">
        <button class="btn accent" id="sync-now">⇅ ${t('Sync now')}</button>
        ${signed ? `<button class="btn" id="sync-signout">${t('Sign out')}</button>` : ''}
      </div>
      <div class="muted" style="margin-top:8px">${esc(t('Your data goes to a private app folder in your own {cloud}, which only these apps can see. Your browser talks to it directly; nothing passes through any server of this app. The sign-in pass stays in memory and is never saved.', { cloud: label }))}</div>
    </div>`;
}
function bindSyncSettings() {
  const on = $('set-sync-on');
  if (!on) return;
  on.addEventListener('change', async (e) => {
    state.sync.on = e.target.checked;
    saveState();
    if (state.sync.on) await syncNow({});
    renderSettings();
  });
  $('sync-now').addEventListener('click', async () => {
    if (!state.sync.on) { state.sync.on = true; saveState(); }
    await syncNow({});
    renderSettings();
  });
  const out = $('sync-signout');
  if (out) out.addEventListener('click', () => { appFont.cloud.signOut(); toast(t('Signed out')); renderSettings(); });
}
