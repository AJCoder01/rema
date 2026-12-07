import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

let app, origin, browser, dir, databasePath;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'rema-browser-'));
  databasePath = join(dir, 'test.sqlite');
  app = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', REMA_DB_PATH: databasePath, REMA_PUBLIC_ORIGIN: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  for await (const line of createInterface({ input: app.stdout })) {
    if (line.startsWith('Rema is ready at ')) {
      origin = line.split(' ').at(-1);
      break;
    }
  }
  assert.ok(origin, 'Production server should start');
  const installedChrome = existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  const engine = process.env.REMA_BROWSER || 'chromium';
  const channel = process.env.REMA_BROWSER_CHANNEL ?? (installedChrome ? 'chrome' : undefined);
  const browserType = { chromium, firefox, webkit }[engine];
  browser = await browserType.launch(engine === 'chromium' && channel ? { channel } : {});
});

after(async () => {
  await browser?.close();
  if (app && app.exitCode === null && app.signalCode === null) {
    const exited = once(app, 'exit');
    app.kill();
    await exited;
  }
  if (dir) await rm(dir, { recursive: true, force: true });
});

async function visit(t, width = 1280, options = {}) {
  const context = await browser.newContext({ viewport: { width, height: 860 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(9000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (request.url().startsWith('http') && !request.url().startsWith(origin + '/')) {
      errors.push('Unexpected off-site request: ' + request.url());
    }
  });
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(origin);
  await page.getByRole('heading', { name: /Start your plan/ }).waitFor();
  return page;
}

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const link = (scope, name) => scope.getByRole('link', { name, exact: true });
const field = (scope, name) => scope.locator('input[name="' + name + '"]');

async function state(page) {
  return (await page.request.get(origin + '/api/state')).json();
}

async function startPlan(page, { opening = '18000', reserve = '2000', rent = '' } = {}) {
  await field(page, 'opening').fill(opening);
  if (reserve) await field(page, 'reserve').fill(reserve);
  if (rent) {
    await button(page, 'Rent').click();
    await page.getByLabel('Bill 1 amount').fill(rent);
  }
  await button(page, 'Review my daily number').click();
  await button(page, 'Start my plan').click();
  await page.getByRole('heading', { level: 1, name: /Safe to spend today/ }).waitFor();
}

async function fits(page, screen) {
  for (const width of [320, 375, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
      `${screen} overflowed at ${width}px`,
    );
  }
}

test('landing hero simulator reacts live without mutating workspace state', async (t) => {
  const page = await visit(t, 1280, { reducedMotion: 'reduce' });
  const initial = await state(page);
  assert.equal(initial.mode, 'setup');
  await page.getByRole('heading', { level: 1, name: /Spend without guessing/ }).waitFor();
  await button(page, '₹120 Coffee').click();
  await page.getByText('Fits today’s safe limit').waitFor();
  await button(page, '₹4,200 Sneakers').click();
  await page.getByText('Adjusts tomorrow’s pace').waitFor();
  // Verify dark mode toggle updates document theme cleanly and persists
  await button(page, 'Switch to dark mode').click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await button(page, 'Switch to light mode').click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
  assert.deepEqual(await state(page), initial);
  // Ensure no demo/tech-stack text appears in the UI and mobile dial fits cleanly
  assert.equal(await page.getByText(/Local SQLite/i).count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDial = await page.locator('.prism-dial').boundingBox();
  assert.ok(mobileDial && mobileDial.width <= 245, 'Mobile dial should stay compact: ' + JSON.stringify(mobileDial));
  await fits(page, 'Landing cover');

  // Verify production website legal pages & security headers
  await page.getByRole('link', { name: 'Privacy Policy' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Privacy Policy' }).waitFor();
  await fits(page, 'Privacy Policy');
  await page.getByRole('link', { name: 'Terms of Use' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Terms of Use' }).waitFor();
  await page.getByRole('link', { name: 'Security' }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Security & Data' }).waitFor();

  const homeRes = await page.request.get(origin + '/');
  assert.equal(homeRes.headers()['x-frame-options'], 'DENY');
  assert.equal(homeRes.headers()['cross-origin-opener-policy'], 'same-origin');
  assert.equal(homeRes.headers()['cross-origin-resource-policy'], 'same-origin');
  assert.ok(homeRes.headers()['content-security-policy']?.includes("frame-ancestors 'none'"));
  const hiddenRes = await page.request.get(origin + '/.env');
  assert.equal(hiddenRes.status(), 404);
});

test('opening curtain reveals cleanly, skips under reduced motion, and dismisses on input', async (t) => {
  const page = await visit(t, 1280, { reducedMotion: 'no-preference' });
  await page.waitForFunction(() => !document.getElementById('opening'));
  assert.equal(await page.getByRole('heading', { level: 1, name: /Spend without guessing/ }).isVisible(), true);

  const reduced = await visit(t, 1280, { reducedMotion: 'reduce' });
  assert.equal(await reduced.locator('#opening').count(), 0);

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 }, reducedMotion: 'no-preference' });
  t.after(() => ctx.close());
  const p = await ctx.newPage();
  let release;
  const gate = new Promise((r) => {
    release = r;
  });
  await p.route(
    '**/api/state',
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  await p.goto(origin, { waitUntil: 'domcontentloaded' });
  await p.locator('#opening').waitFor();
  await p.keyboard.press('Tab');
  await p.waitForFunction(() => !document.getElementById('opening'));
  release();
  await p.getByRole('heading', { name: /Start your plan/ }).waitFor();
});

test('background music loads lazily, supports byte ranges, toggles, and handles failure retry', async (t) => {
  const page = await visit(t, 1280, { reducedMotion: 'reduce' });
  const fetchedEarly = await page.evaluate(() =>
    performance.getEntriesByType('resource').some((r) => r.name.includes('chopin-prelude.mp3')),
  );
  assert.equal(fetchedEarly, false);

  const head = await page.request.head(origin + '/chopin-prelude.mp3');
  assert.equal(head.status(), 200);
  assert.equal(head.headers()['content-type'], 'audio/mpeg');
  assert.equal(head.headers()['accept-ranges'], 'bytes');
  const len = Number(head.headers()['content-length']);
  assert.ok(len > 1000);
  const partial = await page.request.get(origin + '/chopin-prelude.mp3', { headers: { Range: 'bytes=0-31' } });
  assert.equal(partial.status(), 206);
  assert.equal((await partial.body()).length, 32);
  const badRange = await page.request.get(origin + '/chopin-prelude.mp3', {
    headers: { Range: `bytes=${len}-` },
  });
  assert.equal(badRange.status(), 416);

  const music = button(page, 'Background music');
  await music.click();
  await page.waitForFunction(() => {
    const val = document.querySelector('.music-button')?.getAttribute('data-playback');
    return val === 'playing' || val === 'blocked';
  });

  const broken = await visit(t, 1280, { reducedMotion: 'reduce' });
  await broken.route('**/chopin-prelude.mp3', (route) => route.abort());
  await button(broken, 'Background music').click();
  await broken.waitForFunction(
    () => document.querySelector('.music-button')?.getAttribute('data-playback') === 'failed',
  );
  assert.equal(await button(broken, 'Background music').getAttribute('aria-pressed'), 'false');
});

test('end-to-end journey: setup with bills, quick log, UPI SMS parse, split decision, bill pay, rollover, and erase', async (t) => {
  const page = await visit(t, 1280, { reducedMotion: 'reduce' });
  await startPlan(page, { opening: '25000', reserve: '3000', rent: '8000' });

  // 1) Quick 3-second log updates Safe-to-Spend immediately
  const before = await state(page);
  assert.equal(before.bills.length, 1);
  assert.equal(before.summary.protectedBillsPaise, 800_000);
  await page.getByRole('button', { name: /Chai \/ Coffee/ }).click();
  await page.getByText(/Logged Chai \/ Coffee/).waitFor();
  assert.equal((await state(page)).summary.spentTodayFlexiblePaise, 6_000);

  // 2) Auto-fill from pasted UPI SMS
  await button(page, 'Scan UPI / SMS').click();
  await page
    .getByLabel('Paste UPI / bank SMS')
    .fill('Rs.340 debited from A/c **4821 to VPA thirdwave@okicici. Avl Bal Rs 22,000');
  await button(page, 'Parse SMS').click();
  assert.equal(await field(page.getByRole('dialog'), 'amount').inputValue(), '340');
  await button(page.getByRole('dialog'), 'Save expense').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal((await state(page)).expenses.length, 2);

  // 3) Decide: group bill split ₹2,400 ÷ 4 = ₹600 share + hold + settle
  await link(page.getByRole('navigation'), 'Decide').click();
  await field(page, 'title').fill('Friday dinner');
  await field(page, 'totalCost').fill('2400');
  await button(page, '÷4').click();
  await page.getByText(/Your share ₹600/).waitFor();
  await button(page, 'Hold this money').click();
  await page.getByText(/Held ₹600/).waitFor();
  await button(page, 'Record actual').click();
  await field(page.getByRole('dialog'), 'paid').fill('650');
  await button(page.getByRole('dialog'), 'Save actual cost').click();
  await page.getByText(/Recorded final cost/).waitFor();

  // 4) Bills: mark Rent paid + start new payday cycle rollover
  await link(page.getByRole('navigation'), 'Bills').click();
  await button(page, 'Mark paid').click();
  await button(page.getByRole('dialog'), 'Confirm payment').click();
  await page.getByText(/Paid this cycle/).waitFor();
  await button(page, 'Start new cycle').click();
  await button(page.getByRole('dialog'), 'Archive & start new cycle').click();
  await page.getByText('1 archived').waitFor();
  assert.equal((await state(page)).cycles.length, 1);
  assert.equal((await state(page)).expenses.length, 0);
  assert.equal((await state(page)).bills[0].paidExpenseId, null);

  // 5) Export JSON & erase workspace
  await page.locator('header').getByRole('button', { name: 'Workspace settings' }).click();
  await button(page, 'Your data').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download JSON backup').click(),
  ]);
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(exported.cycles.length, 1);
  await button(page, 'Erase this workspace').click();
  await button(page, 'Erase workspace').click();
  await page.getByRole('heading', { name: /Start your plan/ }).waitFor();
});

test('on-device OCR reads a payment screenshot locally and pre-fills the expense form', async (t) => {
  const page = await visit(t, 390, { reducedMotion: 'reduce' });
  await startPlan(page, { opening: '12000', reserve: '0' });
  await button(page, 'Scan UPI / SMS').click();
  const pngBase64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 920;
    canvas.height = 340;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'black';
    ctx.font = 'bold 54px Arial';
    ctx.fillText('Paid Rs 480 to MTR Lalbagh', 40, 140);
    ctx.fillText('UPI Payment Successful', 40, 230);
    return canvas.toDataURL().split(',')[1];
  });
  await page
    .getByLabel('Payment screenshot photo')
    .setInputFiles({ name: 'upi.png', mimeType: 'image/png', buffer: Buffer.from(pngBase64, 'base64') });
  await page.getByText(/Filled ₹480/).waitFor({ timeout: 35000 });
  assert.equal(await field(page.getByRole('dialog'), 'amount').inputValue(), '480');
  await button(page.getByRole('dialog'), 'Save expense').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal((await state(page)).expenses[0].amountPaise, 48_000);
});

test('mobile views fit cleanly from 320px to 1440px with 44px touch targets and stale-edit protection', async (t) => {
  const page = await visit(t, 390, { reducedMotion: 'reduce' });
  await startPlan(page, { opening: '15000', reserve: '2000', rent: '5000' });
  await button(page, 'Log expense').click();
  await field(page.getByRole('dialog'), 'title').fill('Filter coffee');
  await field(page.getByRole('dialog'), 'amount').fill('180');
  await button(page.getByRole('dialog'), 'Save expense').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });

  for (const [label, heading] of [
    ['Daybook', /Safe to spend today/],
    ['Decide', /Can I afford this/],
    ['Bills', /Recurring bills/],
    ['Activity', /Activity/],
  ]) {
    await link(page.getByRole('navigation'), label).click();
    await page.getByRole('heading', { level: 1, name: heading }).waitFor();
    await fits(page, label);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const editBox = await button(page, 'Edit Filter coffee').boundingBox();
  assert.ok(editBox && editBox.width >= 44 && editBox.height >= 44, 'Edit target: ' + JSON.stringify(editBox));

  // Verify stale-edit concurrency protection across two tabs
  const second = await page.context().newPage();
  await second.goto(origin + '/#/activity');
  await button(page, 'Edit Filter coffee').click();
  await button(second, 'Edit Filter coffee').click();
  await field(second.getByRole('dialog'), 'amount').fill('200');
  await button(second.getByRole('dialog'), 'Save expense').click();
  await second.getByText(/Expense saved/).waitFor();
  await field(page.getByRole('dialog'), 'amount').fill('999');
  await button(page.getByRole('dialog'), 'Save expense').click();
  await page.getByText(/Your daybook changed/).waitFor();
  assert.equal((await state(page)).expenses[0].amountPaise, 20_000);
});
