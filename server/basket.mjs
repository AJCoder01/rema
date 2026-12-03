import { randomUUID } from 'node:crypto';

// Observations cover a seven-day window including the day they were made.
const quoteDays = 7;
const oneDay = 86_400_000;
const maxQuantity = { g: 60_000, ml: 60_000, pcs: 500 };
const maxPaise = 100_000_000;
const normal = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase();
const fail = (status, message) => Object.assign(new Error(message), { status });

function label(value, name, max = 80, optional = false) {
  if (optional && value == null) return '';
  if (
    typeof value !== 'string' ||
    (!optional && !value.trim()) ||
    value.trim().length > max ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw fail(400, `Enter a valid ${name} of up to ${max} characters.`);
  }
  return value.trim();
}

function integer(value, name, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw fail(400, `Enter a whole number from ${min} to ${max} for ${name}.`);
  }
  return value;
}

function observedDate(value, today) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value > today ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  ) {
    throw fail(400, 'Enter a real observation date on or before today.');
  }
  return value;
}

function recent(date, today) {
  const age = (Date.parse(today) - Date.parse(date)) / oneDay;
  return age >= 0 && age < quoteDays;
}

function byId(entries, id, name) {
  const found = entries.find((entry) => entry.id === id);
  if (!found) throw fail(404, `This ${name} is no longer in your basket.`);
  return found;
}

function put(entries, prior, data, limit, name) {
  if (prior) Object.assign(prior, data);
  else {
    if (entries.length >= limit) throw fail(422, `This basket supports up to ${limit} ${name}.`);
    entries.push({ id: randomUUID(), ...data });
  }
}

function merchantHost(value) {
  if (value == null || value === '') return null;
  const host = label(value, 'Shopify store domain', 100).toLowerCase();
  const match = /^(?:https:\/\/)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com)\/?$/.exec(host);
  if (!match) throw fail(400, 'Use the merchant’s own store-name.myshopify.com domain.');
  return match[1];
}

function variantId(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^[1-9]\d{0,19}$/.test(value)) {
    throw fail(400, 'Enter the numeric Shopify variant ID for this exact pack.');
  }
  return value;
}

function gcd(left, right) {
  while (right) [left, right] = [right, left % right];
  return left;
}

// Exact bounded minimum-cost cover. Each stock limit is split into groups of
// 1, 2, 4, … packs, so a group is used at most once and every count is reachable.
// Working in the common pack unit keeps everyday 250/500/1000 g quotes small.
// For a demand d, adding a group only needs the previous cost of max(0, d-size).
function packCosts(offers, required) {
  const unit = offers.reduce((divisor, offer) => gcd(divisor, offer.packSize), 0);
  const demand = Math.ceil(required / unit);
  const costs = new Float64Array(demand + 1).fill(Infinity);
  costs[0] = 0;
  const groups = [];
  for (const offer of offers) {
    let remaining = Math.min(offer.availablePacks, Math.ceil(required / offer.packSize));
    for (let next = 1; remaining > 0; next *= 2) {
      const count = Math.min(next, remaining);
      remaining -= count;
      const size = (count * offer.packSize) / unit;
      const price = count * offer.pricePaise;
      const chosen = new Uint8Array(demand + 1);
      for (let d = demand; d > 0; d--) {
        const cost = price + costs[Math.max(0, d - size)];
        if (cost < costs[d]) {
          costs[d] = cost;
          chosen[d] = 1;
        }
      }
      groups.push({ offer, count, size, chosen });
    }
  }
  return { unit, costs, groups };
}

function choosePacks(offers, required) {
  if (
    !offers.length ||
    offers.reduce((sum, offer) => sum + offer.packSize * offer.availablePacks, 0) < required
  )
    return null;
  if (offers.length === 1) return [{ offer: offers[0], count: Math.ceil(required / offers[0].packSize) }];
  const { unit, groups } = packCosts(offers, required);
  const selected = new Map();
  let residual = Math.ceil(required / unit);
  for (let i = groups.length - 1; i >= 0 && residual > 0; i--) {
    const group = groups[i];
    if (group.chosen[residual]) {
      selected.set(group.offer, (selected.get(group.offer) ?? 0) + group.count);
      residual = Math.max(0, residual - group.size);
    }
  }
  return offers
    .filter((offer) => selected.has(offer))
    .map((offer) => ({ offer, count: selected.get(offer) }));
}

function fundedGroceries(summary) {
  return Math.max(0, summary.groceryLeftPaise + Math.min(0, summary.availablePaise ?? 0));
}

// The shopper supplies a label for one specific brand. Every other item stays
// compulsory and the fee is counted once. Compare two different priorities.
export function proteinOptions(raw, context, input) {
  const items = effectiveItems(raw, context.pantry);
  const item = byId(items, input.itemId, 'shopping-list item');
  const brand = label(input.brand, 'brand', 48);
  if (
    item.unit !== 'g' ||
    (item.allowedBrands.length && !item.allowedBrands.some((b) => normal(b) === normal(brand)))
  ) {
    throw fail(400, 'Choose an approved brand sold by weight.');
  }
  const density = integer(input.proteinMgPer100G, 'label protein in milligrams', 1, 100_000);
  const target = integer(input.targetMg, 'wanted protein in milligrams', 1, 1_000_000);
  const stock = Math.floor(context.pantry.find((p) => p.id === item.pantryItemId)?.quantityG ?? 0);
  const wanted = Math.max(item.needed, Math.ceil((target * 100) / density));
  if (stock + wanted > maxQuantity.g)
    throw fail(400, 'This target exceeds the supported shopping quantity. Choose a smaller target.');
  const budget = fundedGroceries(context.summary);
  let goal = null,
    within = null;
  for (const store of raw.stores) {
    const others = items.filter((entry) => entry.id !== item.id && entry.needed > 0);
    const fixed = compare(store, [...others, { ...item, needed: 1, allowedBrands: [brand] }], context);
    if (!fixed.eligible) continue;
    const base = fixed.totalPaise - fixed.lines.at(-1).costPaise;
    const offers = store.offers.filter(
      (o) =>
        o.itemId === item.id &&
        normal(o.brand) === normal(brand) &&
        o.availablePacks > 0 &&
        recent(o.observedOn, context.today),
    );
    const { costs, unit } = packCosts(offers, wanted);
    function option(need) {
      const line = priceLine({ ...item, needed: need, allowedBrands: [brand] }, store, context.today);
      if (line.issue) return null;
      return {
        storeId: store.id,
        storeName: store.name,
        totalPaise: base + line.costPaise,
        quantity: Math.max(item.quantity, stock + need),
        purchasedG: line.purchased,
        proteinG: (line.purchased * density) / 100_000,
      };
    }
    if (Number.isFinite(costs.at(-1))) {
      const candidate = option(wanted);
      if (candidate && (!goal || candidate.totalPaise < goal.totalPaise)) goal = candidate;
    }
    const index = costs.findLastIndex((cost) => base + cost <= budget);
    const need = Math.min(wanted, index * unit);
    if (need < Math.max(1, item.needed)) continue;
    const candidate = option(need);
    if (!candidate) continue;
    const score = Math.min(target, (candidate.purchasedG * density) / 100);
    const previous = within ? Math.min(target, (within.purchasedG * density) / 100) : -1;
    if (score > previous || (score === previous && candidate.totalPaise < within.totalPaise))
      within = candidate;
  }
  return { budgetPaise: budget, goal, within };
}

function effectiveItems(raw, pantry) {
  return raw.items.map((item) => {
    const stock = item.pantryItemId ? pantry.find((entry) => entry.id === item.pantryItemId) : null;
    // Shop quantities are whole grams. Round the amount still needed up.
    const pantryUsed = Math.min(item.quantity, stock?.quantityG ?? 0);
    return {
      ...item,
      pantryUsed,
      pantryName: stock?.name ?? null,
      needed: Math.ceil(item.quantity - pantryUsed),
    };
  });
}

function priceLine(item, store, today) {
  const offers = store.offers.filter((offer) => offer.itemId === item.id);
  const brands = item.allowedBrands.map(normal);
  const matching = offers.filter((offer) => !brands.length || brands.includes(normal(offer.brand)));
  const fresh = matching.filter((offer) => recent(offer.observedOn, today));
  const stocked = fresh.filter((offer) => offer.availablePacks !== null && offer.availablePacks > 0);
  const chosen = choosePacks(stocked, item.needed);
  let issue = null;
  if (!offers.length) issue = 'No pack quoted';
  else if (!matching.length) issue = 'Brand outside your list';
  else if (!fresh.length) issue = 'Quote needs refreshing';
  else if (!chosen)
    issue = fresh.some((offer) => offer.availablePacks === null)
      ? 'Available packs unconfirmed'
      : 'Too few packs in stock';
  const packs = (chosen ?? []).map(({ offer, count }) => ({
    offerId: offer.id,
    brand: offer.brand,
    packSize: offer.packSize,
    count,
    pricePaise: offer.pricePaise,
    observedOn: offer.observedOn,
    variantId: offer.variantId,
  }));
  return {
    itemId: item.id,
    name: item.name,
    unit: item.unit,
    needed: item.needed,
    packs,
    issue,
    purchased: packs.reduce((sum, pack) => sum + pack.packSize * pack.count, 0),
    costPaise: issue ? null : packs.reduce((sum, pack) => sum + pack.pricePaise * pack.count, 0),
  };
}

function compare(store, items, { today, plan, summary }) {
  const lines = items.filter((item) => item.needed > 0).map((item) => priceLine(item, store, today));
  const reasons = [];
  if (!lines.length)
    reasons.push(items.length ? 'Your pantry covers this list.' : 'Add an item to compare stores.');
  if (!plan.locality) reasons.push('Set your shopping locality in your plan.');
  else if (normal(store.locality) !== normal(plan.locality)) reasons.push('Outside your plan locality.');
  if (store.feePaise === null) reasons.push('Store fees are unconfirmed.');
  else if (!recent(store.feeObservedOn, today)) reasons.push('Store fees need a fresh quote.');
  const missing = lines.filter((line) => line.issue !== null).length;
  if (missing)
    reasons.push(
      `${missing} ${missing === 1 ? 'item needs' : 'items need'} a matching, current stock quote.`,
    );
  const subtotalPaise = lines.reduce((sum, line) => sum + (line.costPaise ?? 0), 0);
  const eligible = reasons.length === 0;
  const totalPaise = eligible ? subtotalPaise + store.feePaise : null;
  return {
    storeId: store.id,
    storeName: store.name,
    locality: store.locality,
    feePaise: store.feePaise,
    feeObservedOn: store.feeObservedOn,
    lines,
    matchedCount: lines.length - missing,
    reasons,
    eligible,
    subtotalPaise,
    totalPaise,
    remainingGroceryPaise: eligible ? fundedGroceries(summary) - totalPaise : null,
  };
}

function cartLink(host, lines) {
  if (!host) return null;
  const variants = new Map();
  for (const line of lines) {
    for (const pack of line.packs) {
      if (!pack.variantId) return null;
      variants.set(pack.variantId, (variants.get(pack.variantId) ?? 0) + pack.count);
    }
  }
  const packs = [...variants].map(([id, count]) => `${id}:${count}`).join(',');
  // Shopify's documented storefront parameter opens cart review.
  return packs ? `https://${host}/cart/${packs}?storefront=true` : null;
}

function cartDetails(comparison, store) {
  return {
    storeId: comparison.storeId,
    storeName: comparison.storeName,
    locality: comparison.locality,
    feePaise: comparison.feePaise,
    feeObservedOn: comparison.feeObservedOn,
    subtotalPaise: comparison.subtotalPaise,
    totalPaise: comparison.totalPaise,
    lines: comparison.lines,
    merchantHost: store.merchantHost,
    handoffUrl: cartLink(store.merchantHost, comparison.lines),
  };
}

export function viewBasket(raw, context) {
  const basket = raw ?? { items: [], stores: [], cart: null };
  const items = effectiveItems(basket, context.pantry ?? []);
  const comparisons = basket.stores.map((store) => compare(store, items, context));
  const eligible = comparisons.filter((candidate) => candidate.eligible);
  const min = Math.min(...eligible.map((candidate) => candidate.totalPaise));
  let cart = null;
  if (basket.cart) {
    const { createdOn, ...saved } = basket.cart;
    const comparison = eligible.find((candidate) => candidate.storeId === saved.storeId);
    const current = Boolean(
      comparison &&
      JSON.stringify(saved) ===
        JSON.stringify(cartDetails(comparison, byId(basket.stores, saved.storeId, 'store'))),
    );
    cart = { ...saved, createdOn, current };
  }
  return {
    items,
    stores: basket.stores,
    comparisons,
    comparableStoreCount: eligible.length,
    lowestStoreIds: eligible
      .filter((candidate) => candidate.totalPaise === min)
      .map((candidate) => candidate.storeId),
    quoteDays,
    cart,
    fundedGroceryPaise: fundedGroceries(context.summary),
  };
}

export function createBasket({ demo, today, pantry = [] }) {
  const basket = { items: [], stores: [], cart: null };
  if (!demo) return basket;
  const riceStock = pantry.find((entry) => entry.name === 'Sona masoori rice');
  const items = [
    {
      name: 'Sona masoori rice',
      unit: 'g',
      quantity: riceStock ? 2_200 : 1_200,
      pantryItemId: riceStock?.id ?? null,
    },
    { name: 'Toor dal', unit: 'g', quantity: 500 },
    { name: 'Plain curd', unit: 'g', quantity: 400 },
    { name: 'Bananas', unit: 'pcs', quantity: 6 },
  ].map((item) => ({ id: randomUUID(), allowedBrands: [], pantryItemId: null, ...item }));
  const ago = (days) => new Date(Date.parse(today) - days * oneDay).toISOString().slice(0, 10);
  // All shop names, brands, stock counts and rates here are illustrative.
  const samples = [
    {
      name: 'Grove Provisions',
      fee: 1800,
      data: [
        [0, 1000, 6800],
        [0, 250, 1900],
        [1, 500, 7800],
        [2, 400, 3600],
        [3, 6, 4200],
      ],
    },
    {
      name: 'Market Lane Grocers',
      fee: 0,
      data: [
        [0, 500, 3500],
        [0, 1000, 7400],
        [1, 500, 8600],
        [2, 200, 2000],
        [3, 3, 2400],
      ],
    },
    {
      name: 'Rain Tree Stores',
      fee: 1000,
      data: [
        [0, 1000, 6600],
        [1, 500, 7300],
        [2, 400, 3500],
        [3, 6, 4100],
      ],
    },
  ];
  basket.items = items;
  basket.stores = samples.map((sample, index) => ({
    id: randomUUID(),
    name: sample.name,
    locality: 'Bengaluru',
    feePaise: sample.fee,
    feeObservedOn: ago(index),
    merchantHost: null,
    offers: sample.data.map(([which, packSize, pricePaise]) => ({
      id: randomUUID(),
      itemId: items[which].id,
      brand: which === 3 ? 'Loose' : 'House label',
      packSize,
      pricePaise,
      availablePacks: 8,
      observedOn: ago(index === 2 && which === 3 ? 10 : index),
      variantId: null,
    })),
  }));
  return basket;
}

function saveItem(raw, input, context) {
  const prior = input.id == null ? null : byId(raw.items, input.id, 'item');
  const name = label(input.name, 'product name');
  const unit = input.unit;
  if (!Object.hasOwn(maxQuantity, unit)) throw fail(400, 'Choose grams, millilitres or pieces.');
  const quantity = integer(input.quantity, 'target quantity', 1, maxQuantity[unit]);
  if (raw.items.some((item) => item !== prior && normal(item.name) === normal(name))) {
    throw fail(409, 'This product already has a shopping-list entry. Edit its quantity.');
  }
  const brands = input.allowedBrands ?? [];
  if (!Array.isArray(brands) || brands.length > 8) throw fail(400, 'Choose up to eight acceptable brands.');
  const allowedBrands = brands.map((brand) => label(brand, 'brand', 48));
  const pantryItemId = input.pantryItemId || null;
  if (pantryItemId) {
    if (unit !== 'g' || !(context.pantry ?? []).some((item) => item.id === pantryItemId)) {
      throw fail(400, 'Link an existing pantry item measured in grams.');
    }
    if (raw.items.some((item) => item !== prior && item.pantryItemId === pantryItemId)) {
      throw fail(409, 'Another shopping-list item already uses this pantry stock.');
    }
  }
  if (prior && (prior.unit !== unit || normal(prior.name) !== normal(name))) {
    for (const store of raw.stores) store.offers = store.offers.filter((offer) => offer.itemId !== prior.id);
  }
  put(raw.items, prior, { name, unit, quantity, allowedBrands, pantryItemId }, 24, 'items');
}

function saveStore(raw, input, today) {
  const prior = input.id == null ? null : byId(raw.stores, input.id, 'store');
  const name = label(input.name, 'store name');
  const locality = label(input.locality, 'store locality', 120);
  if (
    raw.stores.some(
      (store) =>
        store !== prior && normal(store.name) === normal(name) && normal(store.locality) === normal(locality),
    )
  ) {
    throw fail(409, 'This store already has a quote in this locality.');
  }
  const feePaise =
    input.feePaise == null ? null : integer(input.feePaise, 'store fees in paise', 0, maxPaise);
  const feeObservedOn = observedDate(input.feeObservedOn, today);
  const host = merchantHost(input.merchantHost);
  const changedShop =
    prior && (normal(prior.name) !== normal(name) || normal(prior.locality) !== normal(locality));
  // Pack prices and merchant variant IDs belong to the store that supplied them.
  let offers = changedShop || !prior ? [] : prior.offers;
  if (prior && prior.merchantHost !== host) offers = offers.map((offer) => ({ ...offer, variantId: null }));
  put(
    raw.stores,
    prior,
    { name, locality, feePaise, feeObservedOn, merchantHost: host, offers },
    8,
    'stores',
  );
}

function saveOffer(raw, input, today) {
  const store = byId(raw.stores, input.storeId, 'store');
  const item = byId(raw.items, input.itemId, 'shopping-list item');
  const prior = input.id == null ? null : byId(store.offers, input.id, 'pack quote');
  const brand = label(input.brand, 'brand', 48, true);
  const packSize = integer(input.packSize, 'pack size', 1, maxQuantity[item.unit]);
  const pricePaise = integer(input.pricePaise, 'pack price in paise', 1, maxPaise);
  const availablePacks =
    input.availablePacks == null ? null : integer(input.availablePacks, 'available packs', 0, 100_000);
  const observedOn = observedDate(input.observedOn, today);
  const variant = variantId(input.variantId);
  if (
    prior &&
    variant &&
    variant === prior.variantId &&
    (prior.itemId !== item.id || prior.packSize !== packSize || normal(prior.brand) !== normal(brand))
  ) {
    throw fail(400, 'This pack changed. Clear the old variant ID or enter the ID for the new pack.');
  }
  if (variant && !store.merchantHost)
    throw fail(400, 'Set the store’s Shopify domain before adding a variant ID.');
  if (
    store.offers.some(
      (offer) =>
        offer !== prior &&
        ((offer.itemId === item.id && normal(offer.brand) === normal(brand) && offer.packSize === packSize) ||
          (variant && offer.variantId === variant)),
    )
  ) {
    throw fail(409, 'This store already has that pack. Edit its existing quote.');
  }
  if (store.offers.filter((offer) => offer !== prior && offer.itemId === item.id).length >= 10) {
    throw fail(422, 'Each store can quote up to ten pack options per product.');
  }
  put(
    store.offers,
    prior,
    { itemId: item.id, brand, packSize, pricePaise, availablePacks, observedOn, variantId: variant },
    240,
    'pack quotes',
  );
}

export function applyBasketAction(raw, action, input, context) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail(400, 'Enter a basket change.');
  switch (action) {
    case 'basket.item.save':
      return saveItem(raw, input, context);
    case 'basket.item.remove': {
      const item = byId(raw.items, input.id, 'item');
      raw.items = raw.items.filter((entry) => entry !== item);
      for (const store of raw.stores) store.offers = store.offers.filter((offer) => offer.itemId !== item.id);
      return;
    }
    case 'basket.store.save':
      return saveStore(raw, input, context.today);
    case 'basket.store.remove': {
      const store = byId(raw.stores, input.id, 'store');
      raw.stores = raw.stores.filter((entry) => entry !== store);
      return;
    }
    case 'basket.quote.save':
      return saveOffer(raw, input, context.today);
    case 'basket.quote.remove': {
      const store = byId(raw.stores, input.storeId, 'store');
      const offer = byId(store.offers, input.id, 'pack quote');
      store.offers = store.offers.filter((entry) => entry !== offer);
      return;
    }
    case 'basket.cart.build': {
      const store = byId(raw.stores, input.storeId, 'store');
      const comparison = compare(store, effectiveItems(raw, context.pantry ?? []), context);
      if (!comparison.eligible)
        throw fail(409, 'A cart needs a complete, current local quote including fees.');
      raw.cart = { createdOn: context.today, ...cartDetails(comparison, store) };
      return;
    }
    case 'basket.cart.clear':
      raw.cart = null;
      return;
    default:
      throw fail(404, 'Unknown basket action.');
  }
}
