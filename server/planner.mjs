import { randomUUID } from 'node:crypto';

export const categories = new Set(['food', 'travel', 'shopping', 'bills', 'other']);
const dayMs = 86_400_000;
const moneyLimit = 1_000_000_000_000;
const maxBills = 40;
const maxCycles = 24;

const indianDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function problem(status, message) {
  return Object.assign(new Error(message), { status });
}

export function currentDay(instant) {
  return indianDay.format(new Date(instant));
}

export function addDays(isoDate, offset) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(startIso, endIso) {
  return Math.round((Date.parse(`${endIso}T00:00:00Z`) - Date.parse(`${startIso}T00:00:00Z`)) / dayMs);
}

/**
 * Computes the last inclusive spending day before the next monthly payday (1..28).
 * Example: today 2026-12-06 with payday 1 -> next payday 2027-01-01 -> endDate 2026-12-31.
 */
export function nextCycleEndDate(today, payday) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)); // 1..12
  const currentDom = Number(today.slice(8, 10));
  let targetYear = year;
  let targetMonth = month;
  if (currentDom >= payday) {
    targetMonth += 1;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
  }
  const nextPayday = new Date(Date.UTC(targetYear, targetMonth - 1, payday, 12, 0, 0));
  nextPayday.setUTCDate(nextPayday.getUTCDate() - 1);
  return nextPayday.toISOString().slice(0, 10);
}

function record(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw problem(400, `Enter a valid ${label}.`);
  }
  return value;
}

function text(value, label, { optional = false, max = 120 } = {}) {
  if (optional && (value === undefined || value === null)) return '';
  if (typeof value !== 'string' || value.trim().length > max || (!optional && !value.trim())) {
    throw problem(400, `Enter a valid ${label} (up to ${max} characters).`);
  }
  return value.trim();
}

function paise(value, label, { positive = false } = {}) {
  if (!Number.isSafeInteger(value) || value < (positive ? 1 : 0) || value > moneyLimit) {
    throw problem(400, `Enter a valid amount for ${label} in whole paise.`);
  }
  return value;
}

function integer(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw problem(400, `Enter a whole number between ${min} and ${max} for ${label}.`);
  }
  return value;
}

function day(value, label, { earliest, latest } = {}) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw problem(400, `Enter a calendar date for ${label}.`);
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw problem(400, `Enter a calendar date for ${label}.`);
  }
  if (earliest && value < earliest) throw problem(400, `${label} must be on or after ${earliest}.`);
  if (latest && value > latest) throw problem(400, `${label} must be on or before ${latest}.`);
  return value;
}

function readPlan(input, today, existingStart) {
  const payday = input.payday == null ? 1 : integer(input.payday, 'payday', 1, 28);
  const endDate = input.endDate
    ? day(input.endDate, 'Cycle end date', { earliest: today })
    : nextCycleEndDate(today, payday);
  return {
    name: text(input.name ?? 'Personal', 'plan name', { max: 80 }),
    payday,
    cycleStart: existingStart && existingStart <= today ? existingStart : today,
    endDate,
    openingPaise: paise(input.openingPaise, 'opening balance'),
    reservePaise: paise(input.reservePaise ?? 0, 'savings reserve'),
  };
}

function readBillInput(input) {
  record(input, 'recurring bill');
  return {
    title: text(input.title, 'bill name', { max: 80 }),
    amountPaise: paise(input.amountPaise, 'bill amount', { positive: true }),
    dueDay: integer(input.dueDay ?? 1, 'due day', 1, 31),
  };
}

function normalizeLegacyWorkspace(state, today) {
  if (state.mode !== 'personal' || Array.isArray(state.bills)) return state;
  const legacyPlan = state.plan ?? {};
  const mapCategory = (cat) => {
    if (cat === 'grocery' || cat === 'outing') return 'food';
    if (cat === 'bills') return 'bills';
    return 'other';
  };
  const bills = [];
  if (Number.isSafeInteger(legacyPlan.billsPaise) && legacyPlan.billsPaise > 0) {
    bills.push({ id: randomUUID(), title: 'Fixed bills', amountPaise: legacyPlan.billsPaise, dueDay: 1, paidExpenseId: null });
  }
  const decisions = (state.outings ?? []).map((o) => ({
    id: o.id,
    title: o.title,
    category: 'shopping',
    totalCostPaise: o.foodPaise,
    splitCount: 1,
    yourSharePaise: o.foodPaise,
    extraPaise: o.travelPaise,
    date: o.date,
    status: o.status,
    ...(o.actualPaise !== undefined ? { actualPaise: o.actualPaise } : {}),
  }));
  const expenses = (state.expenses ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    category: mapCategory(e.category),
    amountPaise: e.amountPaise,
    date: e.date,
    ...(e.outingId ? { decisionId: e.outingId } : {}),
  }));
  state.plan = {
    name: legacyPlan.name || 'Personal',
    payday: 1,
    cycleStart: today,
    endDate: legacyPlan.endDate || nextCycleEndDate(today, 1),
    openingPaise: legacyPlan.openingPaise ?? 0,
    reservePaise: legacyPlan.reservePaise ?? 0,
  };
  state.bills = bills;
  state.decisions = decisions;
  state.expenses = expenses;
  state.cycles = [];
  delete state.outings;
  delete state.pantry;
  delete state.consumption;
  delete state.basket;
  return state;
}

export function createWorkspace() {
  return { workspaceId: randomUUID(), version: 1, mode: 'setup' };
}

export function hasPreviousData(state) {
  return state.mode === 'demo' && state.version > 1;
}

function requirePlan(state) {
  if (state.mode !== 'personal') throw problem(409, 'Start your plan before using Rema.');
}

function decisionHold(decision) {
  return decision.yourSharePaise + decision.extraPaise;
}

function buildRunway(state, summary, today, extraDeductionPaise = 0) {
  const start = state.plan.cycleStart <= today ? state.plan.cycleStart : today;
  const end = state.plan.endDate >= today ? state.plan.endDate : today;
  const totalSpan = Math.max(0, daysBetween(start, end));
  const flexibleSpendByDay = new Map();
  let billsSpent = 0;
  for (const expense of state.expenses) {
    if (expense.category === 'bills') {
      billsSpent += expense.amountPaise;
    } else {
      const d = expense.date < start ? start : expense.date;
      flexibleSpendByDay.set(d, (flexibleSpendByDay.get(d) ?? 0) + expense.amountPaise);
    }
  }
  const initialFlexiblePool =
    state.plan.openingPaise -
    billsSpent -
    summary.protectedBillsPaise -
    summary.reservePaise -
    summary.heldPaise;

  const pastSpan = Math.max(0, daysBetween(start, today));
  const futureSpan = Math.max(0, daysBetween(today, end));
  const allPoints = [];
  let running = initialFlexiblePool;
  for (let i = 0; i <= pastSpan; i++) {
    const d = addDays(start, i);
    running -= flexibleSpendByDay.get(d) ?? 0;
    const isToday = d === today;
    allPoints.push({
      date: d,
      paise: isToday ? running - extraDeductionPaise : running,
      projected: false,
    });
  }
  const todayFlexibleAfter = summary.availablePaise - extraDeductionPaise;
  if (futureSpan > 0) {
    const startVal = todayFlexibleAfter;
    const endVal = startVal > 0 ? 0 : startVal;
    for (let i = 1; i <= futureSpan; i++) {
      const d = addDays(today, i);
      const frac = i / futureSpan;
      const projectedPaise = Math.round(startVal + (endVal - startVal) * frac);
      allPoints.push({ date: d, paise: projectedPaise, projected: true });
    }
  }
  // Keep payload crisp on unusually long custom ranges while always preserving start, today, and end.
  if (allPoints.length <= 45) return allPoints;
  const step = Math.ceil(totalSpan / 40);
  return allPoints.filter(
    (pt, index) => index === 0 || index === allPoints.length - 1 || pt.date === today || index % step === 0,
  );
}

export function summarize(state, today) {
  requirePlan(state);
  normalizeLegacyWorkspace(state, today);
  let spentPaise = 0;
  let billsSpentPaise = 0;
  let flexibleSpentPaise = 0;
  let spentTodayFlexiblePaise = 0;
  for (const expense of state.expenses) {
    spentPaise += expense.amountPaise;
    if (expense.category === 'bills') {
      billsSpentPaise += expense.amountPaise;
    } else {
      flexibleSpentPaise += expense.amountPaise;
      if (expense.date === today) spentTodayFlexiblePaise += expense.amountPaise;
    }
  }
  const protectedBillsPaise = state.bills.reduce(
    (sum, bill) => (bill.paidExpenseId === null ? sum + bill.amountPaise : sum),
    0,
  );
  const heldPaise = state.decisions.reduce(
    (sum, item) => (item.status === 'planned' ? sum + decisionHold(item) : sum),
    0,
  );
  const { openingPaise, reservePaise, endDate, cycleStart } = state.plan;
  const balancePaise = openingPaise - spentPaise;
  const availablePaise = balancePaise - protectedBillsPaise - reservePaise - heldPaise;
  if (
    !Number.isSafeInteger(spentPaise) ||
    !Number.isSafeInteger(protectedBillsPaise) ||
    !Number.isSafeInteger(heldPaise) ||
    !Number.isSafeInteger(availablePaise)
  ) {
    throw problem(422, 'These amounts exceed the supported planning range.');
  }
  const cycleEnded = today > endDate;
  const daysLeft = cycleEnded ? 0 : daysBetween(today, endDate) + 1;
  const daysTotal = Math.max(1, daysBetween(cycleStart, endDate) + 1);
  const shortfallPaise = Math.max(0, -availablePaise);
  const flexibleAtStartOfToday = availablePaise + spentTodayFlexiblePaise;
  const dailyAllowancePaise = daysLeft > 0 ? Math.floor(Math.max(0, flexibleAtStartOfToday) / daysLeft) : 0;
  const rawSafeToday = daysLeft > 0 ? dailyAllowancePaise - spentTodayFlexiblePaise : 0;
  const safeTodayPaise = availablePaise < 0 ? Math.min(0, rawSafeToday) : rawSafeToday;
  const tomorrowPacePaise =
    daysLeft > 1 ? Math.floor(Math.max(0, availablePaise) / (daysLeft - 1)) : Math.max(0, availablePaise);
  const dailyAveragePaise = daysLeft > 0 ? Math.floor(Math.max(0, availablePaise) / daysLeft) : 0;

  return {
    balancePaise,
    availablePaise,
    protectedBillsPaise,
    billsSpentPaise,
    flexibleSpentPaise,
    reservePaise,
    heldPaise,
    spentPaise,
    spentTodayFlexiblePaise,
    dailyAllowancePaise,
    safeTodayPaise,
    tomorrowPacePaise,
    dailyAveragePaise,
    daysLeft,
    daysTotal,
    cycleEnded,
    shortfallPaise,
    reserveShortfallPaise: Math.min(reservePaise, shortfallPaise),
  };
}

export function viewWorkspace(state, today) {
  if (state.mode !== 'personal') {
    const { workspaceId, version } = state;
    return { workspaceId, version, today, mode: 'setup', hasPreviousData: hasPreviousData(state) };
  }
  normalizeLegacyWorkspace(state, today);
  const summary = summarize(state, today);
  const runway = buildRunway(state, summary, today, 0);
  return {
    workspaceId: state.workspaceId,
    version: state.version,
    mode: 'personal',
    today,
    plan: state.plan,
    summary,
    runway,
    bills: state.bills,
    decisions: state.decisions,
    expenses: state.expenses,
    cycles: state.cycles ?? [],
  };
}

export function previewDecision(state, input, today) {
  requirePlan(state);
  normalizeLegacyWorkspace(state, today);
  record(input, 'decision preview');
  if (state.plan.endDate < today) {
    throw problem(409, 'Start your next payday cycle before checking a new purchase.');
  }
  const totalCostPaise = paise(input.totalCostPaise, 'purchase cost');
  const splitCount = input.splitCount == null ? 1 : integer(input.splitCount, 'split count', 1, 20);
  const extraPaise = paise(input.extraPaise ?? 0, 'extra cost');
  const yourSharePaise = Math.ceil(totalCostPaise / splitCount);
  const totalPaise = yourSharePaise + extraPaise;
  const summary = summarize(state, today);
  const remainingFlexiblePaise = summary.availablePaise - totalPaise;
  const shortfallPaise = Math.max(0, -remainingFlexiblePaise);
  const days = summary.daysLeft;
  const dailyRateBeforePaise = summary.dailyAveragePaise;
  const dailyRateAfterPaise = days > 0 ? Math.floor(Math.max(0, remainingFlexiblePaise) / days) : 0;
  const safeTodayAfterPaise =
    remainingFlexiblePaise < 0
      ? Math.min(0, summary.safeTodayPaise - totalPaise)
      : summary.safeTodayPaise - totalPaise;

  let verdict = 'comfortable';
  if (shortfallPaise > 0) verdict = 'over';
  else if (dailyRateBeforePaise > 0 && dailyRateAfterPaise < dailyRateBeforePaise * 0.55) verdict = 'stretch';
  else if (safeTodayAfterPaise < 0) verdict = 'tight';

  return {
    totalCostPaise,
    splitCount,
    yourSharePaise,
    extraPaise,
    totalPaise,
    safeTodayBeforePaise: summary.safeTodayPaise,
    safeTodayAfterPaise,
    dailyRateBeforePaise,
    dailyRateAfterPaise,
    remainingFlexiblePaise,
    shortfallPaise,
    verdict,
    runwayBefore: buildRunway(state, summary, today, 0),
    runwayAfter: buildRunway(state, summary, today, totalPaise),
  };
}

function locate(list, id, label) {
  if (typeof id !== 'string' || !id) throw problem(400, `Choose a ${label}.`);
  const item = list.find((entry) => entry.id === id);
  if (!item) throw problem(404, `That ${label} is no longer in this workspace.`);
  return item;
}

function addExpense(state, input, today, { decisionId, billId, allowZero = false } = {}) {
  if (!categories.has(input.category)) throw problem(400, 'Choose a supported expense category.');
  const expense = {
    id: randomUUID(),
    title: text(input.title, 'expense title'),
    category: input.category,
    amountPaise: paise(input.amountPaise, 'expense', { positive: !allowZero }),
    date: day(input.date, 'Expense date', { latest: today }),
  };
  if (decisionId) expense.decisionId = decisionId;
  if (billId) expense.billId = billId;
  state.expenses.unshift(expense);
  return expense;
}

function editableDecision(state, id) {
  const item = locate(state.decisions, id, 'planned purchase');
  if (item.status !== 'planned') throw problem(409, 'This item has already been settled.');
  return item;
}

export function applyAction(state, action, input, today) {
  record(input, 'action');
  if (action !== 'plan.start') {
    requirePlan(state);
    normalizeLegacyWorkspace(state, today);
  }
  switch (action) {
    case 'plan.start': {
      if (state.mode !== 'setup' && state.mode !== 'demo') {
        throw problem(409, 'Your plan is already active. Use Plan settings to update it.');
      }
      if (hasPreviousData(state) && input.replacePrevious !== true) {
        throw problem(409, 'Confirm that you want to replace the previous workspace.');
      }
      const plan = readPlan(input, today);
      const initialBills = [];
      if (Array.isArray(input.bills)) {
        if (input.bills.length > maxBills) throw problem(400, `Add up to ${maxBills} recurring bills.`);
        for (const entry of input.bills) {
          initialBills.push({ id: randomUUID(), ...readBillInput(entry), paidExpenseId: null });
        }
      }
      Object.assign(state, {
        mode: 'personal',
        plan,
        bills: initialBills,
        decisions: [],
        expenses: [],
        cycles: [],
      });
      delete state.outings;
      delete state.pantry;
      delete state.consumption;
      delete state.basket;
      return;
    }
    case 'plan.update': {
      const plan = readPlan(input, today, state.plan.cycleStart);
      if (state.decisions.some((d) => d.status === 'planned' && d.date > plan.endDate)) {
        throw problem(409, 'A held purchase falls after that date. Settle it or choose a later cycle end.');
      }
      state.plan = plan;
      return;
    }
    case 'plan.rollover': {
      const summary = summarize(state, today);
      const payday = input.payday == null ? state.plan.payday : integer(input.payday, 'payday', 1, 28);
      const endDate = input.endDate
        ? day(input.endDate, 'Next cycle end date', { earliest: today })
        : nextCycleEndDate(today, payday);
      const openingPaise = paise(input.openingPaise, 'new opening balance');
      const reservePaise =
        input.reservePaise == null ? state.plan.reservePaise : paise(input.reservePaise, 'savings reserve');
      const archive = {
        id: randomUUID(),
        name: state.plan.name,
        cycleStart: state.plan.cycleStart,
        endDate: state.plan.endDate,
        openingPaise: state.plan.openingPaise,
        spentPaise: summary.spentPaise,
        billsSpentPaise: summary.billsSpentPaise,
        flexibleLeftPaise: summary.availablePaise,
        reservePaise: state.plan.reservePaise,
        expenseCount: state.expenses.length,
        closedOn: today,
      };
      state.cycles = [archive, ...(state.cycles ?? [])].slice(0, maxCycles);
      state.plan = {
        name: text(input.name ?? state.plan.name, 'plan name', { max: 80 }),
        payday,
        cycleStart: today,
        endDate,
        openingPaise,
        reservePaise,
      };
      // Reset recurring bills to upcoming for the fresh month and carry over valid future holds.
      state.bills = state.bills.map((bill) => ({ ...bill, paidExpenseId: null }));
      state.decisions = state.decisions.filter(
        (d) => d.status === 'planned' && d.date >= today && d.date <= endDate,
      );
      state.expenses = [];
      return;
    }
    case 'expense.add':
      addExpense(state, input, today);
      return;
    case 'expense.correct': {
      const expense = locate(state.expenses, input.id, 'recorded expense');
      const linkedDecision = expense.decisionId ? locate(state.decisions, expense.decisionId, 'decision') : null;
      const linkedBill = expense.billId ? state.bills.find((b) => b.id === expense.billId) : null;
      const category = linkedBill ? 'bills' : input.category;
      if (!categories.has(category)) throw problem(400, 'Choose a supported expense category.');
      const title = text(input.title, 'expense title');
      const amountPaise = paise(input.amountPaise, 'expense', { positive: !linkedDecision });
      const date = day(input.date, 'Expense date', { latest: today });
      Object.assign(expense, { title, amountPaise, category, date });
      if (linkedDecision) Object.assign(linkedDecision, { title, actualPaise: amountPaise, category });
      return;
    }
    case 'expense.remove': {
      const expense = locate(state.expenses, input.id, 'recorded expense');
      if (expense.decisionId) {
        const linked = locate(state.decisions, expense.decisionId, 'planned purchase');
        if (linked.date > state.plan.endDate) {
          throw problem(409, 'Extend your cycle through the original purchase date before reopening it.');
        }
        linked.status = 'planned';
        delete linked.actualPaise;
      }
      if (expense.billId) {
        const bill = state.bills.find((b) => b.id === expense.billId);
        if (bill && bill.paidExpenseId === expense.id) bill.paidExpenseId = null;
      }
      state.expenses.splice(state.expenses.indexOf(expense), 1);
      return;
    }
    case 'bill.save': {
      const parsed = readBillInput(input);
      if (input.id !== undefined) {
        const existing = locate(state.bills, input.id, 'recurring bill');
        Object.assign(existing, parsed);
      } else {
        if (state.bills.length >= maxBills) throw problem(400, `You can track up to ${maxBills} recurring bills.`);
        state.bills.push({ id: randomUUID(), ...parsed, paidExpenseId: null });
      }
      state.bills.sort((a, b) => a.dueDay - b.dueDay || a.title.localeCompare(b.title));
      return;
    }
    case 'bill.pay': {
      const bill = locate(state.bills, input.id, 'recurring bill');
      if (bill.paidExpenseId !== null) throw problem(409, 'This bill is already marked paid in this cycle.');
      const paidPaise = input.amountPaise == null ? bill.amountPaise : paise(input.amountPaise, 'paid bill', { positive: true });
      const date = day(input.date ?? today, 'Payment date', { latest: today });
      const expense = addExpense(
        state,
        { title: bill.title, category: 'bills', amountPaise: paidPaise, date },
        today,
        { billId: bill.id },
      );
      bill.paidExpenseId = expense.id;
      return;
    }
    case 'bill.unpay': {
      const bill = locate(state.bills, input.id, 'recurring bill');
      if (bill.paidExpenseId === null) return;
      const idx = state.expenses.findIndex((e) => e.id === bill.paidExpenseId);
      if (idx >= 0) state.expenses.splice(idx, 1);
      bill.paidExpenseId = null;
      return;
    }
    case 'bill.remove': {
      const bill = locate(state.bills, input.id, 'recurring bill');
      state.bills.splice(state.bills.indexOf(bill), 1);
      return;
    }
    case 'decision.save': {
      if (state.plan.endDate < today) {
        throw problem(409, 'Start your next payday cycle before holding a new purchase.');
      }
      const category = input.category ?? 'shopping';
      if (!categories.has(category) || category === 'bills') {
        throw problem(400, 'Choose a valid category for this purchase.');
      }
      const totalCostPaise = paise(input.totalCostPaise, 'purchase cost', { positive: true });
      const splitCount = input.splitCount == null ? 1 : integer(input.splitCount, 'split count', 1, 20);
      const extraPaise = paise(input.extraPaise ?? 0, 'extra cost');
      const yourSharePaise = Math.ceil(totalCostPaise / splitCount);
      state.decisions.push({
        id: randomUUID(),
        title: text(input.title, 'purchase name', { max: 120 }),
        category,
        totalCostPaise,
        splitCount,
        yourSharePaise,
        extraPaise,
        date: day(input.date ?? today, 'Planned date', { earliest: today, latest: state.plan.endDate }),
        status: 'planned',
      });
      return;
    }
    case 'decision.settle': {
      const item = editableDecision(state, input.id);
      const actualPaise = paise(input.actualPaise, 'actual amount paid');
      addExpense(
        state,
        { title: item.title, amountPaise: actualPaise, category: item.category, date: input.date ?? today },
        today,
        { decisionId: item.id, allowZero: true },
      );
      Object.assign(item, { status: 'recorded', actualPaise });
      return;
    }
    case 'decision.cancel': {
      editableDecision(state, input.id).status = 'cancelled';
      return;
    }
    default:
      throw problem(404, 'Unknown planning action.');
  }
}
