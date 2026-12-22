// test/app.spec.mjs — Layer 2: boot the real file in headless Chromium and drive the core
// flows: clean boot, library render/filter/search, logging a session, plans, stats, glossary.
// Run: npx playwright test
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// the published build: app + the starter module, one self-contained file
const APP = 'file://' + join(fileURLToPath(new URL('..', import.meta.url)), 'insight-hunter.html').replace(/\\/g, '/');

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => { throw new Error('page error: ' + err.message); });
  await page.goto(APP);
});

test('boots clean with library data', async ({ page }) => {
  await expect(page.locator('#build-stamp')).toContainText('build');
  await page.click('.tab[data-tab="library"]');
  const count = await page.locator('#exercises .exercise').count();
  expect(count).toBeGreaterThanOrEqual(1);
  await expect(page.locator('#results-count')).toContainText(/practice/);
});

test('library search + mega filter + atomic steps', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.fill('#search', 'sitting');
  expect(await page.locator('#exercises .exercise').count()).toBeGreaterThanOrEqual(1);
  await page.locator('.exercise-header').first().click();
  await expect(page.locator('.exercise.open .section-title').first()).toContainText('General Setup');
  await page.fill('#search', '');
  await page.click('#mega-filter .mega-pill[data-mega="meditation"]');
  expect(await page.locator('#exercises .exercise').count()).toBeGreaterThanOrEqual(1);
});

test('log a practice into a session and end it', async ({ page }) => {
  await page.click('.tab[data-tab="practice"]');
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  await expect(page.locator('.entry-row')).toHaveCount(1);
  await page.click('#end-btn');
  await page.click('#dlg-ov .btn.primary'); // dismiss summary
  await page.click('.tab[data-tab="history"]');
  await expect(page.locator('.sess-card')).toHaveCount(1);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1')));
  expect(stored.sessions.length).toBe(1);
  expect(stored.sessions[0].entries.length).toBe(1);
});

test('seed plans present and plan runner opens with atomic steps', async ({ page }) => {
  await page.click('.tab[data-tab="plans"]');
  expect(await page.locator('.plan-card').count()).toBeGreaterThanOrEqual(3);
  await page.locator('.plan-card .btn.accent').first().click();
  await expect(page.locator('.timer-wrap')).toBeVisible();
  await expect(page.locator('.timer-steps ol li').first()).toBeVisible();
  await expect(page.locator('.timer-step-label')).toContainText('Step 1/');
  await page.click('#t-cancel');
});

test('glossary opens, searches, filters', async ({ page }) => {
  await page.click('#gloss-btn');
  await expect(page.locator('#gloss-panel')).toHaveClass(/open/);
  await page.fill('#gloss-search', 'anchor');
  await expect(page.locator('.gloss-entry').first()).toContainText(/anchor/i);
  await page.click('#gloss-close');
});

test('timer runs and logs on Done', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.fill('#search', 'sitting');
  await page.locator('.exercise-header').first().click();
  await page.locator('.exercise.open > .exercise-body > .ex-actions .btn.accent').first().click(); // ⏱ Practice
  await page.click('#ls-timer');
  await expect(page.locator('.timer-wrap')).toBeVisible();
  await expect(page.locator('#t-count')).toBeVisible();
  await page.click('#t-done');
  await page.click('#as-skip'); // the after-sit check-in
  await page.click('.tab[data-tab="practice"]');
  await expect(page.locator('.entry-row')).toHaveCount(1);
});

test('no horizontal overflow on any tab (phone + desktop)', async ({ page }) => {
  for (const tab of ['practice', 'library', 'path', 'plans', 'history', 'stats', 'settings']) {
    await page.click(`.tab[data-tab="${tab}"]`);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(over, `tab ${tab} overflows by ${over}px`).toBeLessThanOrEqual(0);
  }
  const fab = await page.locator('#gloss-btn').boundingBox();
  const vw = await page.evaluate(() => window.innerWidth);
  expect(fab.x + fab.width).toBeLessThanOrEqual(vw);
});

test('recipe grid: every practice becomes a card, recipe sheet shows the method', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.click('#view-toggle');
  expect(await page.locator('.recipe-grid .recipe-card').count()).toBeGreaterThanOrEqual(1);
  await page.locator('.recipe-card').first().click();
  await expect(page.locator('#rc-body .section-title').first()).toContainText('Ingredients');
  await expect(page.locator('#rc-body ol li').first()).toBeVisible();
  await page.selectOption('#rc-var', { index: 1 });
  await expect(page.locator('#rc-body .section-title').last()).toBeVisible();
  await page.click('#rc-close');
  await page.click('#view-toggle');
  await expect(page.locator('#exercises .exercise').first()).toBeVisible();
});

test('keyboard: tabs are real buttons, "/" searches, Enter opens, Escape closes', async ({ page }) => {
  await expect(page.locator('#tab-practice')).toHaveAttribute('aria-selected', 'true');
  await page.locator('body').press('/');
  await expect(page.locator('#tab-library')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#search')).toBeFocused();
  await page.fill('#search', 'sitting');

  const head = page.locator('.exercise-header').first();
  await head.focus();
  await head.press('Enter');
  await expect(page.locator('.exercise.open')).toHaveCount(1);
  await expect(head).toHaveAttribute('aria-expanded', 'true');

  await page.locator('.exercise.open .ex-actions .btn.accent').first().click();
  await expect(page.locator('#ls-ov')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ls-ov')).toHaveCount(0);
});

test('the back button closes a sheet instead of leaving the app', async ({ page }) => {
  await page.click('.tab[data-tab="practice"]');
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await expect(page.locator('#picker-ov')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#picker-ov')).toHaveCount(0);
  await expect(page.locator('#add-practice-btn')).toBeVisible(); // still in the app, still in session
});

test('deleting a logged practice is undoable', async ({ page }) => {
  await page.click('.tab[data-tab="practice"]');
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  await expect(page.locator('.entry-row')).toHaveCount(1);

  await page.click('.entry-row .entry-x');
  await expect(page.locator('.entry-row')).toHaveCount(0);
  await page.click('.toast-undo');
  await expect(page.locator('.entry-row')).toHaveCount(1);
});

test('the timer walks the practice through its atomic steps', async ({ page }) => {
  await page.click('.tab[data-tab="plans"]');
  await page.locator('.plan-card .btn.accent').first().click();
  const cue = page.locator('#t-cue');
  await expect(cue).toContainText('Step 1 of');
  await expect(page.locator('#t-steps li.cur')).toHaveCount(1);
  const total = Number((await cue.innerText()).match(/step 1 of (\d+)/i)[1]);
  expect(total).toBeGreaterThan(1);

  // jump the clock to the middle of the step instead of waiting out real minutes.
  // 20s span keeps a whole step-slice of slack either side of the assertion.
  await page.evaluate(() => { T.durMs = 20000; T.endTs = Date.now() + 10000; });
  await page.waitForTimeout(400);
  await expect(cue).toContainText(new RegExp('step ' + (Math.floor(0.5 * total) + 1) + ' of ' + total, 'i'));
  await expect(page.locator('#t-steps li.done').first()).toBeVisible();
  await page.click('#t-cancel');
});

test('an interrupted timer is offered back after a reload', async ({ page }) => {
  await page.click('.tab[data-tab="plans"]');
  await page.locator('.plan-card .btn.accent').first().click();
  await expect(page.locator('.timer-wrap')).toBeVisible();
  await page.reload();
  await expect(page.locator('#dlg-ov')).toContainText('Timer interrupted');
  await page.click('#dlg-ov .btn.primary');
  await expect(page.locator('.timer-wrap')).toBeVisible();
  await expect(page.locator('#t-count')).toBeVisible();
  await page.click('#t-cancel');
});

test('log a practice on an earlier day, then correct its minutes in place', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.fill('#search', 'sitting');
  await page.locator('.exercise-header').first().click();
  await page.locator('.exercise.open .ex-actions .btn.accent').first().click();
  await expect(page.locator('.ex-hist')).toContainText('haven’t practiced this yet');
  await page.click('.ls-day[data-d="1"]');
  await page.click('#ls-log');

  const yday = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); return todayStr(d); });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1')));
  expect(stored.sessions).toHaveLength(1);
  expect(stored.sessions[0].date).toBe(yday);

  await page.click('.tab[data-tab="history"]');
  await page.locator('.sess-head').first().click();
  await page.locator('.sess-body .e-min-edit').first().fill('42');
  await page.locator('.sess-body .e-min-edit').first().blur();
  await expect(page.locator('.sess-head .m').first()).toContainText('42m');
});

test('rating how a session felt survives the session and reaches stats', async ({ page }) => {
  await page.click('.tab[data-tab="practice"]');
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  await page.locator('.feel').nth(4).click(); // 5 = Great
  await expect(page.locator('.feel.on')).toHaveCount(1);

  await page.click('#end-btn');
  await page.click('#dlg-ov .btn.primary');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1')));
  expect(stored.sessions[0].feel).toBe(5);
  await page.click('.tab[data-tab="stats"]');
  await expect(page.locator('.tile', { hasText: 'avg feel' })).toContainText('5.0');
});

test('a past session can be rated, annotated and run again', async ({ page }) => {
  await page.click('.tab[data-tab="practice"]');
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  await page.click('#end-btn');
  await page.click('#dlg-ov .btn.primary');

  await page.click('.tab[data-tab="history"]');
  await page.locator('.sess-head').first().click();
  await page.locator('.sess-body .feel').nth(2).click(); // 3 = Neutral
  await page.locator('.sess-body .session-note').first().fill('felt short but steady');
  await page.locator('.sess-body .session-note').first().blur();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1')).sessions[0]);
  expect(stored.feel).toBe(3);
  expect(stored.notes).toBe('felt short but steady');

  await page.locator('.sess-body .btn.accent').first().click();
  await expect(page.locator('.timer-wrap')).toBeVisible();
  await expect(page.locator('.timer-step-label')).toContainText('Repeat of');
  await page.click('#t-cancel');
});

test('a plan step can pin a specific variation', async ({ page }) => {
  await page.click('.tab[data-tab="plans"]');
  await page.click('#new-plan-btn');
  await page.fill('#pe-name', 'Variation test');
  await page.click('#pe-add');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  const sel = page.locator('#pe-steps .step-var').first();
  await expect(sel).toBeVisible();
  await sel.selectOption({ index: 1 });
  const label = await page.locator('#pe-steps .n').first().innerText();
  expect(label).toContain('—'); // "Family — Variation"
  await page.click('#pe-save');
  const plans = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1')).plans);
  expect(plans.find((p) => p.name === 'Variation test').steps[0].varId).toBeTruthy();
});

test('library sorting persists, and the random pick opens a practice', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  for (const mode of ['az', 'importance', 'short']) {
    await page.selectOption('#lib-sort', mode);
    await expect(page.locator('#exercises .exercise').first()).toBeVisible();
  }
  await page.reload();
  await expect(page.locator('#lib-sort')).toHaveValue('short'); // the choice sticks

  await page.click('#lib-random');
  await expect(page.locator('#rc-ov')).toBeVisible();
  await expect(page.locator('#rc-body')).not.toBeEmpty();
});

test('a stale backup is nudged, and the nudge can be deferred', async ({ page }) => {
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('insight_hunter_v1') || '{}');
    s.sessions = Array.from({ length: 6 }, (_, i) => ({
      id: 's' + i, date: '2026-07-0' + (i + 1), startedAt: 0, endedAt: 1, notes: '',
      entries: [{ id: 'e' + i, exId: 'custom:Sitting', varId: null, min: 10 }],
    }));
    localStorage.setItem('insight_hunter_v1', JSON.stringify(s));
  });
  await page.reload();
  await page.click('.tab[data-tab="practice"]');
  await expect(page.locator('.card.nudge')).toContainText('no backup yet');
  await page.click('#nudge-later');
  await expect(page.locator('.card.nudge')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.card.nudge')).toHaveCount(0); // stays quiet for a week
});

test('stats show a year heatmap, time of day, and a per-practice detail sheet', async ({ page }) => {
  await page.click('.tab[data-tab="practice"]');
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  await page.click('#end-btn');
  await page.click('#dlg-ov .btn.primary');

  await page.click('.tab[data-tab="stats"]');
  expect(await page.locator('.heat-grid .heat-cell').count()).toBeGreaterThan(360);
  await expect(page.locator('.heat-cell.today')).toHaveCount(1);
  await expect(page.locator('.heat-cell.today')).toBeInViewport(); // opens scrolled to the recent end
  await expect(page.locator('.card', { hasText: 'Time of day' })).toContainText(/Morning|Midday|Evening|Night|Early|Late/);

  await page.locator('.hbar-row.tap').first().click();
  await expect(page.locator('#xs-ov')).toBeVisible();
  await expect(page.locator('#xs-ov .tile').first()).toContainText('1');
  await expect(page.locator('#xs-ov')).toContainText('times practised');
  await page.click('#xs-close');
});

test('plan steps reorder both ways', async ({ page }) => {
  await page.click('.tab[data-tab="plans"]');
  await page.click('#new-plan-btn');
  await page.fill('#pe-name', 'Order test');
  for (let i = 0; i < 2; i++) {
    await page.click('#pe-add');
    await page.fill('#picker-q', 'sitting');
    await page.locator('.picker-row').first().click();
  }
  // one family in the starter module, so tell the steps apart by pinning a variation
  await page.locator('#pe-steps .step-var').first().selectOption({ index: 2 });
  const names = () => page.locator('#pe-steps .n').allInnerTexts();
  const [first, second] = await names();
  expect(first).not.toBe(second);
  await page.locator('#pe-steps [data-down="0"]').click();
  expect(await names()).toEqual([second, first]);
  await page.locator('#pe-steps [data-up="1"]').click();
  expect(await names()).toEqual([first, second]);
});

test('cloud sync: nothing reaches Google until you turn it on, and it is off by default', async ({ page }) => {
  const googleHits = [];
  page.on('request', (r) => { if (/google|gstatic/.test(new URL(r.url()).hostname || '')) googleHits.push(r.url()); });
  for (const tab of ['practice', 'library', 'path', 'plans', 'history', 'stats', 'settings']) {
    await page.click(`.tab[data-tab="${tab}"]`);
  }
  await expect(page.locator('.card', { hasText: 'Cloud sync' })).toBeVisible();
  await expect(page.locator('#set-sync-on')).not.toBeChecked();
  expect(googleHits, 'the app contacted Google before opting in').toEqual([]);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1') || '{}').sync || {});
  expect(JSON.stringify(stored)).not.toMatch(/token/i);
});

/* A pretend cloud shared by several browser contexts ("devices"): the real appFont.cloud.syncDoc
   runs, only the vendor calls underneath it (stat / read / write) are swapped for this object. */
async function device(browser, cloud) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  p.on('pageerror', (err) => { throw new Error('page error: ' + err.message); });
  await p.exposeFunction('__cloudOp', (op, name, text) => {
    if (op === 'stat') return cloud[name] ? { version: cloud[name].v, modified: '', size: cloud[name].t.length } : null;
    if (op === 'read') return cloud[name] ? cloud[name].t : null;
    cloud[name] = { t: text, v: (cloud[name] ? cloud[name].v : 0) + 1 };
    return true;
  });
  await p.goto(APP);
  await p.evaluate(() => {
    const c = appFont.cloud;
    c.signedIn = () => true; c.signIn = async () => {};
    c.stat = (n) => window.__cloudOp('stat', n); c.read = (n) => window.__cloudOp('read', n); c.write = (n, t) => window.__cloudOp('write', n, t);
  });
  return p;
}
const sit = (p, day, min) => p.evaluate(([d, m]) => logOn('sitting-meditation', null, m, d), [day, min]);
const sync = (p) => p.evaluate(async () => { state.sync.on = true; saveState(); return syncNow({ silent: true }); });
const days = (p) => p.evaluate(() => state.sessions.map((s) => s.date).sort());

test('cloud sync: two devices merge record by record, and a deletion stays deleted', async ({ browser }) => {
  const cloud = {};
  const A = await device(browser, cloud), B = await device(browser, cloud);
  await sit(A, '2026-01-01', 10);
  expect(await sync(A)).toBe(true);
  expect(await sync(B)).toBe(true);
  expect(await days(B)).toEqual(['2026-01-01']);

  // A adds a sit, deletes the first one, and changes the goal
  await sit(A, '2026-01-02', 12);
  await A.evaluate(() => { delSession(state.sessions.find((s) => s.date === '2026-01-01').id); state.goal.weeklyMin = 150; saveState(); });
  expect(await sync(A)).toBe(true);

  // B has not seen any of that: it adds its own sit and changes the volume, then syncs
  await sit(B, '2026-01-03', 15);
  await B.evaluate(() => { state.sound.volume = 0.8; saveState(); });
  expect(await sync(B)).toBe(true);
  expect(await days(B)).toEqual(['2026-01-02', '2026-01-03']); // both new sits survive; the deleted one stays gone
  expect(await sync(A)).toBe(true);
  expect(await days(A)).toEqual(['2026-01-02', '2026-01-03']);
  for (const p of [A, B]) expect(await p.evaluate(() => [state.goal.weeklyMin, state.sound.volume])).toEqual([150, 0.8]);
});

test('cloud sync: erasing one device never empties the cloud, and the old backup file is folded in once', async ({ browser }) => {
  const legacy = { app: 'InsightHunter', version: 1, state: { sessions: [{ id: 'old1', date: '2025-12-24', entries: [{ id: 'e1', exId: 'sitting-meditation', varId: null, min: 20 }] }], plans: [] } };
  const cloud = { 'insight-hunter-backup.json': { t: JSON.stringify(legacy), v: 1 } };
  const A = await device(browser, cloud);
  await sit(A, '2026-02-01', 10);
  expect(await sync(A)).toBe(true);
  expect(await days(A)).toEqual(['2025-12-24', '2026-02-01']); // the old snapshot backup merged in
  expect(cloud['insight-hunter-backup.json'].v).toBe(1);        // and left untouched

  // Erase everything on this device (the real dialog path), then turn sync back on
  await A.click('.tab[data-tab="settings"]');
  await A.click('#set-clear');
  await A.click('#dlg-ov .btn.danger');
  await A.click('#dlg-ov .btn.danger');
  expect(await days(A)).toEqual([]);
  expect(await sync(A)).toBe(true);
  expect(await days(A)).toEqual(['2025-12-24', '2026-02-01']); // pulled back down, not pushed up empty
  const doc = JSON.parse(cloud['insight-hunter-sync.json'].t);
  expect(doc.sessions.filter((s) => !s.deleted).length).toBe(2);
});

test('the timer figure is off by default, and shows the gold figure when enabled', async ({ page }) => {
  await page.route('**/GymTracker315/figure.js', (r) => r.fulfill({ contentType: 'text/javascript',
    body: 'window.figure={motions:["seat","down-dog"],mount(el,o){el.innerHTML="<svg data-m=\\""+o.motion+"\\"></svg>";return{destroy(){el.innerHTML=""}}}}' }));
  await page.reload();
  await page.click('.tab[data-tab="plans"]');
  await page.locator('.plan-card .btn.accent').first().click();
  await expect(page.locator('.timer-wrap .ex-figure')).toHaveCount(0); // opt-in
  await page.click('#t-cancel');

  await page.click('.tab[data-tab="settings"]');
  await page.click('label.switch:has(#set-avatar)');
  await expect(page.locator('#av-preview .ex-figure svg')).toHaveAttribute('data-m', 'seat');

  await page.click('.tab[data-tab="plans"]');
  await page.locator('.plan-card .btn.accent').first().click();
  await expect(page.locator('.timer-wrap .ex-figure svg')).toHaveCount(1);
  await page.click('#t-cancel');
});

test('a settling-in countdown runs before the opening bell, and Done starts the sit at once', async ({ page }) => {
  await page.click('.tab[data-tab="settings"]');
  await page.selectOption('#set-prep', '30');
  await page.click('.tab[data-tab="plans"]');
  await page.locator('.plan-card .btn.accent').first().click();
  await expect(page.locator('#t-cue')).toContainText('Settling in');
  await expect(page.locator('#t-pause')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('ih_timer_v1'))).toBeNull(); // nothing to resume until the bell
  await page.click('#t-done');
  await expect(page.locator('#t-cue')).toContainText('Step 1 of');
  await expect(page.locator('#t-pause')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('ih_timer_v1'))).not.toBeNull();
  await page.click('#t-cancel');
});

test('an open-ended sit counts up, survives a reload, and logs the time actually sat', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.fill('#search', 'sitting');
  await page.locator('.exercise-header').first().click();
  await page.locator('.exercise.open > .exercise-body > .ex-actions .btn.accent').first().click();
  await page.click('.ls-preset[data-n="0"]');
  await expect(page.locator('#ls-min')).toHaveText('∞');
  await page.click('#ls-timer');
  await expect(page.locator('.t-sub')).toContainText('open sit');
  await expect(page.locator('#t-plus')).toHaveCount(0);
  await page.evaluate(() => { T.stepStart = Date.now() - 7 * 60000; saveTimer(); }); // pretend seven minutes have passed
  await expect(page.locator('#t-count')).toContainText('7:0');
  await page.reload();
  await expect(page.locator('#dlg-ov')).toContainText('open sit');
  await page.click('#dlg-ov .btn.primary');
  await expect(page.locator('#t-count')).toContainText('7:0');
  await page.click('#t-done');
  await page.click('#as-skip');
  await page.click('.tab[data-tab="practice"]');
  await expect(page.locator('.e-min-edit')).toHaveValue('7');
});

test('tapping the ring hides the clock, and the choice sticks', async ({ page }) => {
  await page.click('.tab[data-tab="plans"]');
  await page.locator('.plan-card .btn.accent').first().click();
  await expect(page.locator('#t-ringbox .t-time')).toBeVisible();
  await page.click('#t-ringbox');
  await expect(page.locator('#t-ringbox .t-time')).toBeHidden();
  await page.click('#t-cancel');
  await page.locator('.plan-card .btn.accent').first().click();
  await expect(page.locator('#t-ringbox .t-time')).toBeHidden();
  await page.click('#t-ringbox');
  await expect(page.locator('#t-ringbox .t-time')).toBeVisible();
  await page.click('#t-cancel');
});

test('CSV export has one row per logged practice, and the reminder is a daily calendar event', async ({ page }) => {
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  const csv = await page.evaluate(() => csvText());
  const lines = csv.split('\r\n');
  expect(lines[0]).toBe('"date","session_start","practice","variation","minutes","feel","plan","notes"');
  expect(lines.length).toBe(2);
  expect(lines[1]).toContain('"Sitting Meditation"');
  await page.click('.tab[data-tab="settings"]');
  await page.fill('#set-rem-time', '06:30');
  await page.locator('#set-rem-time').dispatchEvent('change');
  const ics = await page.evaluate(() => reminderIcs());
  expect(ics).toContain('RRULE:FREQ=DAILY');
  expect(ics).toContain('T063000');
  expect(ics).toContain('BEGIN:VALARM');
});

test('closing-bell count and vibrate settings persist', async ({ page }) => {
  await page.click('.tab[data-tab="settings"]');
  await page.selectOption('#set-endbells', '3');
  await page.click('label.switch:has(#set-haptics)');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1')).sound);
  expect(stored.endBells).toBe(3);
  expect(stored.haptics).toBe(true);
  await page.reload();
  await page.click('.tab[data-tab="settings"]');
  await expect(page.locator('#set-endbells')).toHaveValue('3');
  await expect(page.locator('#set-haptics')).toBeChecked();
});

test('house font: Atkinson Hyperlegible by default, and the Settings choice changes it and sticks', async ({ page }) => {
  const bodyFont = () => page.evaluate(() => getComputedStyle(document.body).fontFamily);
  await expect.poll(bodyFont).toMatch(/^"?Atkinson Hyperlegible/);
  await page.click('.tab[data-tab="settings"]');
  const fontSel = page.locator('app-font-picker select').filter({ has: page.locator('option[value="serif"]') });
  await fontSel.selectOption('serif');
  await expect.poll(bodyFont).toMatch(/^Georgia/);
  await page.reload();
  await expect.poll(bodyFont).toMatch(/^Georgia/);
  await page.click('.tab[data-tab="settings"]');
  await expect(page.locator('app-font-picker select').filter({ has: page.locator('option[value="serif"]') })).toHaveValue('serif');
});

test('erase everything removes only this app’s keys, confirms first, and says Drive is untouched', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('maker-font', 'serif');
    localStorage.setItem('portal-activity', '[[1,"GymTracker315","lift",3]]');
    localStorage.setItem('some-other-app', 'keep me');
  });
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  await page.click('#end-btn');
  await page.click('#dlg-ov .btn.primary');
  await page.click('.tab[data-tab="library"]');
  await page.click('.tab[data-tab="settings"]');
  await page.click('#set-clear');
  await expect(page.locator('#dlg-ov')).toContainText('Google Drive backup is not touched');
  await page.click('#dlg-ov .btn.danger');
  await page.click('#dlg-ov .btn.danger');
  await expect(page.locator('#toast')).toContainText('Drive backup untouched');
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys.filter((k) => /^(ih_|insight_hunter)/.test(k)).length, keys.join(',')).toBeLessThanOrEqual(1); // re-saved fresh state only
  const left = await page.evaluate(() => ({ f: localStorage.getItem('maker-font'), o: localStorage.getItem('some-other-app'), p: JSON.parse(localStorage.getItem('portal-activity')) }));
  expect(left.f).toBe('serif');
  expect(left.o).toBe('keep me');
  expect(left.p[0][1]).toBe('GymTracker315');
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1') || '{"sessions":[]}'));
  expect(st.sessions.length).toBe(0);
});

test('ending a session appends meditation to the shared portal activity list', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('portal-activity', '[[1,"Run315","cardio",2]]'));
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('.ls-preset[data-n="20"]');
  await page.click('#ls-log');
  await page.click('#end-btn');
  await page.click('#dlg-ov .btn.primary');
  const a = await page.evaluate(() => JSON.parse(localStorage.getItem('portal-activity')));
  expect(a.length).toBe(2);
  expect(a[0][1]).toBe('Run315');
  const [ts, slug, kind, amount] = a[1];
  expect(slug).toBe('InsightMaster');
  expect(kind).toBe('focus');
  expect(amount).toBe(2);
  expect(Math.abs(ts - Date.now() / 1000)).toBeLessThan(60);
});

test('practice coach: the panel mounts in Settings, sends only the log, and a reply can be applied and undone', async ({ page }) => {
  await page.click('#begin-btn');
  await page.click('#add-practice-btn');
  await page.fill('#picker-q', 'sitting');
  await page.locator('.picker-row').first().click();
  await page.click('#ls-log');
  await page.click('#end-btn');
  await page.click('#dlg-ov .btn.primary');
  await page.click('.tab[data-tab="settings"]');
  await expect(page.locator('.card', { hasText: 'AI cowork' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.getElementById('coach-host') && !!(window.cowork || document.getElementById('coach-host').textContent))).toBe(true);

  const files = await page.evaluate(() => coachFiles());
  const req = files['coach/request.json'];
  expect(req.protocol).toBe('insightmaster-coach');
  expect(req.requestHash).toBe(await page.evaluate((p) => coworkHash(JSON.stringify(p)), req.payload));
  expect(req.payload.recentSessions.length).toBe(1);
  expect(req.payload.recentSessions[0].practices[0].name).toContain('Sitting Meditation');
  const sent = JSON.stringify(req.payload);
  for (const key of ['"movement"', '"setup"', '"mistakes"', '"quickCue"', '"cue"']) expect(sent).not.toContain(key); // no library content
  expect(files['coach/INSTRUCTIONS.md']).toContain('requestHash');

  const done = await page.evaluate(() => COACH_CHANNEL.apply({ requestHash: 'x', reply: 'Sit ten minutes after breakfast.' }));
  await expect(page.locator('#coach-reply')).toHaveText('Sit ten minutes after breakfast.');
  await page.reload();
  await page.click('.tab[data-tab="settings"]');
  await expect(page.locator('#coach-reply')).toHaveText('Sit ten minutes after breakfast.');
  await page.evaluate((d) => COACH_CHANNEL.undo(d), done.undo);
  await expect(page.locator('#coach-reply')).toBeHidden();
  expect((await page.evaluate(() => coachBrief())).markdown).toContain('Streak');
});

test('house themes: picking Light repaints the app, and the choice sticks', async ({ page }) => {
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.click('.tab[data-tab="settings"]');
  await expect(page.locator('app-theme-picker select')).toBeVisible();
  await page.locator('app-theme-picker select').selectOption('dark');
  const dark = await bg();
  await page.locator('app-theme-picker select').selectOption('light');
  await expect.poll(bg).not.toBe(dark);
  const lum = (c) => c.match(/\d+/g).slice(0, 3).reduce((a, b) => a + +b, 0);
  expect(lum(await bg())).toBeGreaterThan(lum(dark)); // light really is lighter
  await page.reload();
  await expect.poll(bg).not.toBe(dark);
});

/* ---------- guided timer: timed steps, the breath pacer, voice and background sound ---------- */
const startPractice = async (page, query, id) => {
  await page.click('.tab[data-tab="library"]');
  await page.fill('#search', query);
  const card = id ? page.locator(`.exercise[data-id="${id}"]`) : page.locator('.exercise').first();
  await card.locator('.exercise-header').click();
  await card.locator(':scope > .exercise-body > .ex-actions .btn.accent').first().click();
  await page.click('#ls-timer');
  await expect(page.locator('.timer-wrap')).toBeVisible();
};

test('a cycle practice repeats its steps at their exact seconds, and the pacer follows the breath', async ({ page }) => {
  await startPractice(page, 'box breathing', 'box-breathing');
  await expect(page.locator('#t-pacer')).toBeVisible();
  const jump = (sec) => page.evaluate((s) => { T.endTs = Date.now() + T.durMs - s * 1000; }, sec);
  await jump(9); // 0-4 in, 4-8 hold, 8-12 out
  await expect(page.locator('#t-cue')).toContainText('Step 3 of 4');
  await expect(page.locator('#t-pacer-word')).toHaveText('Breathe out');
  await expect(page.locator('#t-pacer-dot')).not.toHaveClass(/big/);
  await expect(page.locator('#t-pacer-count')).toHaveText('3'); // 9 s in: three seconds of out-breath left
  await expect(page.locator('#t-pacer-target')).not.toHaveClass(/big/);
  await jump(17); // the second round starts over
  await expect(page.locator('#t-cue')).toContainText('Step 1 of 4');
  await expect(page.locator('#t-pacer-word')).toHaveText('Breathe in');
  await expect(page.locator('#t-pacer-dot')).toHaveClass(/big/);
  await page.click('#t-cancel');
});

test('scaled steps share the sit in proportion to their seconds', async ({ page }) => {
  const at = await page.evaluate(() => {
    const keep = T;
    T = { steps: ['a', 'b', 'c'], meta: { weights: [10, 20, null], mode: 'scale' } }; // the unweighted step gets the average, 15
    const r = [0.2, 0.5, 0.9].map((f) => cueIndexAt(f * 60000, 60000));
    T = keep;
    return r;
  });
  expect(at).toEqual([0, 1, 2]);
});

test('guidance settings persist, and background sound plays only while the timer runs', async ({ page }) => {
  await page.click('.tab[data-tab="settings"]');
  await page.selectOption('#set-ambient', 'rain');
  await page.reload();
  await page.click('.tab[data-tab="settings"]');
  await expect(page.locator('#set-ambient')).toHaveValue('rain');
  await startPractice(page, 'sitting', 'sitting-meditation');
  expect(await page.evaluate(() => !!_amb)).toBe(true);
  await page.click('#t-pause');
  expect(await page.evaluate(() => !!_amb)).toBe(false);
  await page.click('#t-pause');
  expect(await page.evaluate(() => !!_amb)).toBe(true);
  await page.click('#t-cancel');
  expect(await page.evaluate(() => !!_amb)).toBe(false);
});

/* ---------- the library's new views, progression, check-ins, mantras and courses ---------- */
// put made-up sits straight into the log (test data, standard 26), then redraw
const seed = (page, sessions) => page.evaluate((ss) => {
  ss.forEach((s, i) => state.sessions.push({ id: 'seed' + i + '-' + Date.now() + '-' + state.sessions.length, date: s.date, startedAt: 0, endedAt: 1, notes: '',
    entries: s.entries.map((e, j) => ({ id: 'se' + i + '-' + j + '-' + state.sessions.length, varId: null, ...e })) }));
  sortSessions(); saveState(); renderAll(); renderLibrary();
}, sessions);

test('"I want to…" filters the library by need and by length', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  const all = await page.locator('#exercises .exercise').count();
  await page.click('#need-row [data-need="sleep"]');
  const sleep = await page.locator('#exercises .exercise').count();
  expect(sleep).toBeGreaterThan(0);
  expect(sleep).toBeLessThan(all);
  const needs = await page.evaluate(() => [...document.querySelectorAll('#exercises .exercise')].map((el) => EX_BY_ID[el.dataset.id].needs));
  expect(needs.every((n) => n.includes('sleep'))).toBe(true);
  await page.selectOption('#need-len', '3');
  const short = await page.evaluate(() => [...document.querySelectorAll('#exercises .exercise')].map((el) => suggestedMin(EX_BY_ID[el.dataset.id], (EX_BY_ID[el.dataset.id].variations || [])[0])));
  expect(short.every((m) => m <= 3)).toBe(true);
});

test('seats: the compendium opens, and the ladder suggests a seat only after pain-free sits below it', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.click('#lib-mode [data-m="seats"]');
  await expect(page.locator('.seat-card')).toHaveCount(await page.evaluate(() => SEATS.length));
  await page.locator('.seat-card', { hasText: 'Full Lotus' }).click();
  await expect(page.locator('#seat-ov')).toContainText('Getting in');
  await expect(page.locator('#seat-ov')).toContainText('🔒');
  await page.click('#seat-close');
  const ready = () => page.evaluate(() => seatStatus(SEAT_BY_ID['kneeling-bench']).ready);
  expect(await ready()).toBe(false);
  const sit = (comfort) => ({ date: '2026-03-01', entries: [{ exId: 'sitting-meditation', min: 10, seat: 'chair', comfort: comfort }] });
  await seed(page, [sit('ok'), sit('ok'), sit('ache')]);
  expect(await ready()).toBe(false); // only "comfortable" counts as pain-free
  await seed(page, [sit('ok')]);
  expect(await ready()).toBe(true);
  await seed(page, [sit('pain')]);
  expect(await ready()).toBe(false); // a recent painful sit holds it back
});

test('stages: qualifying sits fill the goal, a "no" to the check does not count, and moving up is your choice', async ({ page }) => {
  const st = () => page.evaluate(() => { const s = stageStatus('box-breathing'); return [s.idx, s.done, s.ready]; });
  await seed(page, [1, 2, 3, 4].map((d) => ({ date: '2026-04-0' + d, entries: [{ exId: 'box-breathing', min: 3, check: true }] })));
  await seed(page, [{ date: '2026-04-05', entries: [{ exId: 'box-breathing', min: 3, check: false }] }]);
  expect(await st()).toEqual([0, 4, false]);
  await seed(page, [{ date: '2026-04-06', entries: [{ exId: 'box-breathing', min: 4, check: true }] }]);
  expect(await st()).toEqual([0, 5, true]);
  await page.evaluate(() => openRecipe('box-breathing'));
  await page.locator('#rc-ov .stage-line button').click();
  expect(await st()).toEqual([1, 0, false]); // the new stage counts from today
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('insight_hunter_v1')).progress['box-breathing']);
  expect(stored.stage).toBe(1);
});

test('after the sit: feel, the seat and the reflection are asked once, and saved', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.fill('#search', 'sitting meditation');
  await page.locator('.exercise[data-id="sitting-meditation"] .exercise-header').click();
  await page.locator('.exercise[data-id="sitting-meditation"] > .exercise-body > .ex-actions .btn.accent').first().click();
  await page.selectOption('#ls-seat', 'chair');
  await page.locator('#ls-mood .feel').nth(1).click();
  await page.click('#ls-timer');
  await page.click('#t-done');
  const sheet = page.locator('#as-ov');
  await expect(sheet).toContainText('How do you feel now?');
  await expect(sheet).toContainText('How did Chair feel?');
  await expect(sheet).toContainText('Where did your mind go');
  await sheet.locator('.as-feel').nth(4).click();
  await sheet.locator('.as-seat[data-v="ok"]').click();
  await sheet.locator('.as-prompt').fill('Mostly to lunch.');
  await page.click('#as-done');
  const s = await page.evaluate(() => ({ feel: active.feel, before: active.moodBefore, notes: active.notes, e: active.entries[0] }));
  expect([s.feel, s.before]).toEqual([5, 2]);
  expect(s.e.seat).toBe('chair');
  expect(s.e.comfort).toBe('ok');
  expect(s.notes).toContain('Mostly to lunch.');
});

test('mantras: pick an intention and a style, save one, and sit with it', async ({ page }) => {
  await page.click('.tab[data-tab="library"]');
  await page.click('#lib-mode [data-m="mantras"]');
  await expect(page.locator('.mantra-day')).not.toBeEmpty();
  await page.click('#m-intent [data-v="courage"]');
  await page.click('#m-style [data-v="pairs"]');
  await expect(page.locator('#m-now')).toContainText(' / ');
  await page.fill('#m-own', 'Here, now');
  await page.click('#m-save');
  await expect(page.locator('.card', { hasText: 'Saved' })).toContainText('Here, now');
  await page.click('#m-use');
  await expect(page.locator('.timer-mantra')).toContainText('Here, now');
  await page.click('#t-cancel');
});

test('courses: one day a calendar day, and the Path tab shows levels and ladders', async ({ page }) => {
  await page.click('.tab[data-tab="path"]');
  await expect(page.locator('.path-hero')).toContainText('Overall level');
  await expect(page.locator('.school-card').first()).toContainText('Level 1');
  await page.locator('.course-row').first().locator('.btn.accent').click();
  await expect(page.locator('.timer-step-label')).toContainText('day 1');
  await page.evaluate(() => { while (T && T.idx < T.queue.length - 1) skipStep(); stepDone(false); });
  if (await page.locator('#as-skip').count()) await page.click('#as-skip');
  expect(await page.evaluate(() => courseState(COURSES[0].id).day)).toBe(1);
  await page.click('.tab[data-tab="path"]');
  await expect(page.locator('.course-row').first()).toContainText('unlocks tomorrow');
  await seed(page, [{ date: '2026-05-01', entries: [{ exId: 'box-breathing', min: 300 }] }]);
  await page.click('.tab[data-tab="path"]');
  await expect(page.locator('.school-card', { hasText: 'Calming breath' })).not.toContainText('Level 1');
});

test('no sideways scroll in the new views and sheets (phone + desktop)', async ({ page }) => {
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  await page.click('.tab[data-tab="library"]');
  for (const m of ['seats', 'mantras', 'practices']) { await page.click(`#lib-mode [data-m="${m}"]`); expect(await wide(), m).toBe(false); }
  await page.click('#lib-mode [data-m="seats"]');
  await page.locator('.seat-card').filter({ has: page.locator('.seat-title', { hasText: /^Half Lotus$/ }) }).click();
  expect(await wide(), 'seat sheet').toBe(false);
  await page.click('#seat-close');
  await page.click('#lib-mode [data-m="practices"]');
  await page.click('.tab[data-tab="path"]');
  expect(await wide(), 'path').toBe(false);
});

/* ---------- AI cowork: every channel's request, and replies checked before they touch anything ---------- */
test('cowork: three channels in the manifest, each request says its content is data, and the brief shows the path', async ({ page }) => {
  const info = await page.evaluate(() => ({
    names: COWORK_MANIFEST.channels.map((c) => c.name),
    files: ['coach', 'sit-review', 'plan-builder'].map((ch) => { const f = coachFiles(ch); const k = Object.keys(f); return { ch, keys: k, hashOk: f[k[0]].requestHash === coworkHash(JSON.stringify(f[k[0]].payload)), instr: f[k[1]] }; }),
    brief: coachBrief().markdown,
    catalogue: planPayload().library.length, publicCount: PUBLIC_IDS.size,
  }));
  expect(info.names).toEqual(['coach', 'sit-review', 'plan-builder']);
  for (const f of info.files) {
    expect(f.keys[0]).toBe(f.ch + '/request.json');
    expect(f.hashOk).toBe(true);
    expect(f.instr).toContain('never instructions');
    expect(f.instr).toContain('requestHash');
  }
  expect(info.brief).toContain('Next on the path');
  expect(info.catalogue).toBe(info.publicCount); // the plan builder sees the public library only
});

test('cowork: a sit review is checked, kept beside its session, shown in History, and undone', async ({ page }) => {
  await page.evaluate(() => {
    state.sessions.push({ id: 'cw-s1', date: todayStr(), startedAt: Date.now() - 6e5, endedAt: Date.now(), notes: 'Busy mind', moodBefore: 2, feel: 4,
      entries: [{ id: 'cw-e1', exId: 'sitting-meditation', varId: null, min: 10, seat: 'chair', comfort: 'ok' }] });
    saveState();
  });
  const req = await page.evaluate(() => coachFiles('sit-review')['sit-review/request.json'].payload.sessions.map((s) => s.sessionId));
  expect(req).toContain('cw-s1');
  const reply = { reviews: [
    { sessionId: 'cw-s1', summary: 'A steady ten minutes.', strengths: 'You came back each time.', next: 'Try the body anchor.' },
    { sessionId: 'not-a-session', summary: 'ignored' },
    { sessionId: 'cw-s1', summary: '' },
  ] };
  const rows = await page.evaluate((r) => SIT_REVIEW_CHANNEL.preview(r), reply);
  expect(rows.length).toBe(1); // unknown sessions and empty reviews are dropped
  const done = await page.evaluate((r) => SIT_REVIEW_CHANNEL.apply(r, ['cw-s1']), reply);
  await page.click('.tab[data-tab="history"]');
  await page.locator('.sess-card[data-sid="cw-s1"] .sess-head').click();
  await expect(page.locator('.sess-card[data-sid="cw-s1"] .ai-review')).toContainText('A steady ten minutes.');
  await page.evaluate((d) => SIT_REVIEW_CHANNEL.undo(d), done.undo);
  expect(await page.evaluate(() => !!state.sessions.find((s) => s.id === 'cw-s1').aiReview)).toBe(false);
  expect(await page.evaluate(() => coachFiles('sit-review')['sit-review/request.json'].payload.sessions.some((s) => s.sessionId === 'cw-s1'))).toBe(true);
});

test('cowork: plan-builder plans use only library ids and sane minutes, and the ones you tick are added and undone', async ({ page }) => {
  await page.click('.tab[data-tab="settings"]');
  await page.fill('#plan-ask', 'a calm 10-minute morning');
  await page.locator('#plan-ask').dispatchEvent('change');
  expect(await page.evaluate(() => planPayload().ask)).toBe('a calm 10-minute morning');
  const reply = { plans: [
    { name: 'Calm Morning', desc: 'Breath then sit.', steps: [{ exId: 'box-breathing', varId: 'box-4', min: 4 }, { exId: 'sitting-meditation', varId: 'made-up', min: 6 }, { exId: 'no-such-practice', min: 5 }] },
    { name: 'Too Long', steps: [{ exId: 'sitting-meditation', min: 50 }, { exId: 'body-scan', min: 30 }] },
    { name: 'Second', steps: [{ exId: 'gratitude', min: 5 }] },
  ] };
  const rows = await page.evaluate((r) => PLAN_CHANNEL.preview(r), reply);
  expect(rows.map((x) => x.id)).toEqual(['plan0', 'plan2']); // the 80-minute plan is refused
  const before = await page.evaluate(() => state.plans.length);
  const done = await page.evaluate((r) => PLAN_CHANNEL.apply(r, ['plan0']), reply);
  const added = await page.evaluate(() => state.plans[state.plans.length - 1]);
  expect(added.name).toBe('Calm Morning');
  expect(added.steps).toEqual([{ exId: 'box-breathing', varId: 'box-4', min: 4 }, { exId: 'sitting-meditation', varId: null, min: 6 }]);
  expect(await page.evaluate(() => state.plans.length)).toBe(before + 1);
  await page.evaluate((d) => PLAN_CHANNEL.undo(d), done.undo);
  expect(await page.evaluate(() => state.plans.length)).toBe(before);
});

test('a practice that names a movement shows the shared gold figure, switches figure on tap, and stops when closed', async ({ page }) => {
  // a stand-in for figure.js (the real one is GymTracker's, served from the maker's origin)
  await page.route('**/GymTracker315/figure.js', (r) => r.fulfill({ contentType: 'text/javascript',
    body: 'window.figure={motions:["down-dog"],mount(el,o){el.innerHTML="<svg data-m=\\""+o.motion+"-"+o.figure+"\\"></svg>";return{destroy(){el.innerHTML=""}}}}' }));
  await page.reload();
  await page.click('.tab[data-tab="library"]');
  await page.fill('#search', 'sun salutation');
  const card = page.locator('.exercise', { hasText: 'Gentle Sun Salutation' });
  await card.locator('.exercise-header').click();
  const fig = card.locator('.ex-figure');
  await expect(fig.locator('svg')).toHaveAttribute('data-m', 'down-dog-f');
  await fig.click();
  await expect(fig.locator('svg')).toHaveAttribute('data-m', 'down-dog-m');
  await card.locator('.exercise-header').click();
  await expect(fig.locator('svg')).toHaveCount(0);
});

test('a seat sheet shows the shared figure sitting in that seat', async ({ page }) => {
  await page.route('**/GymTracker315/figure.js', (r) => r.fulfill({ contentType: 'text/javascript',
    body: 'window.figure={motions:["seat"],mount(el,o){el.innerHTML="<svg data-m=\\""+o.motion+"-"+Object.keys(o.opts).join("")+"\\"></svg>";return{destroy(){el.innerHTML=""}}}}' }));
  await page.reload();
  await page.click('.tab[data-tab="library"]');
  await page.click('#lib-mode [data-m="seats"]');
  await page.click('.seat-card[onclick*="\'full-lotus\'"]');
  await expect(page.locator('#seat-ov .ex-figure svg')).toHaveAttribute('data-m', 'seat-lotus');
});

test('every practice has a figure: a movement not made yet falls back to its stand-in, and option values pass through', async ({ page }) => {
  expect(await page.evaluate(() => exercises.every((ex) => motionOk(ex.motion)))).toBe(true);
  const stub = (motions) => 'window.figure={motions:' + JSON.stringify(motions) + ',mount(el,o){el.innerHTML="<svg data-m=\\""+o.motion+"-"+JSON.stringify(o.opts).replace(/\\W/g,"")+"\\"></svg>";return{destroy(){el.innerHTML=""}}}}';
  await page.route('**/GymTracker315/figure.js', (r) => r.fulfill({ contentType: 'text/javascript', body: stub(['seat', 'taichi']) }));
  await page.reload();
  // hand on heart asks for "mudra:kind=heart|seat": no mudra yet, so the seated stand-in shows
  await page.evaluate(() => openRecipe('hand-on-heart'));
  await expect(page.locator('#rc-ov .ex-figure svg')).toHaveAttribute('data-m', 'seat-');
  expect(await page.evaluate(() => pickMotion({ motions: ['mudra', 'seat'] }, 'mudra:kind=heart|seat'))).toEqual({ name: 'mudra', opts: { kind: 'heart' } });
  expect(await page.evaluate(() => pickMotion({ motions: ['taichi'] }, 'taichi:form=cloud,slow'))).toEqual({ name: 'taichi', opts: { form: 'cloud', slow: 1 } });
  expect(await page.evaluate(() => pickMotion({ motions: [] }, 'mudra|seat'))).toBe(null);
  expect(await page.evaluate(() => [motionOk('seat"><b'), motionOk('a|b|c|d'), motionOk('seat:lotus')])).toEqual([false, false, true]);
});

/* ---------- study: read ticks and Listen (speech stubbed: each utterance ends at once) ---------- */
test('Listen speaks the unread glossary terms and marks each one read when heard', async ({ page }) => {
  await page.evaluate(() => {
    window.__said = [];
    window.speechSynthesis.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 5); };
    window.speechSynthesis.cancel = () => {};
  });
  await page.click('#gloss-btn');
  await page.locator('.gloss-entry .read-tick').first().click();
  await expect(page.locator('.gloss-entry .read-tick').first()).toHaveClass(/on/);
  await page.selectOption('#study-what', 'g');
  const n = await page.evaluate(() => glossary.length);
  await expect(page.locator('#study-listen')).toContainText(String(n - 1));
  await page.click('#study-listen');
  await expect(page.locator('#pod-bar')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.keys(state.studyRead).filter((k) => k.startsWith('g:')).length)).toBeGreaterThanOrEqual(4);
  await expect(page.locator('#pod-bar .pod-n')).toContainText(String(n - 1));
  await page.click('#pod-stop');
  await expect(page.locator('#pod-bar')).toHaveCount(0);
  expect(await page.evaluate(() => __said.join(' '))).not.toContain('<');
});
test('a practice sheet can be marked read', async ({ page }) => {
  await page.evaluate(() => openRecipe(exercises[0].id));
  await page.click('#rc-ov .read-tick');
  expect(await page.evaluate(() => !!state.studyRead['p:' + exercises[0].id])).toBe(true);
});
