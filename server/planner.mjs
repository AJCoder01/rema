import { randomUUID } from 'node:crypto';
import { applyBasketAction, createBasket, viewBasket } from './basket.mjs';

const categories = new Set(['outing', 'grocery', 'bills', 'other']);
const dayMs = 86_400_000;
const moneyLimit = 1_000_000_000_000;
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

function grams(value, label, { allowZero = false, max = 10_000_000 } = {}) {
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    (!allowZero && value === 0) ||
    value > max ||
    value !== Math.round(value * 1000) / 1000
  ) {
    throw problem(400, `Enter a valid number of grams for ${label}, to at most three decimal places.`);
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

function readPlan(input, today) {
  return {
    name: text(input.name, 'plan name'),
    locality: text(input.locality, 'locality', { optional: true }),
    endDate: day(input.endDate, 'Plan end', { earliest: today }),
    openingPaise: paise(input.openingPaise, 'opening budget'),
    groceryPaise: paise(input.groceryPaise, 'groceries'),
    billsPaise: paise(input.billsPaise, 'bills'),
    reservePaise: paise(input.reservePaise, 'reserve'),
    proteinGoalG: input.proteinGoalG == null ? null : grams(input.proteinGoalG, 'your optional goal'),
  };
}

function pantryItem(input) {
  return {
    name: text(input.name, 'item name'),
    quantityG: grams(input.quantityG, 'quantity', { allowZero: true }),
    servingG: grams(input.servingG, 'serving'),
    proteinPer100G:
      input.proteinPer100G == null
        ? null
        : grams(input.proteinPer100G, 'protein per 100 g', { allowZero: true, max: 100 }),
  };
}

export function createWorkspace() {
  return { workspaceId: randomUUID(), version: 1, mode: 'setup' };
}

// Older versions let people edit the built-in example. Keep those edits exportable
// until the owner explicitly replaces them, without mixing them into a new plan.
export function hasPreviousData(state) {
  return state.mode === 'demo' && state.version > 1;
}

function requirePlan(state) {
  if (state.mode !== 'personal') throw problem(409, 'Start your plan before using the daybook.');
}

export function summarize(state, today) {
  requirePlan(state);
  let spentPaise = 0;
  let grocerySpent = 0;
  let billsSpent = 0;
  for (const expense of state.expenses) {
    spentPaise += expense.amountPaise;
    if (expense.category === 'grocery') grocerySpent += expense.amountPaise;
    if (expense.category === 'bills') billsSpent += expense.amountPaise;
  }
  const { openingPaise, groceryPaise, billsPaise, reservePaise, endDate } = state.plan;
  const balancePaise = openingPaise - spentPaise;
  const groceryLeftPaise = Math.max(0, groceryPaise - grocerySpent);
  const billsLeftPaise = Math.max(0, billsPaise - billsSpent);
  const heldPaise = state.outings.reduce(
    (held, outing) => (outing.status === 'planned' ? held + outing.foodPaise + outing.travelPaise : held),
    0,
  );
  const availablePaise = balancePaise - groceryLeftPaise - billsLeftPaise - reservePaise - heldPaise;
  if (
    !Number.isSafeInteger(spentPaise) ||
    !Number.isSafeInteger(heldPaise) ||
    !Number.isSafeInteger(availablePaise)
  ) {
    throw problem(422, 'These amounts exceed the supported planning range.');
  }
  // A plan through today still covers one spending day. Overdue holds remain until reconciled.
  const daysLeft = Math.max(0, Math.round((Date.parse(endDate) - Date.parse(today)) / dayMs) + 1);
  const shortfallPaise = Math.max(0, -availablePaise);
  return {
    balancePaise,
    availablePaise,
    groceryLeftPaise,
    billsLeftPaise,
    reservePaise,
    heldPaise,
    spentPaise,
    daysLeft,
    shortfallPaise,
    reserveShortfallPaise: Math.min(reservePaise, shortfallPaise),
  };
}

function basketContext(state, today) {
  return {
    today,
    pantry: state.pantry,
    plan: state.plan,
    summary: summarize(state, today),
  };
}

export function viewWorkspace(state, today) {
  if (state.mode !== 'personal') {
    const { workspaceId, version } = state;
    return { workspaceId, version, today, mode: 'setup', hasPreviousData: hasPreviousData(state) };
  }
  const context = basketContext(state, today);
  let protein = 0;
  let unknownPortions = 0;
  const consumption = state.consumption ?? [];
  for (const entry of consumption) {
    if (entry.date !== today) continue;
    if (entry.proteinG === null) unknownPortions++;
    else protein += entry.proteinG;
  }
  return {
    ...state,
    consumption,
    today,
    summary: context.summary,
    nutritionToday: { knownProteinG: Math.round(protein * 1000) / 1000, unknownPortions },
    basket: viewBasket(state.basket, context),
  };
}

export function previewOuting(state, input, today) {
  requirePlan(state);
  record(input, 'preview');
  if (state.plan.endDate < today)
    throw problem(409, 'Extend your spending period before previewing a new outing.');
  const food = paise(input.foodPaise, 'food');
  const travel = paise(input.travelPaise, 'travel');
  const { availablePaise } = summarize(state, today);
  const totalPaise = food + travel;
  const remainingFlexiblePaise = availablePaise - totalPaise;
  return {
    totalPaise,
    maxBillPaise: Math.max(0, availablePaise - travel),
    remainingFlexiblePaise,
    shortfallPaise: Math.max(0, -remainingFlexiblePaise),
  };
}

function locate(list, id, label) {
  if (typeof id !== 'string' || !id) throw problem(400, `Choose a ${label}.`);
  const item = list.find((entry) => entry.id === id);
  if (!item) throw problem(404, `That ${label} is no longer in this workspace.`);
  return item;
}

function addExpense(state, input, today, { outingId, allowZero = false } = {}) {
  if (!categories.has(input.category)) throw problem(400, 'Choose a supported expense category.');
  const expense = {
    id: randomUUID(),
    title: text(input.title, 'expense title'),
    category: input.category,
    amountPaise: paise(input.amountPaise, 'expense', { positive: !allowZero }),
    date: day(input.date, 'Expense date', { latest: today }),
  };
  if (outingId) expense.outingId = outingId;
  state.expenses.unshift(expense);
}

function editableOuting(state, id) {
  const outing = locate(state.outings, id, 'outing');
  if (outing.status !== 'planned') throw problem(409, 'This outing has already been settled.');
  return outing;
}

function portion(item, quantityG, date) {
  const proteinG =
    item.proteinPer100G === null ? null : Math.round(quantityG * item.proteinPer100G * 10) / 1000;
  return { id: randomUUID(), pantryItemId: item.id, name: item.name, quantityG, proteinG, date };
}

function recordShop(state, input, today) {
  const cart = state.basket.cart;
  if (!cart || input.storeId !== cart.storeId) throw problem(409, 'Open the cart you want to record first.');
  if (!Array.isArray(input.received)) throw problem(400, 'Confirm which items came home.');
  const seen = new Set();
  for (const entry of input.received) {
    record(entry, 'received item');
    const line = cart.lines.find((line) => line.itemId === entry.itemId);
    if (!line || seen.has(line.itemId) || line.unit !== 'g')
      throw problem(400, 'Confirm each weighed purchase once.');
    seen.add(line.itemId);
    const quantity = grams(entry.quantityG, 'quantity received');
    if (entry.pantryItemId) {
      const stock = locate(state.pantry, entry.pantryItemId, 'pantry item');
      stock.quantityG = grams(Math.round((stock.quantityG + quantity) * 1000) / 1000, 'updated stock');
    } else {
      state.pantry.push({
        id: randomUUID(),
        name: line.name,
        quantityG: quantity,
        servingG: Math.min(100, quantity),
        proteinPer100G: null,
      });
    }
  }
  addExpense(
    state,
    { title: cart.storeName, category: 'grocery', amountPaise: input.amountPaise, date: input.date },
    today,
  );
  state.basket.cart = null;
}

export function applyAction(state, action, input, today) {
  record(input, 'action');
  if (action !== 'plan.start') requirePlan(state);
  switch (action) {
    case 'plan.start': {
      if (state.mode !== 'setup' && state.mode !== 'demo')
        throw problem(409, 'Your personal plan is already active. Use the plan settings to edit it.');
      if (hasPreviousData(state) && input.replacePrevious !== true)
        throw problem(409, 'Confirm that you want to replace the previous workspace.');
      const plan = readPlan(input, today);
      Object.assign(state, {
        mode: 'personal',
        plan,
        expenses: [],
        outings: [],
        pantry: [],
        consumption: [],
        basket: createBasket(),
      });
      return;
    }
    case 'plan.update': {
      const plan = readPlan(input, today);
      if (state.outings.some((outing) => outing.status === 'planned' && outing.date > plan.endDate)) {
        throw problem(409, 'A planned outing falls after that date. Settle it or choose a later plan end.');
      }
      state.plan = plan;
      return;
    }
    case 'expense.add':
      addExpense(state, input, today);
      return;
    case 'expense.correct': {
      const expense = locate(state.expenses, input.id, 'recorded expense');
      const outing = expense.outingId ? locate(state.outings, expense.outingId, 'outing') : null;
      const category = outing ? 'outing' : input.category;
      if (!categories.has(category)) throw problem(400, 'Choose a supported expense category.');
      const title = text(input.title, 'expense title');
      const amountPaise = paise(input.amountPaise, 'expense', { positive: !outing });
      const date = day(input.date, 'Expense date', { latest: today });
      Object.assign(expense, { title, amountPaise, category, date });
      if (outing) Object.assign(outing, { title, actualPaise: amountPaise });
      return;
    }
    case 'expense.remove': {
      const expense = locate(state.expenses, input.id, 'recorded expense');
      if (expense.outingId) {
        const outing = locate(state.outings, expense.outingId, 'outing');
        if (outing.date > state.plan.endDate)
          throw problem(409, 'Extend your plan through the original outing date before reopening it.');
        outing.status = 'planned';
        delete outing.actualPaise;
      }
      state.expenses.splice(state.expenses.indexOf(expense), 1);
      return;
    }
    case 'basket.purchase':
      recordShop(state, input, today);
      return;
    case 'outing.save':
      state.outings.push({
        id: randomUUID(),
        title: text(input.title, 'outing title'),
        venue: text(input.venue, 'venue', { optional: true }),
        foodPaise: paise(input.foodPaise, 'food'),
        travelPaise: paise(input.travelPaise, 'travel'),
        date: day(input.date, 'Outing date', { earliest: today, latest: state.plan.endDate }),
        status: 'planned',
      });
      return;
    case 'outing.record': {
      const outing = editableOuting(state, input.id);
      addExpense(
        state,
        { title: outing.title, amountPaise: input.actualPaise, category: 'outing', date: input.date },
        today,
        { outingId: outing.id, allowZero: true },
      );
      Object.assign(outing, { status: 'recorded', actualPaise: input.actualPaise });
      return;
    }
    case 'outing.cancel':
      editableOuting(state, input.id).status = 'cancelled';
      return;
    case 'pantry.upsert':
    case 'pantry.swap': {
      const item = pantryItem(input);
      if (input.id !== undefined) {
        const prior = locate(state.pantry, input.id, 'pantry item');
        if (prior.name !== item.name || action === 'pantry.swap') {
          for (const target of state.basket.items)
            if (target.pantryItemId === prior.id) target.pantryItemId = null;
        }
        Object.assign(prior, item);
      } else state.pantry.push({ id: randomUUID(), ...item });
      if (action === 'pantry.swap' && input.purchase != null) {
        const purchase = record(input.purchase, 'confirmed grocery expense');
        addExpense(
          state,
          {
            title: purchase.title ?? item.name,
            amountPaise: purchase.amountPaise,
            category: 'grocery',
            date: purchase.date,
          },
          today,
        );
      }
      return;
    }
    case 'pantry.consume': {
      const item = locate(state.pantry, input.id, 'pantry item');
      const consumed = grams(input.quantityG, 'quantity used');
      const date = day(input.date ?? today, 'Portion date', { latest: today });
      if (consumed > item.quantityG)
        throw problem(409, 'The portion exceeds the amount currently in your pantry.');
      state.consumption ??= [];
      state.consumption.unshift(portion(item, consumed, date));
      item.quantityG = Math.round((item.quantityG - consumed) * 1000) / 1000;
      return;
    }
    case 'pantry.delete': {
      const item = locate(state.pantry, input.id, 'pantry item');
      for (const target of state.basket.items)
        if (target.pantryItemId === item.id) target.pantryItemId = null;
      state.pantry.splice(state.pantry.indexOf(item), 1);
      return;
    }
    default:
      if (action.startsWith('basket.')) {
        applyBasketAction(state.basket, action, input, basketContext(state, today));
        return;
      }
      throw problem(404, 'Unknown planning action.');
  }
}
