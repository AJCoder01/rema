import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  assert.ok(origin, 'The production server should start');
  const installedChrome = existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  const engine = process.env.REMA_BROWSER || 'chromium';
  assert.ok(['chromium', 'firefox', 'webkit'].includes(engine), 'Choose chromium, firefox or webkit');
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
  const context = await browser.newContext({ viewport: { width, height: 850 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (request.url().startsWith('http') && !request.url().startsWith(origin + '/'))
      errors.push('Unexpected off-site request');
  });
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(origin);
  await page.getByRole('heading', { name: 'Start your daybook.' }).waitFor();
  return page;
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const link = (page, name) => page.getByRole('link', { name, exact: true });
const field = (page, name) => page.locator('input[name="' + name + '"]');
async function state(page) {
  return (await page.request.get(origin + '/api/state')).json();
}

async function start(page, { opening = '4100', grocery = '', locality = '' } = {}) {
  await field(page, 'opening').fill(opening);
  await field(page, 'endDate').fill((await state(page)).today);
  if (grocery) await field(page, 'grocery').fill(grocery);
  if (locality) {
    await page.getByText('Plan name, locality and protein goal').click();
    await field(page, 'locality').fill(locality);
  }
  await button(page, 'Review my plan').click();
  await button(page, 'Start my plan').click();
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
}

async function addQuote(page, { item, quantity, store, size, price, brand, merchant = false }) {
  await link(page, 'Basket').click();
  await button(page, 'Add item').click();
  await field(page, 'name').fill(item);
  await field(page, 'quantity').fill(quantity);
  await button(page, 'Save item').click();
  await button(page, 'Add store').click();
  await field(page, 'name').fill(store);
  await field(page, 'fee').fill('15');
  if (merchant) await field(page, 'host').fill('example.myshopify.com');
  await button(page, 'Save store').click();
  await button(page, 'Add pack price for ' + item + ' at ' + store).click();
  await field(page, 'brand').fill(brand);
  await field(page, 'size').fill(size);
  await field(page, 'price').fill(price);
  await field(page, 'stock').fill('3');
  if (merchant) await field(page, 'variant').fill('123456');
  await button(page, 'Save pack price').click();
  await button(page, 'Build cart at ' + store).waitFor();
}

async function fits(page, screen) {
  for (const width of [320, 375, 414, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
      screen + ' at ' + width + 'px',
    );
  }
}

test('a dinner preview, final bill and later correction persist across reload', async (t) => {
  const page = await visit(t);
  await start(page);
  await link(page, 'Check an outing').click();
  await field(page, 'venue').fill('Friday supper');
  await field(page, 'food').fill('5000');
  await field(page, 'travel').fill('100');
  await page.getByText('I’d look for a lower-cost option.').waitFor();
  assert.equal((await state(page)).summary.availablePaise, 410000);
  await field(page, 'food').fill('500');
  await page.getByText('Yes, this fits your plan.').waitFor();
  await button(page, 'Plan this outing').click();
  const row = page.locator('article').filter({ hasText: 'Friday supper' });
  await button(row, 'Record cost').waitFor();
  await fits(page, 'Planned outing');
  await button(row, 'Record cost').click();
  await field(page, 'paid').fill('687.50');
  await button(page, 'Record actual cost').click();
  await page.getByText(/Actual cost recorded/).waitFor();
  assert.equal((await state(page)).summary.availablePaise, 341250);
  await link(page, 'Activity').click();
  await button(page, 'Edit Friday supper').click();
  await field(page, 'amount').fill('680');
  await button(page, 'Save expense').click();
  await page.getByText(/Expense recorded/).waitFor();
  await page.reload();
  await button(page, 'Edit Friday supper').waitFor();
  assert.equal((await state(page)).summary.availablePaise, 342000);
  await fits(page, 'Recorded spending');
});

test('a phone shopper reads a label locally, confirms a swap and logs only the eaten portion', async (t) => {
  const page = await visit(t, 390);
  await start(page, { opening: '5000', grocery: '2700' });
  await link(page, 'Add a pantry item').click();
  await field(page, 'name').fill('Greek yogurt');
  await field(page, 'quantityG').fill('400');
  await field(page, 'servingG').fill('150');
  await field(page, 'protein').fill('8');
  await button(page.getByRole('dialog'), 'Add item').click();
  await button(page, 'Swap Greek yogurt').click();
  await field(page, 'name').fill('Regular yogurt');
  await field(page, 'quantityG').fill('500');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1100;
    canvas.height = 380;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1100, 380);
    ctx.fillStyle = 'black';
    ctx.font = '56px Arial';
    ctx.fillText('Nutrition per 100 g', 60, 95);
    ctx.fillText('Serving size 150 g', 60, 185);
    ctx.fillText('Protein 4 g', 60, 275);
    return canvas.toDataURL().split(',')[1];
  });
  await page
    .getByLabel('Nutrition label photo')
    .setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  await button(page, 'Use these figures').click({ timeout: 35000 });
  assert.equal(await field(page, 'protein').inputValue(), '4');
  await page.getByText(/6 g less/).waitFor();
  await page.getByRole('checkbox', { name: /Also record a grocery purchase/ }).check();
  await field(page, 'amount').fill('48');
  await button(page, 'Confirm swap').click();
  await button(page, 'Log portion of Regular yogurt').click();
  assert.equal((await state(page)).nutritionToday.knownProteinG, 0);
  await button(page, 'Log portion').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const next = await state(page);
  assert.equal(next.nutritionToday.knownProteinG, 6);
  assert.equal(next.summary.groceryLeftPaise, 265200);
  assert.equal(next.pantry[0].quantityG, 350);
  await fits(page, 'Pantry with stock and a logged portion');
});

test('compare protein outcomes, save one cart, download it and record a weighed purchase', async (t) => {
  const page = await visit(t);
  await start(page, { grocery: '75', locality: 'West' });
  await addQuote(page, {
    item: 'Plain curd',
    quantity: '400',
    store: 'Local dairy',
    size: '400',
    price: '36',
    brand: 'House label',
  });
  await link(page.getByRole('navigation'), 'Pantry').click();
  const options = page.locator('.protein-shop');
  await options.getByLabel('Product and brand').selectOption({ label: 'Plain curd · House label' });
  await options.getByLabel('Label protein per 100 g').fill('4');
  await options.getByLabel('Protein to buy (g)').fill('30');
  await button(options, 'Compare options').click();
  await button(options, 'Use this list').last().click();
  await button(page, 'Build cart at Local dairy').click();
  await button(page, 'Save cart').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download list').click(),
  ]);
  assert.match(download.suggestedFilename(), /\.txt$/);
  const receipt = await readFile(await download.path(), 'utf8');
  assert.match(receipt, /Your recorded prices/);
  assert.match(receipt, /2 × 400 g/);
  assert.match(receipt, /Estimated total ₹87/);
  await page.reload();
  await button(page, 'Record purchase').waitFor();
  await fits(page, 'Saved grocery cart');
  await button(page, 'Record purchase').click();
  await field(page, 'amount').fill('90');
  await page.getByRole('dialog').getByLabel('Plain curd').selectOption('new');
  await button(page, 'Save final bill').click();
  await button(page, 'Edit Local dairy').waitFor();
  const current = await state(page);
  assert.equal(current.basket.cart, null);
  assert.equal(current.pantry.at(-1).quantityG, 800);
  assert.equal(current.expenses[0].amountPaise, 9000);
});

test('start a clean plan, go back during review, persist, export and erase', async (t) => {
  const page = await visit(t, 375);
  const initial = await state(page);
  assert.equal(initial.mode, 'setup');
  for (const name of ['opening', 'endDate', 'grocery', 'bills', 'reserve', 'name', 'locality', 'protein'])
    assert.equal(await field(page, name).inputValue(), '');
  await field(page, 'opening').fill('5500');
  await field(page, 'endDate').fill(initial.today);
  await field(page, 'grocery').fill('1800');
  await button(page, 'Review my plan').click();
  await button(page, 'Go back').click();
  assert.equal(await field(page, 'opening').inputValue(), '5500');
  await button(page, 'Review my plan').click();
  await button(page, 'Start my plan').click();
  await page.getByText('My plan', { exact: true }).waitFor();
  await page.reload();
  assert.equal((await state(page)).summary.availablePaise, 370000);
  assert.equal((await state(page)).basket.stores.length, 0);
  await page.locator('header').getByRole('button', { name: 'Workspace settings' }).click();
  await button(page, 'Your data').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download my data').click(),
  ]);
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.deepEqual(exported, await state(page));
  assert.equal(exported.plan.locality, '');
  assert.equal(exported.plan.proteinGoalG, null);
  assert.deepEqual(exported.expenses, []);
  assert.deepEqual(exported.pantry, []);
  assert.deepEqual(exported.outings, []);
  await button(page, 'Erase this workspace').click();
  await button(page, 'Erase workspace').click();
  await button(page, 'Review my plan').waitFor();
  await page.reload();
  assert.equal(await field(page, 'opening').inputValue(), '');
  const erased = await state(page);
  assert.equal(erased.mode, 'setup');
  assert.notEqual(erased.workspaceId, initial.workspaceId);
  assert.equal(erased.hasPreviousData, false);
});

test('a stale edit cannot overwrite a newer bill from another tab', async (t) => {
  const page = await visit(t);
  await start(page);
  await button(page, 'Add expense').click();
  await field(page, 'title').fill('Phone bill');
  await field(page, 'amount').fill('499');
  await page.locator('select[name="category"]').selectOption('bills');
  await button(page, 'Save expense').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await link(page, 'Activity').click();
  const second = await page.context().newPage();
  await second.goto(origin + '/#/activity');
  await button(page, 'Edit Phone bill').click();
  await button(second, 'Edit Phone bill').click();
  await field(second, 'amount').fill('455');
  await button(second, 'Save expense').click();
  await second.getByText(/Expense recorded/).waitFor();
  await field(page, 'amount').fill('999');
  await button(page, 'Save expense').click();
  await page.getByText(/Your daybook changed/).waitFor();
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal((await state(page)).expenses.find((e) => e.title === 'Phone bill').amountPaise, 45500);
});

test('a personal shopper enters a store quote and reviews the exact merchant cart link', async (t) => {
  const page = await visit(t, 390);
  await start(page, { opening: '1000', grocery: '300' });
  await link(page, 'Basket').click();
  await link(page, 'Set your grocery locality').click();
  await field(page, 'locality').fill('North');
  await button(page, 'Save changes').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(new URL(page.url()).hash, '#/basket');
  await addQuote(page, {
    item: 'Oats',
    quantity: '700',
    store: 'Test grocer',
    size: '400',
    price: '80',
    brand: 'Plain',
    merchant: true,
  });
  await button(page, 'Build cart at Test grocer').click();
  await button(page, 'Save cart').click();
  await button(page, 'Review at store').click();
  const handoff = link(page, 'Open store');
  assert.equal(
    await handoff.getAttribute('href'),
    'https://example.myshopify.com/cart/123456:2?storefront=true',
  );
  const current = await state(page);
  assert.equal(current.basket.cart.totalPaise, 17500);
  assert.equal(current.expenses.length, 0);
});

test('the still portrait fits phones, tablets and desktops without downloading 3D in reduced motion', async (t) => {
  const page = await visit(t, 1280, { reducedMotion: 'reduce' });
  await page.getByRole('heading', { level: 1, name: /Can I afford/ }).waitFor();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [834, 1194],
    [1024, 1366],
    [1366, 768],
    [1440, 980],
  ]) {
    await page.setViewportSize({ width, height });
    const image = page.locator('.portrait img');
    await page.waitForFunction(
      (mobile) =>
        document
          .querySelector('.portrait img')
          ?.currentSrc.endsWith(mobile ? 'david-mobile.webp' : 'david.webp'),
      width <= 820 || width <= height * 1.1,
    );
    await image.evaluate(async (el) => {
      await document.fonts.ready;
      await el.decode();
    });
    const box = await image.boundingBox();
    assert.ok(
      box && box.width >= width - 1 && box.height > 210,
      'Portrait at ' + width + ' ' + JSON.stringify(box),
    );
    if (width <= 820 || width <= height * 1.1) {
      const actions = await page.locator('.cover-actions').boundingBox();
      assert.ok(box.y >= actions.y + actions.height - 1, 'Portrait clears the buttons at ' + width);
    }
    assert.equal(await page.locator('.portrait canvas').evaluate((el) => getComputedStyle(el).opacity), '0');
  }
  const assets = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname),
  );
  assert.ok(!assets.some((url) => url.endsWith('.glb') || url.includes('/scene-')));
});

test('the WebGL lens follows the pointer and releases the scene when motion is disabled', async (t) => {
  const page = await visit(t, 1100, { reducedMotion: 'no-preference' });
  const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  if (!webgl && !process.env.REMA_REQUIRE_WEBGL) return t.skip('This browser has no WebGL 2 context');
  const canvas = page.locator('.portrait canvas[data-ready]');
  await canvas.waitFor();
  // Sample the same rectangle after the introductory movement has stopped.
  const capture = () => page.screenshot({ clip: { x: 640, y: 165, width: 430, height: 440 } });
  let before = await capture();
  await page.waitForFunction(() => !document.querySelector('.watch').style.transform);
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.waitForTimeout(220);
    const next = await capture();
    if (next.equals(before)) break;
    before = next;
  }
  assert.ok((await capture()).equals(before), 'The idle scene should settle');
  await page.mouse.move(985, 515);
  await page.waitForTimeout(650);
  assert.ok(!(await capture()).equals(before), 'Moving the lens changes the rendered marble');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await canvas.waitFor({ state: 'detached' });
  await page.locator('.portrait img').evaluate((el) => el.decode());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await canvas.waitFor();
});

test('leaving during a model download cancels the request and a fresh visit can render', async (t) => {
  const page = await visit(t, 1100, { reducedMotion: 'reduce' });
  const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  if (!webgl && !process.env.REMA_REQUIRE_WEBGL) return t.skip('This browser has no WebGL 2 context');
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/david.glb',
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  const pending = page.waitForRequest('**/david.glb');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const request = await pending;
  const cancelled = page.waitForEvent('requestfailed', (r) => r === request);
  try {
    await page.goto('about:blank');
  } finally {
    release();
  }
  await cancelled;
  await page.goto(origin);
  await page.locator('.portrait canvas[data-ready]').waitFor();
});

test('a failed shader leaves the decoded still visible', async (t) => {
  const page = await visit(t, 1100, { reducedMotion: 'no-preference' });
  const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  if (!webgl && !process.env.REMA_REQUIRE_WEBGL) return t.skip('This browser has no WebGL 2 context');
  await page.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (shader, source) {
      if (!document.body.dataset.brokenShader) {
        document.body.dataset.brokenShader = 'yes';
        return original.call(this, shader, 'invalid shader');
      }
      return original.call(this, shader, source);
    };
  });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.brokenShader === 'yes');
  await page.locator('.portrait img').evaluate((el) => el.decode());
  assert.equal(await page.locator('.portrait canvas').evaluate((el) => getComputedStyle(el).opacity), '0');
  await link(page, 'Get started').click();
  await page.waitForFunction(() => document.activeElement?.id === 'setup-title');
});

test('the cover remains usable when WebGL is unavailable', async (t) => {
  const page = await visit(t);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl2') {
        document.body.dataset.triedWebgl = 'yes';
        return null;
      }
      return original.call(this, type, ...args);
    };
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.triedWebgl === 'yes');
  await page.locator('.portrait img').evaluate((el) => el.decode());
  assert.equal(await page.locator('.portrait canvas').getAttribute('data-ready'), null);
  await link(page, 'Get started').click();
  await start(page);
});

test('the walkthrough supports seeking, keyboard dismissal and unchanged records', async (t) => {
  const page = await visit(t);
  const initial = await state(page);
  const watch = button(page, 'Watch the walkthrough');
  await watch.press('Enter');
  const video = page.getByRole('dialog').locator('video');
  const url = await video.evaluate((el) => el.src);
  const head = await page.request.head(url);
  assert.equal(head.status(), 200);
  assert.equal(head.headers()['content-type'], 'video/mp4');
  assert.equal(head.headers()['accept-ranges'], 'bytes');
  const length = Number(head.headers()['content-length']);
  assert.ok(length > 100);
  for (const [range, start, end] of [
    ['0-31', 0, 31],
    ['-12', length - 12, length - 1],
    [length - 8 + '-', length - 8, length - 1],
    ['1-' + length, 1, length - 1],
  ]) {
    const res = await page.request.get(url, { headers: { Range: 'bytes=' + range } });
    assert.equal(res.status(), 206);
    assert.equal(res.headers()['content-range'], 'bytes ' + start + '-' + end + '/' + length);
    assert.equal((await res.body()).length, end - start + 1);
  }
  const invalid = await page.request.get(url, { headers: { Range: 'bytes=' + length + '-' } });
  assert.equal(invalid.status(), 416);
  assert.equal(invalid.headers()['content-range'], 'bytes */' + length);
  if (await video.evaluate((el) => el.canPlayType('video/mp4; codecs="avc1.640028"'))) {
    await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
    await video.evaluate((el) => {
      el.pause();
      el.currentTime = el.duration / 2;
    });
    await page.waitForFunction(() => {
      const el = document.querySelector('video');
      return !el.seeking && el.currentTime > 0 && el.readyState >= 2;
    });
  }
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.ok(await watch.evaluate((el) => el === document.activeElement));
  assert.deepEqual(await state(page), initial);
});

test('Back closes the walkthrough and focuses the requested section', async (t) => {
  const page = await visit(t);
  await link(page, 'How it works').click();
  await link(page, 'Back to top').click();
  await button(page, 'Watch the walkthrough').click();
  await page.getByRole('dialog').waitFor();
  await page.goBack();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.waitForFunction(() => location.hash === '#guide' && document.activeElement?.id === 'guide');
  const box = await page.locator('#guide').boundingBox();
  const header = await page.locator('header').boundingBox();
  assert.ok(box.y >= header.height && box.y + box.height <= 850);
});

test('cover links, guide and keyboard setup work without adding records', async (t) => {
  const page = await visit(t, 375);
  const initial = await state(page);
  await button(page, 'Open menu').press('Enter');
  await link(page, 'How it works').press('Escape');
  assert.ok(await button(page, 'Open menu').evaluate((el) => el === document.activeElement));
  await button(page, 'Open menu').click();
  await link(page, 'How it works').click();
  await page.getByText('Check a night out', { exact: false }).and(page.locator('summary')).press('Enter');
  await page.getByText(/Try the cost of food and travel/).waitFor();
  await button(page, 'Open menu').click();
  await link(page, 'Your data').click();
  assert.equal(new URL(page.url()).hash, '#privacy');
  await link(page, 'Go to my plan').press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'setup-title');
  await page.keyboard.press('Tab');
  assert.ok(await field(page, 'opening').evaluate((el) => el === document.activeElement));
  await field(page, 'opening').fill('123.45');
  await link(page, 'Back to top').click();
  await link(page, 'Start my daybook').click();
  assert.equal(await field(page, 'opening').inputValue(), '123.45');
  assert.deepEqual(await state(page), initial);
  await start(page);
  assert.equal(new URL(page.url()).hash, '#/today');
  await page.reload();
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
  assert.equal(await page.locator('.cover').count(), 0);
});

test('the phone menu fits landscape and reverse keyboard focus clears the sticky header', async (t) => {
  const page = await visit(t, 390);
  for (const [width, height] of [
    [390, 844],
    [640, 280],
  ]) {
    await page.setViewportSize({ width, height });
    await button(page, 'Open menu').click();
    const nav = page.getByRole('navigation', { name: 'About Rema' });
    const box = await nav.boundingBox();
    assert.ok(box.x === 0 && box.width === width && box.y + box.height <= height, 'Menu at ' + width);
    await link(nav, 'Your data').click();
    assert.equal(await button(page, 'Open menu').getAttribute('aria-expanded'), 'false');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await link(page, 'Get started').click();
  await page.waitForFunction(() => document.activeElement?.id === 'setup-title');
  await field(page, 'opening').focus();
  const watch = button(page, 'Watch the walkthrough');
  const reverseTab =
    process.platform === 'darwin' && browser.browserType().name() === 'webkit'
      ? 'Alt+Shift+Tab'
      : 'Shift+Tab';
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press(reverseTab);
    const active = page.locator(':focus');
    const name = await active.evaluate((el) => el.textContent.trim());
    assert.match(
      name,
      [/Plan the next shop/, /Check a night out/, /Set a daily budget/, /Watch the walkthrough/][i],
    );
    const box = await active.boundingBox();
    const header = await page.locator('header').boundingBox();
    assert.ok(
      box && box.y >= header.y + header.height,
      'Focus should clear the header at step ' + (i + 1) + ' (y=' + box?.y + ')',
    );
  }
  assert.ok(await watch.evaluate((el) => el === document.activeElement));
});

test('the cover is accessible from an active plan without exposing setup or changing records', async (t) => {
  const page = await visit(t, 390);
  await start(page);
  const before = await state(page);
  await link(page.locator('header'), 'About Rema').click();
  await page.getByRole('heading', { name: /Can I afford/, level: 1 }).waitFor();
  assert.equal(await page.locator('form').count(), 0);
  await button(page, 'Open menu').click();
  await link(page, 'How it works').click();
  await page.waitForFunction(() => document.activeElement?.id === '/about?section=guide');
  await button(page, 'Open menu').click();
  await link(page, 'Your data').click();
  await page.reload();
  await page.waitForFunction(() => document.activeElement?.id === '/about?section=privacy');
  await link(page, 'Back to top').click();
  await page.waitForFunction(() => location.hash === '#/about' && scrollY === 0);
  await link(page, 'Back to top').click();
  await page.waitForFunction(() => scrollY === 0);
  await page.goto(origin);
  await link(page, 'Open daybook').click();
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
  assert.deepEqual(await state(page), before);
});

test('Back after setup returns to the active daybook with mobile navigation in focus order', async (t) => {
  const page = await visit(t, 375);
  await button(page, 'Open menu').click();
  await link(page, 'Your data').click();
  await link(page, 'Go to my plan').click();
  await start(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.goBack();
  await page.waitForFunction(
    () =>
      location.hash === '#/today' && window.scrollY === 0 && document.activeElement?.id === 'main-content',
  );
  const nav = page.getByRole('navigation');
  const last = link(nav, 'Activity');
  const settings = button(page.locator('header'), 'Workspace settings');
  await last.focus();
  await page.keyboard.press('Tab');
  // macOS WebKit can reserve ordinary Tab for text fields. Option-Tab visits all controls.
  if (
    process.platform === 'darwin' &&
    browser.browserType().name() === 'webkit' &&
    (await page.evaluate(() => document.activeElement === document.body))
  ) {
    await last.focus();
    await page.keyboard.press('Alt+Tab');
  }
  assert.ok(await settings.evaluate((el) => el === document.activeElement));
  const a = await last.boundingBox();
  const b = await settings.boundingBox();
  assert.ok(b.y + b.height >= a.y && b.x >= a.x + a.width);
});

test('a bookmarked setup section opens after the workspace loads', async (t) => {
  const page = await visit(t, 320);
  await page.setViewportSize({ width: 320, height: 568 });
  for (const id of ['setup-title', 'guide', 'privacy']) {
    // Hold the API response until the document has finished resolving its initial fragment.
    let release;
    const ready = new Promise((resolve) => {
      release = resolve;
    });
    await page.route(
      '**/api/state',
      async (route) => {
        await ready;
        await route.continue();
      },
      { times: 1 },
    );
    await page.goto(origin + '/?bookmark=' + id + '#' + id);
    release();
    await page.waitForFunction((target) => document.activeElement?.id === target, id);
    const box = await page.locator('#' + id).boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 568, id);
  }
});

test('rupee balances keep their paise on the same line across screen sizes', async (t) => {
  for (const [opening, grocery, expected] of [
    ['25000.25', '4200', '₹20,800.25'],
    ['99999999.99', '', '₹9,99,99,999.99'],
  ]) {
    const page = await visit(t, 320);
    await field(page, 'opening').fill(opening);
    await field(page, 'endDate').fill((await state(page)).today);
    if (grocery) await field(page, 'grocery').fill(grocery);
    await button(page, 'Review my plan').click();
    for (const selector of ['.setup-summary > div:last-child dd', '.balance .budget-number']) {
      const amount = page.locator(selector);
      await amount.waitFor();
      assert.equal(await amount.textContent(), expected);
      for (const width of [320, 390, 751, 1024, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        assert.ok(
          await amount.evaluate((el) => {
            const text = document.createRange();
            text.selectNodeContents(el);
            return (
              text.getClientRects().length === 1 &&
              el.scrollWidth <= el.clientWidth &&
              el.getBoundingClientRect().right <= innerWidth
            );
          }),
          selector + ' ' + expected + ' at ' + width,
        );
      }
      if (selector.startsWith('.setup-summary')) await button(page, 'Start my plan').click();
    }
  }
});

test('every main screen fits narrow phones and desktop widths', async (t) => {
  const page = await visit(t);
  await fits(page, 'Setup');
  await start(page);
  for (const [name, heading] of [
    ['Daybook', 'Your daybook.'],
    ['Outings', 'Outings.'],
    ['Pantry', /Pantry/i],
    ['Basket', 'Shopping basket.'],
    ['Activity', 'Activity.'],
  ]) {
    await link(page, name).click();
    await page.getByRole('heading', { level: 1, name: heading }).waitFor();
    await fits(page, name);
  }
});

test('setup validates required fields, preserves a shortfall and works from the keyboard', async (t) => {
  const page = await visit(t, 320);
  await button(page, 'Review my plan').click();
  assert.equal(await field(page, 'opening').evaluate((input) => input.validity.valueMissing), true);
  await field(page, 'opening').fill('0');
  await field(page, 'endDate').fill((await state(page)).today);
  await field(page, 'bills').fill('10.05');
  await button(page, 'Review my plan').press('Enter');
  await page.getByText('Gap to cover').waitFor();
  await page.getByText('₹10.05', { exact: true }).last().waitFor();
  assert.equal(await page.locator(':focus').getAttribute('id'), 'setup-title');
  await fits(page, 'Review');
  await button(page, 'Go back').press('Enter');
  assert.ok(await button(page, 'Review my plan').evaluate((node) => node === document.activeElement));
  await button(page, 'Review my plan').press('Enter');
  await button(page, 'Start my plan').press('Enter');
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
  assert.equal((await state(page)).summary.shortfallPaise, 1005);
});

test('a lost setup response retries once without creating a second plan', async (t) => {
  const page = await visit(t);
  const ids = [];
  await page.route('**/api/actions/plan.start', async (route) => {
    ids.push(route.request().postDataJSON().requestId);
    if (ids.length === 1) {
      const saved = await route.fetch();
      assert.equal(saved.status(), 200);
      await route.abort();
    } else await route.continue();
  });
  await start(page);
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1]);
  assert.equal((await state(page)).version, 2);
});

test('a second setup tab cannot replace an active plan', async (t) => {
  const page = await visit(t);
  await field(page, 'opening').fill('1200');
  await field(page, 'endDate').fill((await state(page)).today);
  await button(page, 'Review my plan').click();
  const second = await page.context().newPage();
  await second.goto(origin);
  await start(second, { opening: '730.25' });
  await button(page, 'Start my plan').click();
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
  assert.equal((await state(page)).plan.openingPaise, 73025);
});

test('invalid dates and collapsed preferences cannot break or silently block setup', async (t) => {
  const page = await visit(t);
  await field(page, 'opening').fill('100');
  assert.equal(await field(page, 'endDate').getAttribute('max'), '9999-12-31');
  await field(page, 'endDate').fill((await state(page)).today);
  const preferences = page.getByText('Plan name, locality and protein goal');
  await preferences.click();
  await field(page, 'protein').fill('0');
  await preferences.click();
  await button(page, 'Review my plan').click();
  assert.ok(await field(page, 'protein').isVisible());
  await field(page, 'protein').fill('42.5');
  await button(page, 'Review my plan').click();
  await button(page, 'Start my plan').click();
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
  assert.equal((await state(page)).plan.proteinGoalG, 42.5);
});

test('a small phone opens a new plan at the top of the daybook, even from an old bookmark', async (t) => {
  const page = await visit(t, 320);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(origin + '/#/basket');
  await start(page);
  await page.waitForFunction(() => document.activeElement?.id === 'main-content');
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.equal(new URL(page.url()).hash, '#/today');
});

test('confirmed erasure clears the screen even when loading the next workspace fails', async (t) => {
  const page = await visit(t);
  await start(page);
  await page.locator('header').getByRole('button', { name: 'Workspace settings' }).click();
  await button(page, 'Your data').click();
  await button(page, 'Erase this workspace').click();
  await page.route('**/api/state', (route) => route.abort(), { times: 1 });
  await button(page, 'Erase workspace').click();
  await page.getByText(/erased. Reconnect/).waitFor();
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(await page.getByRole('navigation').count(), 0);
  await button(page, 'Try again').click();
  await button(page, 'Review my plan').waitFor();
  assert.equal((await state(page)).mode, 'setup');
});

test('previous edits can be downloaded before setup and replacement requires confirmation', async (t) => {
  const page = await visit(t, 375);
  const initial = await state(page);
  const previous = {
    workspaceId: initial.workspaceId,
    version: 2,
    mode: 'demo',
    expenses: [{ title: 'Previous entry', amountPaise: 100 }],
  };
  // Recreate an old record in this test's disposable database, then reopen it normally.
  const db = new DatabaseSync(databasePath);
  try {
    db.prepare(
      "UPDATE workspaces SET state_json = ? WHERE json_extract(state_json, '$.workspaceId') = ?",
    ).run(JSON.stringify(previous), initial.workspaceId);
  } finally {
    db.close();
  }
  await page.reload();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    link(page, 'Download previous records').click(),
  ]);
  assert.deepEqual(JSON.parse(await readFile(await download.path(), 'utf8')), previous);
  await field(page, 'opening').fill('500');
  await field(page, 'endDate').fill(initial.today);
  await button(page, 'Review my plan').click();
  await button(page, 'Start my plan').click();
  assert.equal((await state(page)).mode, 'setup');
  await page.getByRole('checkbox', { name: /Permanently replace/ }).check();
  await button(page, 'Start my plan').click();
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
  assert.deepEqual((await state(page)).expenses, []);
  assert.equal((await page.request.get(origin + '/api/previous-workspace')).status(), 404);
});

test('an outing without a venue never borrows the shopping locality', async (t) => {
  const page = await visit(t);
  await start(page, { locality: 'Market district' });
  await link(page, 'Check an outing').click();
  await field(page, 'food').fill('50');
  await page.getByText('Keep extra for each day or name this outing').click();
  await field(page, 'title').fill('Lunch');
  await button(page, 'Plan this outing').click();
  await button(page, 'Record cost').waitFor();
  assert.doesNotMatch(await page.locator('article').innerText(), /Market district/);
  await link(page, 'Daybook').click();
  await page.getByText('Lunch', { exact: true }).waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(), /Market district/);
  await fits(page, 'Daybook with a planned outing');
});
