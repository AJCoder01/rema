import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applyAction,
  createWorkspace,
  nextCycleEndDate,
  previewDecision,
  summarize,
  viewWorkspace,
} from '../server/planner.mjs';
import { openStore } from '../server/store.mjs';
import { createApi } from '../server/http.mjs';

const today = '2026-12-06';

function startedWorkspace({
  openingPaise = 1800_000,
  reservePaise = 200_000,
  payday = 1,
  endDate = '2026-12-15',
  bills = [],
} = {}) {
  const state = createWorkspace();
  applyAction(
    state,
    'plan.start',
    { name: 'December', openingPaise, reservePaise, payday, endDate, bills },
    today,
  );
  return state;
}

test('nextCycleEndDate computes inclusive end dates across month and year boundaries', () => {
  assert.equal(nextCycleEndDate('2026-12-06', 1), '2026-12-31');
  assert.equal(nextCycleEndDate('2026-12-06', 15), '2026-12-14');
  assert.equal(nextCycleEndDate('2026-12-15', 15), '2027-01-14');
  assert.equal(nextCycleEndDate('2026-01-28', 28), '2026-02-27');
  assert.equal(nextCycleEndDate('2028-02-01', 1), '2028-02-29'); // leap year
});

test('setup rejects workspace actions until a personal plan starts', () => {
  const state = createWorkspace();
  assert.throws(
    () => applyAction(state, 'expense.add', { title: 'Tea', amountPaise: 5000, category: 'food', date: today }, today),
    { status: 409 },
  );
  assert.equal(viewWorkspace(state, today).mode, 'setup');
});

test('Safe-to-Spend math rolls unspent cash forward and absorbs overspending cleanly', () => {
  // ₹10,000 opening, ₹2,000 reserve, ₹2,000 unpaid bill -> ₹6,000 flexible over 10 days (Dec 6..15) = ₹600/day
  const state = startedWorkspace({
    openingPaise: 1_000_000,
    reservePaise: 200_000,
    endDate: '2026-12-15',
    bills: [{ title: 'Wi-Fi', amountPaise: 200_000, dueDay: 10 }],
  });
  let s = summarize(state, today);
  assert.equal(s.daysLeft, 10);
  assert.equal(s.availablePaise, 600_000);
  assert.equal(s.dailyAllowancePaise, 60_000);
  assert.equal(s.safeTodayPaise, 60_000);
  assert.equal(s.tomorrowPacePaise, Math.floor(600_000 / 9));

  // Spend ₹150 today -> ₹450 safe left today, tomorrow's pace stays lifted from unspent today
  applyAction(
    state,
    'expense.add',
    { title: 'Coffee', amountPaise: 15_000, category: 'food', date: today },
    today,
  );
  s = summarize(state, today);
  assert.equal(s.safeTodayPaise, 45_000);
  assert.equal(s.availablePaise, 585_000);
  assert.equal(s.tomorrowPacePaise, Math.floor(585_000 / 9));

  // Spend another ₹750 today (total ₹900 today vs ₹600 daily allowance -> ₹300 over today's pace)
  applyAction(
    state,
    'expense.add',
    { title: 'Dinner', amountPaise: 75_000, category: 'food', date: today },
    today,
  );
  s = summarize(state, today);
  assert.equal(s.safeTodayPaise, -30_000);
  assert.equal(s.availablePaise, 510_000);
  assert.equal(s.tomorrowPacePaise, Math.floor(510_000 / 9));
});

test('recurring bills protect funds, reconcile actual payment variances, and reopen on delete or undo', () => {
  const state = startedWorkspace({
    openingPaise: 1_000_000,
    reservePaise: 0,
    endDate: '2026-12-15',
    bills: [{ title: 'Electricity', amountPaise: 150_000, dueDay: 8 }],
  });
  const billId = state.bills[0].id;
  assert.equal(summarize(state, today).availablePaise, 850_000);

  // Actual electricity bill comes in ₹200 higher (₹1,700 vs ₹1,500 estimate)
  applyAction(state, 'bill.pay', { id: billId, amountPaise: 170_000, date: today }, today);
  assert.equal(state.bills[0].paidExpenseId !== null, true);
  assert.equal(summarize(state, today).protectedBillsPaise, 0);
  assert.equal(summarize(state, today).availablePaise, 830_000);
  assert.equal(state.expenses.length, 1);

  // Removing the linked expense reopens the recurring bill cleanly
  applyAction(state, 'expense.remove', { id: state.expenses[0].id }, today);
  assert.equal(state.bills[0].paidExpenseId, null);
  assert.equal(summarize(state, today).protectedBillsPaise, 150_000);
  assert.equal(summarize(state, today).availablePaise, 850_000);

  // Pay again and undo via bill.unpay
  applyAction(state, 'bill.pay', { id: billId, amountPaise: 140_000, date: today }, today);
  assert.equal(summarize(state, today).availablePaise, 860_000);
  applyAction(state, 'bill.unpay', { id: billId }, today);
  assert.equal(state.bills[0].paidExpenseId, null);
  assert.equal(state.expenses.length, 0);
  assert.equal(summarize(state, today).availablePaise, 850_000);
});

test('decision previews split bills safely, hold funds, settle actuals, and reopen on removal', () => {
  const state = startedWorkspace({ openingPaise: 600_000, reservePaise: 0, endDate: '2026-12-15' });

  // ₹1,000 split 3 ways rounds up by 1 paise (₹333.34) so your share is never underestimated
  const preview = previewDecision(state, { totalCostPaise: 100_000, splitCount: 3, extraPaise: 10_000 }, today);
  assert.equal(preview.yourSharePaise, 33_334);
  assert.equal(preview.totalPaise, 43_334);
  assert.equal(preview.verdict, 'comfortable');
  assert.ok(preview.runwayBefore.length >= 10);
  assert.equal(summarize(state, today).heldPaise, 0); // preview is pure

  applyAction(
    state,
    'decision.save',
    { title: 'Dinner with friends', category: 'food', totalCostPaise: 240_000, splitCount: 4, extraPaise: 12_000, date: today },
    today,
  );
  const decisionId = state.decisions[0].id;
  assert.equal(state.decisions[0].yourSharePaise, 60_000);
  assert.equal(summarize(state, today).heldPaise, 72_000);
  assert.equal(summarize(state, today).availablePaise, 528_000);

  // Settle at ₹780 actual
  applyAction(state, 'decision.settle', { id: decisionId, actualPaise: 78_000, date: today }, today);
  assert.equal(state.decisions[0].status, 'recorded');
  assert.equal(summarize(state, today).heldPaise, 0);
  assert.equal(summarize(state, today).availablePaise, 522_000);

  // Remove the recorded expense -> reopens the hold
  applyAction(state, 'expense.remove', { id: state.expenses[0].id }, today);
  assert.equal(state.decisions[0].status, 'planned');
  assert.equal(summarize(state, today).heldPaise, 72_000);

  // Cancel hold -> frees funds back to ₹6,000
  applyAction(state, 'decision.cancel', { id: decisionId }, today);
  assert.equal(summarize(state, today).availablePaise, 600_000);
});

test('plan.rollover archives the cycle, resets recurring bills, and preserves valid future holds', () => {
  const state = startedWorkspace({
    openingPaise: 1_000_000,
    reservePaise: 100_000,
    payday: 1,
    endDate: '2026-12-31',
    bills: [{ title: 'Rent', amountPaise: 400_000, dueDay: 1 }],
  });
  applyAction(state, 'bill.pay', { id: state.bills[0].id, amountPaise: 400_000, date: today }, today);
  applyAction(state, 'expense.add', { title: 'Lunch', amountPaise: 30_000, category: 'food', date: today }, today);

  const rolloverDay = '2027-01-01';
  assert.equal(summarize(state, rolloverDay).cycleEnded, true);

  applyAction(
    state,
    'plan.rollover',
    { openingPaise: 1_200_000, payday: 1, reservePaise: 150_000 },
    rolloverDay,
  );
  assert.equal(state.cycles.length, 1);
  assert.equal(state.cycles[0].spentPaise, 430_000);
  assert.equal(state.cycles[0].expenseCount, 2);
  assert.equal(state.expenses.length, 0);
  assert.equal(state.bills[0].paidExpenseId, null);
  assert.equal(state.plan.endDate, '2027-01-31');
  assert.equal(summarize(state, rolloverDay).protectedBillsPaise, 400_000);
  assert.equal(summarize(state, rolloverDay).availablePaise, 650_000);
});

test('SQLite store persists idempotent writes and rejects stale versions', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rema-store-'));
  try {
    const dbPath = join(dir, 'daybook.sqlite');
    let store = openStore(dbPath);
    const { token, state } = store.start(Date.now());
    const startReq = {
      version: state.version,
      workspaceId: state.workspaceId,
      asOf: today,
      requestId: 'req-start-1',
      payload: { name: 'Personal', openingPaise: 500_000, reservePaise: 0, payday: 1, endDate: '2026-12-31' },
    };
    const first = store.change(token, 'plan.start', startReq, today, Date.now());
    // Replaying same requestId with same payload returns idempotent state
    const replay = store.change(token, 'plan.start', startReq, today, Date.now());
    assert.equal(replay.version, first.version);
    // Reusing same requestId with a different payload conflicts
    assert.throws(
      () =>
        store.change(
          token,
          'expense.add',
          { ...startReq, payload: { title: 'Tea', amountPaise: 5000, category: 'food', date: today } },
          today,
          Date.now(),
        ),
      { status: 409 },
    );
    // Stale version fails with 409
    assert.throws(
      () =>
        store.change(
          token,
          'expense.add',
          {
            version: 1,
            workspaceId: state.workspaceId,
            asOf: today,
            requestId: 'req-stale',
            payload: { title: 'Tea', amountPaise: 5000, category: 'food', date: today },
          },
          today,
          Date.now(),
        ),
      { status: 409 },
    );
    store.close();
    // Persists across reopen
    store = openStore(dbPath);
    const persisted = store.read(token, Date.now());
    assert.equal(persisted.plan.openingPaise, 500_000);
    store.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('HTTP API isolates sessions, enforces origin checks, previews decisions, and erases cleanly', async () => {
  const api = createApi({ databasePath: ':memory:', clock: () => Date.parse('2026-12-06T09:00:00+05:30') });
  const server = createServer((req, res) => void api.handle(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const init = await fetch(origin + '/api/state');
    assert.equal(init.status, 200);
    const cookie = init.headers.get('set-cookie').split(';')[0];
    const initial = await init.json();
    assert.equal(initial.mode, 'setup');

    // Cross-origin write is rejected
    const forbidden = await fetch(origin + '/api/actions/plan.start', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({}),
    });
    assert.equal(forbidden.status, 403);

    const startedRes = await fetch(origin + '/api/actions/plan.start', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        version: initial.version,
        workspaceId: initial.workspaceId,
        asOf: initial.today,
        requestId: 'start-http-1',
        payload: { name: 'Personal', openingPaise: 1_200_000, reservePaise: 200_000, payday: 1, endDate: '2026-12-15' },
      }),
    });
    assert.equal(startedRes.status, 200);
    const started = await startedRes.json();
    assert.equal(started.summary.availablePaise, 1_000_000);

    const prevRes = await fetch(origin + '/api/preview/decision', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ totalCostPaise: 240_000, splitCount: 4, extraPaise: 10_000 }),
    });
    assert.equal(prevRes.status, 200);
    const prev = await prevRes.json();
    assert.equal(prev.yourSharePaise, 60_000);
    assert.equal(prev.totalPaise, 70_000);

    const del = await fetch(origin + '/api/workspace', {
      method: 'DELETE',
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ version: started.version, workspaceId: started.workspaceId }),
    });
    assert.equal(del.status, 204);
  } finally {
    server.close();
    api.close();
  }
});

test('security hardening: strips control chars, blocks prototype pollution, enforces rate limits, cross-site checks, and workspace caps', async () => {
  // 1) Control & BiDi override characters are stripped from expense titles
  const state = startedWorkspace({ openingPaise: 500_000, reservePaise: 0, endDate: '2026-12-15' });
  applyAction(
    state,
    'expense.add',
    { title: 'Coffee\u0007\u202E Shop', amountPaise: 10_000, category: 'food', date: today },
    today,
  );
  assert.equal(state.expenses[0].title, 'Coffee Shop');

  // 2) Setup sessions expire in 24h while active personal workspaces persist
  const t0 = Date.parse('2026-12-06T09:00:00+05:30');
  const store = openStore(':memory:', { maxWorkspaces: 2 });
  const setupOnly = store.start(t0);
  assert.equal(store.read(setupOnly.token, t0 + 25 * 60 * 60 * 1000), null);
  const active = store.start(t0);
  store.change(
    active.token,
    'plan.start',
    {
      version: active.state.version,
      workspaceId: active.state.workspaceId,
      asOf: today,
      requestId: 'sec-plan-1',
      payload: { name: 'Personal', openingPaise: 500_000, reservePaise: 0, payday: 1, endDate: '2026-12-31' },
    },
    today,
    t0,
  );
  assert.ok(store.read(active.token, t0 + 25 * 60 * 60 * 1000));
  // Fill cap with second active workspace -> third start hits 503 capacity protection
  const active2 = store.start(t0);
  store.change(
    active2.token,
    'plan.start',
    {
      version: active2.state.version,
      workspaceId: active2.state.workspaceId,
      asOf: today,
      requestId: 'sec-plan-2',
      payload: { name: 'Second', openingPaise: 500_000, reservePaise: 0, payday: 1, endDate: '2026-12-31' },
    },
    today,
    t0,
  );
  assert.throws(() => store.start(t0), { status: 503 });
  store.close();

  // 3) HTTP API blocks prototype pollution, cross-site GET /api/state, and excessive session floods
  const api = createApi({
    databasePath: ':memory:',
    clock: () => t0,
    rateLimits: { sessionMax: 2, sessionWindowMs: 60_000, writeMax: 5, writeWindowMs: 60_000 },
  });
  const server = createServer((req, res) => void api.handle(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const crossSite = await fetch(origin + '/api/state', { headers: { Origin: 'https://evil.example' } });
    assert.equal(crossSite.status, 403);

    const s1 = await fetch(origin + '/api/state');
    assert.equal(s1.status, 200);
    const cookie = s1.headers.get('set-cookie').split(';')[0];

    const protoPoison = await fetch(origin + '/api/actions/plan.start', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: origin },
      body: '{"__proto__":{"polluted":true}}',
    });
    assert.equal(protoPoison.status, 400);

    // Second new session succeeds; third without cookie triggers 429 rate limit
    const s2 = await fetch(origin + '/api/state');
    assert.equal(s2.status, 200);
    const s3 = await fetch(origin + '/api/state');
    assert.equal(s3.status, 429);
    assert.ok(Number(s3.headers.get('retry-after')) >= 1);
  } finally {
    server.close();
    api.close();
  }
});
