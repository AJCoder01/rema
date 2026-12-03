import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createApi } from '../server/http.mjs';
import {
  applyAction,
  createWorkspace,
  currentDay,
  previewOuting,
  summarize,
  viewWorkspace,
} from '../server/planner.mjs';
import { proteinOptions } from '../server/basket.mjs';
import { openStore } from '../server/store.mjs';

const today = '2026-12-03';
const now = Date.parse(today + 'T12:00:00Z');
const plan = {
  name: 'Home',
  locality: 'Bengaluru',
  endDate: '2026-12-07',
  openingPaise: 100000,
  groceryPaise: 25000,
  billsPaise: 15000,
  reservePaise: 10000,
  proteinGoalG: 40,
};
function personal() {
  const state = createWorkspace(today);
  applyAction(state, 'plan.start', plan, today);
  return state;
}
const outing = { title: 'Dinner', venue: 'Cafe', date: today, foodPaise: 14000, travelPaise: 2000 };
const envelope = (version, payload) => ({ version, requestId: randomUUID(), payload });

test('personal setup removes every sample record and counts Indian calendar days inclusively', () => {
  const state = personal();
  assert.deepEqual(
    [state.expenses, state.pantry, state.outings, state.consumption, state.basket.stores, state.basket.items],
    [[], [], [], [], [], []],
  );
  assert.equal(summarize(state, today).daysLeft, 5);
  assert.equal(summarize(state, plan.endDate).daysLeft, 1);
  assert.equal(summarize(state, '2026-12-08').daysLeft, 0);
  assert.equal(currentDay(Date.parse('2026-12-02T18:30:00Z')), today);
  assert.throws(() => previewOuting(state, outing, '2026-12-08'), /Extend/);
});

test('preview, hold, actual, correction, removal and cancellation each reconcile exactly once', () => {
  const state = personal();
  const available = () => summarize(state, today).availablePaise;
  assert.deepEqual(previewOuting(state, outing, today), {
    totalPaise: 16000,
    maxBillPaise: 48000,
    remainingFlexiblePaise: 34000,
    shortfallPaise: 0,
  });
  assert.equal(available(), 50000);
  applyAction(state, 'outing.save', outing, today);
  const id = state.outings[0].id;
  assert.equal(available(), 34000);
  applyAction(state, 'outing.record', { id, date: today, actualPaise: 19050 }, today);
  assert.equal(available(), 30950);
  assert.throws(
    () => applyAction(state, 'outing.record', { id, date: today, actualPaise: 20 }, today),
    /settled/,
  );
  applyAction(state, 'expense.correct', { ...state.expenses[0], amountPaise: 10000 }, today);
  assert.equal(state.outings[0].actualPaise, 10000);
  assert.equal(available(), 40000);
  applyAction(state, 'expense.remove', { id: state.expenses[0].id }, today);
  assert.equal(available(), 34000);
  applyAction(state, 'outing.cancel', { id }, today);
  assert.equal(available(), 50000);
});

test('using grocery and bill money counts only the excess against flexible money and exposes gaps', () => {
  const state = personal();
  for (const [category, amountPaise] of [
    ['grocery', 26000],
    ['bills', 12000],
  ]) {
    applyAction(state, 'expense.add', { title: 'Paid', date: today, category, amountPaise }, today);
  }
  const summary = summarize(state, today);
  assert.equal(summary.groceryLeftPaise, 0);
  assert.equal(summary.billsLeftPaise, 3000);
  assert.equal(summary.availablePaise, 49000);
  const quote = previewOuting(state, { foodPaise: 1, travelPaise: 50000 }, today);
  assert.equal(quote.maxBillPaise, 0);
  assert.equal(quote.shortfallPaise, 1001);
  assert.throws(() => previewOuting(state, { foodPaise: 0.1, travelPaise: 0 }, today));
  assert.throws(() => applyAction(state, 'outing.save', { ...outing, date: '2026-02-30' }, today));
});

test('a substitution preserves eaten portions, detaches old basket stock and records an optional receipt separately', () => {
  const state = createWorkspace(today);
  const item = state.pantry.at(-1);
  applyAction(state, 'pantry.consume', { id: item.id, quantityG: 10 }, today);
  const before = viewWorkspace(state, today).nutritionToday;
  assert.equal(before.unknownPortions, 1);
  applyAction(
    state,
    'pantry.swap',
    {
      id: item.id,
      name: 'Regular yogurt',
      quantityG: 500,
      servingG: 125,
      proteinPer100G: 4,
      purchase: { amountPaise: 5500, date: today },
    },
    today,
  );
  assert.equal(state.basket.items[0].pantryItemId, null);
  assert.deepEqual(viewWorkspace(state, today).nutritionToday, before);
  assert.equal(state.expenses[0].amountPaise, 5500);
  applyAction(state, 'pantry.consume', { id: item.id, quantityG: 125 }, today);
  assert.equal(viewWorkspace(state, today).nutritionToday.knownProteinG, before.knownProteinG + 5);
  assert.equal(viewWorkspace(state, '2026-12-04').nutritionToday.knownProteinG, 0);
  assert.throws(() => applyAction(state, 'pantry.consume', { id: item.id, quantityG: 501 }, today));
});

test('protein choices account for every other pack, stock, fees and the budget, without spending', () => {
  const state = createWorkspace(today);
  const original = structuredClone(state);
  const summary = { ...summarize(state, today), groceryLeftPaise: 27000 };
  const context = { today, plan: state.plan, pantry: state.pantry, summary };
  const input = {
    itemId: state.basket.items[2].id,
    brand: 'House label',
    proteinMgPer100G: 4000,
    targetMg: 30000,
  };
  const options = proteinOptions(state.basket, context, input);
  assert.equal(options.within.totalPaise, 26100);
  assert.equal(options.within.proteinG, 16);
  assert.equal(options.goal.totalPaise, 29700);
  assert.equal(options.goal.proteinG, 32);
  assert.equal(options.goal.quantity, 750);
  assert.deepEqual(state, original);
  assert.equal(proteinOptions(state.basket, context, { ...input, targetMg: 900000 }).goal, null);
  assert.throws(() => proteinOptions(state.basket, context, { ...input, proteinMgPer100G: 0 }));
  summary.availablePaise = -30000;
  assert.equal(proteinOptions(state.basket, context, input).within, null);
});

test('a confirmed checkout records the actual bill, adds only selected stock and closes the cart', () => {
  const state = createWorkspace(today);
  const storeId = state.basket.stores[0].id;
  applyAction(state, 'basket.cart.build', { storeId }, today);
  const purchase = {
    storeId,
    amountPaise: 26550,
    date: today,
    received: [
      { itemId: state.basket.items[0].id, pantryItemId: state.pantry.at(-1).id, quantityG: 1250 },
      { itemId: state.basket.items[2].id, quantityG: 400 },
    ],
  };
  applyAction(state, 'basket.purchase', purchase, today);
  assert.equal(state.basket.cart, null);
  assert.equal(state.expenses[0].amountPaise, 26550);
  assert.equal(state.pantry[3].quantityG, 2250);
  assert.equal(state.pantry[4].proteinPer100G, null);
  assert.equal(state.pantry.length, 5);
  assert.throws(() => applyAction(state, 'basket.purchase', purchase, today));
});

test('the cart and protein comparison agree when only part of the grocery allocation is funded', () => {
  const state = createWorkspace(today);
  state.plan.openingPaise -= 670000;
  const view = viewWorkspace(state, today);
  assert.equal(view.summary.groceryLeftPaise, 270000);
  assert.equal(view.basket.fundedGroceryPaise, 10000);
  assert.equal(view.basket.comparisons[0].remainingGroceryPaise, -16100);
  const result = proteinOptions(
    state.basket,
    { ...view, summary: view.summary },
    {
      itemId: state.basket.items[2].id,
      brand: 'House label',
      proteinMgPer100G: 4000,
      targetMg: 8000,
    },
  );
  assert.equal(result.budgetPaise, 10000);
  assert.equal(result.within, null);
});

test('removing an actual cost cannot reopen a hold outside a shortened plan', () => {
  const state = personal();
  applyAction(state, 'outing.save', { ...outing, date: plan.endDate }, today);
  applyAction(state, 'outing.record', { id: state.outings[0].id, date: today, actualPaise: 10000 }, today);
  applyAction(state, 'plan.update', { ...plan, endDate: today }, today);
  assert.throws(() => applyAction(state, 'expense.remove', { id: state.expenses[0].id }, today), /Extend/);
  assert.equal(state.outings[0].status, 'recorded');
  assert.equal(state.expenses.length, 1);
});

test('SQLite persists receipts across restarts and rolls back a failed multi-part purchase', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'rema-store-'));
  const path = join(dir, 'test.sqlite');
  let db = openStore(path);
  t.after(async () => {
    db.close();
    await rm(dir, { recursive: true, force: true });
  });
  const { token, state } = db.start(today, now);
  const swap = { ...state.pantry[0], name: 'Plain curd', purchase: { date: today, amountPaise: -1 } };
  assert.throws(() => db.change(token, 'pantry.swap', envelope(1, swap), today, now));
  assert.equal(db.read(token, now).pantry[0].name, 'Greek yogurt');
  const write = envelope(1, { ...swap, purchase: { date: today, amountPaise: 1900 } });
  assert.throws(() => db.change(token, 'pantry.swap', { ...write, asOf: '2026-12-02' }, today, now), {
    status: 409,
  });
  const first = db.change(token, 'pantry.swap', write, today, now);
  db.close();
  db = openStore(path);
  const again = db.change(token, 'pantry.swap', write, today, now);
  assert.deepEqual(again, first);
  assert.throws(() => db.change(token, 'pantry.swap', { ...write, payload: swap }, today, now), {
    status: 409,
  });
  assert.throws(() => db.change(token, 'plan.update', envelope(1, plan), today, now), { status: 409 });
  assert.equal(db.read(token, now + 367 * 86400000), null);
});

test('HTTP workspaces stay independent, stale writes conflict, and deletion ends access', async (t) => {
  const api = createApi({ databasePath: ':memory:', clock: () => now });
  const server = createServer((req, res) => void api.handle(req, res));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    api.close();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const open = () => fetch(origin + '/api/state');
  const a = await open(),
    b = await open();
  const cookie = a.headers.get('set-cookie').split(';')[0];
  assert.match(a.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.match(a.headers.get('cache-control'), /no-store/);
  const headers = { cookie, origin, 'content-type': 'application/json' };
  const write = () =>
    fetch(origin + '/api/actions/plan.start', {
      method: 'POST',
      headers,
      body: JSON.stringify(envelope(1, plan)),
    });
  const outcomes = await Promise.all([write(), write()]);
  assert.deepEqual(outcomes.map((r) => r.status).sort(), [200, 409]);
  const other = await fetch(origin + '/api/state', {
    headers: { cookie: b.headers.get('set-cookie').split(';')[0] },
  });
  assert.equal((await other.json()).mode, 'demo');
  const preview = await fetch(origin + '/api/preview/outing', {
    method: 'POST',
    headers,
    body: JSON.stringify(outing),
  });
  assert.equal((await preview.json()).remainingFlexiblePaise, 34000);
  const current = await (await fetch(origin + '/api/state', { headers })).json();
  const deleted = await fetch(origin + '/api/workspace', {
    method: 'DELETE',
    headers,
    body: JSON.stringify({ version: current.version, workspaceId: current.workspaceId }),
  });
  assert.equal(deleted.status, 204);
  assert.equal((await write()).status, 401);
});
