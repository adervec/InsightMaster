// sync-recipe.mjs — how the house two-device sync test (CoworkSyncHub/sync-check.mjs) drives this app.
// The test supplies a pretend cloud; these three steps only switch sync on, make one edit, and look for it.

// the site root hands off to insight-hunter.html: wait for the app before touching it
async function ready(page) {
  if (!/insight-hunter.html/.test(page.url())) await page.waitForURL(/insight-hunter.html/, { timeout: 15000 });
  await page.waitForFunction(() => typeof syncNow === 'function' && typeof state === 'object');
}

// switch cloud sync on and run a first sync (the pretend cloud answers the sign-in)
export async function signIn(page) {
  await ready(page);
  await page.evaluate(async () => {
    state.sync.on = true;
    saveState();
    await syncNow({ silent: true });
  });
}

// one small change that syncs: a plan named after the tag, then an immediate sync
export async function edit(page, tag) {
  await ready(page);
  await page.evaluate(async (name) => {
    state.plans.push({ id: 'sync-' + name, name: name, desc: '', steps: [{ exId: 'sitting-meditation', varId: null, min: 5 }], seeded: false, updatedAt: Date.now() });
    saveState();
    await syncNow({ silent: true });
  }, tag);
}

// is that change in the app (after a sync)?
export async function has(page, tag) {
  await ready(page);
  return page.evaluate(async (name) => {
    await syncNow({ silent: true });
    return state.plans.some((p) => p.name === name);
  }, tag);
}
