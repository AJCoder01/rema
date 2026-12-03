import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright';

let app, origin, browser;
before(async () => {
  app = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', REMA_DB_PATH: ':memory:', REMA_PUBLIC_ORIGIN: '' },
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
  browser = await chromium.launch({
    channel: process.env.REMA_BROWSER_CHANNEL || (installedChrome ? 'chrome' : undefined),
  });
});
after(async () => {
  await browser?.close();
  app?.kill();
});

async function visit(t, width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 850 } });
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
  await page.getByRole('heading', { name: 'Your daybook.' }).waitFor();
  return page;
}
const button = (page, name) => page.getByRole('button', { name, exact: true });
const link = (page, name) => page.getByRole('link', { name, exact: true });
const field = (page, name) => page.locator('input[name="' + name + '"]');
async function state(page) {
  return (await page.request.get(origin + '/api/state')).json();
}

test('a dinner preview, final bill and later correction persist across reload', async (t) => {
  const page = await visit(t);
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
});

test('a phone shopper reads a label locally, confirms a swap and logs only the eaten portion', async (t) => {
  const page = await visit(t, 390);
  await link(page, 'Pantry').click();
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
  assert.equal((await state(page)).nutritionToday.knownProteinG, 16.8);
  await button(page, 'Log portion').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const next = await state(page);
  assert.equal(next.nutritionToday.knownProteinG, 22.8);
  assert.equal(next.summary.groceryLeftPaise, 265200);
  assert.equal(next.pantry[0].quantityG, 350);
});

test('compare protein outcomes, save one cart, download it and record a weighed purchase', async (t) => {
  const page = await visit(t);
  await link(page, 'Pantry').click();
  const options = page.locator('.protein-shop');
  await options.getByLabel('Product and brand').selectOption({ label: 'Plain curd · House label' });
  await options.getByLabel('Label protein per 100 g').fill('4');
  await options.getByLabel('Protein to buy (g)').fill('30');
  await button(options, 'Compare options').click();
  await button(options, 'Use this list').last().click();
  await button(page, 'Build cart at Grove Provisions').click();
  await button(page, 'Save cart').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Download list').click(),
  ]);
  assert.match(download.suggestedFilename(), /\.txt$/);
  await page.reload();
  await button(page, 'Record purchase').click();
  await field(page, 'amount').fill('301');
  await page.getByRole('dialog').getByLabel('Plain curd').selectOption('new');
  await button(page, 'Save final bill').click();
  await button(page, 'Edit Grove Provisions').waitFor();
  const current = await state(page);
  assert.equal(current.basket.cart, null);
  assert.equal(current.pantry.at(-1).quantityG, 800);
  assert.equal(current.expenses[0].amountPaise, 30100);
});

test('start a clean plan, go back during review, persist, export and erase', async (t) => {
  const page = await visit(t, 375);
  await button(page, 'Start my plan').click();
  await field(page, 'opening').fill('5500');
  await field(page, 'grocery').fill('1800');
  await button(page, 'Review my plan').click();
  await button(page, 'Go back').click();
  assert.equal(await field(page, 'opening').inputValue(), '5500');
  await button(page, 'Review my plan').click();
  await button(page, 'Start personal plan').click();
  await page.getByText('My plan', { exact: true }).waitFor();
  await page.reload();
  assert.equal((await state(page)).summary.availablePaise, 370000);
  assert.equal((await state(page)).basket.stores.length, 0);
  await page.locator('header').getByRole('button', { name: 'Workspace settings' }).click();
  await button(page, 'Your data').click();
  await Promise.all([page.waitForEvent('download'), button(page, 'Download my data').click()]);
  await button(page, 'Erase this workspace').click();
  await button(page, 'Erase workspace').click();
  await button(page, 'Start my plan').waitFor();
  assert.equal((await state(page)).mode, 'demo');
});

test('a stale edit cannot overwrite a newer bill from another tab', async (t) => {
  const page = await visit(t);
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
  await button(page, 'Start my plan').click();
  await field(page, 'opening').fill('1000');
  await field(page, 'grocery').fill('300');
  await button(page, 'Review my plan').click();
  await button(page, 'Start personal plan').click();
  await page.getByText('My plan', { exact: true }).waitFor();
  await link(page, 'Basket').click();
  await button(page, 'Add item').click();
  await field(page, 'name').fill('Oats');
  await field(page, 'quantity').fill('700');
  await button(page, 'Save item').click();
  await button(page, 'Add store').click();
  await field(page, 'name').fill('Test grocer');
  await field(page, 'fee').fill('15');
  await field(page, 'host').fill('example.myshopify.com');
  await button(page, 'Save store').click();
  await button(page, 'Add pack price for Oats at Test grocer').click();
  await field(page, 'brand').fill('Plain');
  await field(page, 'size').fill('400');
  await field(page, 'price').fill('80');
  await field(page, 'stock').fill('3');
  await field(page, 'variant').fill('123456');
  await button(page, 'Save pack price').click();
  await button(page, 'Build cart at Test grocer').click();
  await button(page, 'Save cart').click();
  await button(page, 'Review at store').click();
  const handoff = link(page, 'Open store');
  assert.equal(await handoff.getAttribute('href'), 'https://example.myshopify.com/cart/123456:2?storefront=true');
  const current = await state(page);
  assert.equal(current.basket.cart.totalPaise, 17500);
  assert.equal(current.expenses.length, 0);
});

test('every main screen fits narrow phones and desktop widths', async (t) => {
  const page = await visit(t);
  for (const [name, heading] of [
    ['Daybook', 'Your daybook.'],
    ['Outings', 'Outings.'],
    ['Pantry', /Pantry/i],
    ['Basket', 'Shopping basket.'],
    ['Activity', 'Activity.'],
  ]) {
    await link(page, name).click();
    await page.getByRole('heading', { level: 1, name: heading }).waitFor();
    for (const width of [320, 375, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        name + ' at ' + width + 'px',
      );
    }
  }
});
