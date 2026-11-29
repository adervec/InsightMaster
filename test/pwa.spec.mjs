// test/pwa.spec.mjs — installability requirements, checked against the served app:
// linked manifest with the fields Chrome requires, a service worker that reaches
// "activated" with the shell cached, and all referenced icons resolving.
import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:4322/';
const APP = BASE + 'insight-hunter.html';

test('manifest is linked and has the install-required fields', async ({ page }) => {
  await page.goto(APP);
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('manifest.webmanifest');
  const m = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
  expect(m.name).toBe('InsightHunter');
  expect(m.display).toBe('standalone');
  expect(m.start_url).toBeTruthy();
  const sizes = m.icons.map((i) => i.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  expect(m.shortcuts.length).toBeGreaterThanOrEqual(2);
});

test('an install shortcut lands on the right screen and starts a session', async ({ page }) => {
  await page.goto(APP + '?go=session');
  await expect(page.locator('#tab-practice')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#add-practice-btn')).toBeVisible(); // a session is already running
  await page.goto(APP + '?go=library');
  await expect(page.locator('#tab-library')).toHaveAttribute('aria-selected', 'true');
});

test('service worker registers, activates, and caches the shell', async ({ page }) => {
  await page.goto(APP);
  const state = await page.evaluate(async () => {
    // `ready` resolves as soon as there is an active worker, which can still be "activating"
    // on a slow machine — wait for it to settle rather than racing it.
    const sw = (await navigator.serviceWorker.ready).active;
    if (sw.state !== 'activated') await new Promise((r) => sw.addEventListener('statechange', () => sw.state === 'activated' && r()));
    return sw.state;
  });
  expect(state).toBe('activated');
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((k) => k.startsWith('ih-cache-')));
    return (await cache.keys()).length;
  });
  expect(cached).toBeGreaterThanOrEqual(5); // './' + manifest + icons
});

test('served: cloud sync names the reader\'s cloud and waits for a click', async ({ page }) => {
  const googleHits = [];
  page.on('request', (r) => { if (/google|gstatic/.test(new URL(r.url()).hostname || '')) googleHits.push(r.url()); });
  await page.goto(APP);
  await page.click('.tab[data-tab="settings"]');
  const card = page.locator('.card', { hasText: 'Cloud sync' });
  await expect(card).toContainText('Google Drive');
  await expect(card).toContainText('Not connected');
  await expect(page.locator('#sync-now')).toBeVisible();
  expect(googleHits, 'sign-in must wait for a click').toEqual([]);
});

test('the interface follows the shared language, and Arabic lays out right to left', async ({ page }) => {
  const fr = await (await page.request.get(BASE + 'locales/fr.json')).json();
  expect(fr['Library']).toBeTruthy();
  await page.goto(APP);
  await page.evaluate(() => { localStorage.setItem('maker-lang', 'fr'); localStorage.setItem('maker-mt-ack:fr', '1'); });
  await page.reload();
  await expect(page.locator('#tab-library span')).toHaveText(fr['Library']);
  await page.click('.tab[data-tab="practice"]');
  await expect(page.locator('#begin-btn')).toHaveText(fr['Begin Practice']);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  await page.evaluate(() => { localStorage.setItem('maker-lang', 'ar'); localStorage.setItem('maker-mt-ack:ar', '1'); });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const ar = await (await page.request.get(BASE + 'locales/ar.json')).json();
  await expect(page.locator('#tab-settings span')).toHaveText(ar['Settings']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false); // no sideways scroll in RTL
  await page.evaluate(() => localStorage.removeItem('maker-lang'));
});

test('all manifest icons and the touch icon resolve', async ({ page, request }) => {
  await page.goto(APP);
  for (const file of ['icon-192.png', 'icon-512.png', 'icon-512-maskable.png', 'apple-touch-icon.png']) {
    const res = await request.get(BASE + file);
    expect(res.status(), file).toBe(200);
    expect(res.headers()['content-type'], file).toBe('image/png');
  }
});

test('app boots identically over http (SW path)', async ({ page }) => {
  await page.goto(APP);
  await expect(page.locator('#build-stamp')).toContainText('build');
  await page.click('.tab[data-tab="library"]');
  expect(await page.locator('#exercises .exercise').count()).toBeGreaterThanOrEqual(1);
  await expect(page.locator('h1 svg.logo')).toBeVisible();
});

test('the site root hands off to the app (GitHub Pages serves index.html)', async ({ request }) => {
  const res = await request.get(BASE + 'index.html');
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('url=insight-hunter.html');
});

test('what’s new appears once after an update, with the newest entry, and whatsnew.json is served fresh', async ({ page, request }) => {
  const res = await request.get(BASE + 'whatsnew.json');
  expect(res.status()).toBe(200);
  const list = await res.json();
  await page.goto(APP);
  // first visit records what is current and shows nothing
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('maker-seen:')) || '')).not.toBe('');
  await expect(page.locator('#app-whatsnew')).toHaveCount(0);
  // pretend the reader last saw an older build
  await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('maker-seen:')); localStorage.setItem(k, 'older|2000-01-01|x'); });
  await page.reload();
  await expect(page.locator('#app-whatsnew')).toContainText(list[0].items[0].slice(0, 30));
  await page.locator('#app-whatsnew button', { hasText: 'OK' }).click();
  await page.reload();
  await expect(page.locator('#app-whatsnew')).toHaveCount(0);
});

const packFile = (name, id, title, extra) => ({ name, mimeType: 'text/javascript', buffer: Buffer.from('window.IH_CONTENT = ' + JSON.stringify(Object.assign({
  megaLabels: { packschool: 'Pack School' }, megaColors: { packschool: '#3366aa' },
  exercises: [{ id, title, tag: 'Pack • Test', mega: 'packschool', quickCue: 'From a pack.', general: { setup: ['Sit'], movement: ['Breathe in', 'Breathe out'], mistakes: ['Rushing'] }, variations: [] }],
}, extra)) + ';') });

test('content packs import in Settings: several at once, cleaned, filterable in the picker, updatable and removable', async ({ page }) => {
  await page.goto(APP);
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload(); // the worker controls the page from its second load
  await page.evaluate(async () => { await caches.delete('ih-pack-v1'); });
  await page.click('.tab[data-tab="settings"]');
  await page.setInputFiles('#set-pack-file', [
    packFile('alpha.js', 'pack-alpha', 'Alpha <img src=x onerror="window.__pwned=1">Practice', { icons: {
      good: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" fill="currentColor"/></svg>', bad: '<svg onload="window.__pwned=1" viewBox="0 0 10 10"></svg>' } }),
    packFile('beta.js', 'pack-beta', 'Beta Practice'),
  ]);
  await page.waitForEvent('load'); // the app reloads with both packs in
  await page.click('.tab[data-tab="library"]');
  await expect(page.locator('.exercise[data-id="pack-alpha"] .ex-title')).toHaveText(/Alpha img src=x onerror="window.__pwned=1"Practice/); // plain text, not markup
  await expect(page.locator('.exercise[data-id="pack-beta"]')).toHaveCount(1);
  expect(await page.evaluate(() => [window.__pwned, icons.good ? 'kept' : 'dropped', icons.bad ? 'kept' : 'dropped', IH_PACKS_LOADED.map((p) => p.name)]))
    .toEqual([undefined, 'kept', 'dropped', ['alpha.js', 'beta.js']]);

  // the picker filters by pack, and the school list follows it
  await page.click('.tab[data-tab="practice"]');
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  const betaId = await page.evaluate(() => IH_PACKS_LOADED.find((p) => p.name === 'beta.js').id);
  await page.selectOption('#picker-pack', betaId);
  await expect(page.locator('#picker-list .picker-row')).toHaveCount(1);
  await expect(page.locator('#picker-list .picker-row')).toHaveAttribute('data-ex', 'pack-beta');
  await expect(page.locator('#picker-mega option')).toHaveCount(2); // All schools + Pack School
  await page.selectOption('#picker-pack', 'builtin');
  await expect(page.locator('#picker-list .picker-row[data-ex^="pack-"]')).toHaveCount(0);
  await page.click('#picker-close');

  // the same file name again updates that pack instead of adding a third
  await page.click('.tab[data-tab="settings"]');
  await page.setInputFiles('#set-pack-file', packFile('beta.js', 'pack-beta2', 'Beta Two'));
  await page.waitForEvent('load');
  expect(await page.evaluate(() => [IH_PACKS_LOADED.length, exercises.some((e) => e.id === 'pack-beta'), exercises.some((e) => e.id === 'pack-beta2')])).toEqual([2, false, true]);

  // remove one; the other stays
  await page.click('.tab[data-tab="settings"]');
  await page.locator('.set-row', { hasText: 'alpha.js' }).locator('[data-pack-remove]').click();
  await page.click('#dlg-ov .btn.danger');
  await page.waitForEvent('load');
  expect(await page.evaluate(() => [exercises.some((e) => e.id === 'pack-alpha'), exercises.some((e) => e.id === 'pack-beta2')])).toEqual([false, true]);
});

test('a pack imported by build 12 moves into the pack list', async ({ page }) => {
  await page.goto(APP);
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  await page.evaluate(async () => {
    await caches.delete('ih-pack-v1');
    const c = await caches.open('ih-pack-v1');
    await c.put('imported-pack.js', new Response('window.IH_CONTENT = ' + JSON.stringify({ exercises: [{ id: 'old-pack-ex', title: 'Old Pack', tag: 'x', mega: 'mindfulness', quickCue: 'q', general: { setup: ['a'], movement: ['b'], mistakes: ['c'] }, variations: [] }] }) + ';'));
    localStorage.setItem('ih_pack_meta', JSON.stringify({ name: 'old.js', practices: 1, at: Date.now() }));
  });
  await page.reload();
  await page.waitForFunction(() => typeof exercises !== 'undefined' && exercises.some((e) => e.id === 'old-pack-ex'));
  expect(await page.evaluate(() => [IH_PACKS_LOADED.map((p) => p.name), localStorage.getItem('ih_pack_meta')])).toEqual([['old.js'], null]);
});
