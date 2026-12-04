import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBasketAction, createBasket, viewBasket } from '../server/basket.mjs';
import { cartText } from '../src/basket/receipt.ts';

const today = '2026-03-02';
function setup() {
  const context = {
    today,
    pantry: [],
    plan: { locality: 'South End' },
    summary: { groceryLeftPaise: 10_000 },
  };
  const basket = createBasket();
  const act = (action, input) => applyBasketAction(basket, 'basket.' + action, input, context);
  function item(fields = {}) {
    act('item.save', { name: 'Rice', unit: 'g', quantity: 500, ...fields });
    return basket.items.at(-1);
  }
  function store(fields = {}) {
    act('store.save', {
      name: 'Corner shop',
      locality: ' South   End ',
      feePaise: 0,
      feeObservedOn: today,
      ...fields,
    });
    return basket.stores.at(-1);
  }
  function offer(store, item, fields = {}) {
    act('quote.save', {
      storeId: store.id,
      itemId: item.id,
      packSize: 500,
      pricePaise: 2_500,
      availablePacks: 1,
      observedOn: today,
      ...fields,
    });
    return store.offers.at(-1);
  }
  return { act, context, item, store, offer, view: () => viewBasket(basket, context) };
}

test('a basket starts empty and only complete, current quotes qualify', () => {
  const { item, store, offer, view } = setup();
  assert.deepEqual(view().items, []);
  assert.deepEqual(view().stores, []);
  assert.deepEqual(view().lowestStoreIds, []);
  assert.equal(view().cart, null);
  const rice = item();
  offer(store(), rice);
  offer(store({ name: 'Second' }), rice);
  offer(store({ name: 'Older' }), rice, { observedOn: '2026-02-20' });
  assert.equal(view().comparableStoreCount, 2);
  assert.match(view().comparisons[2].lines[0].issue, /refresh/i);
  assert.equal(view().cart, null);
});

test('the least expensive in-stock pack mix agrees with exhaustive enumeration', () => {
  // Three sizes keep the independent oracle small. Cover remainders, ties,
  // oversupply and stocks large enough to exercise grouped pack counts.
  for (const sizes of [
    [3, 5, 7],
    [5, 10, 20],
    [6, 10, 14],
  ]) {
    for (const prices of [
      [4, 6, 9],
      [5, 10, 20],
      [7, 4, 11],
    ]) {
      for (const stock of [
        [1, 3, 2],
        [7, 2, 1],
        [0, 2, 4],
      ]) {
        const { item, store, offer, view, act } = setup();
        const rice = item();
        const shop = store();
        sizes.forEach((packSize, i) =>
          offer(shop, rice, { packSize, pricePaise: prices[i], availablePacks: stock[i] }),
        );
        for (let needed = 1; needed <= 100; needed += 3) {
          act('item.save', { ...rice, quantity: needed });
          let best = Infinity;
          for (let a = 0; a <= stock[0]; a++) {
            for (let b = 0; b <= stock[1]; b++) {
              for (let c = 0; c <= stock[2]; c++) {
                if (a * sizes[0] + b * sizes[1] + c * sizes[2] >= needed) {
                  best = Math.min(best, a * prices[0] + b * prices[1] + c * prices[2]);
                }
              }
            }
          }
          const quote = view().comparisons[0];
          const line = quote.lines[0];
          assert.equal(quote.totalPaise, Number.isFinite(best) ? best : null);
          if (quote.eligible) {
            assert.ok(line.purchased >= needed);
            for (const pack of line.packs)
              assert.ok(pack.count > 0 && pack.count <= stock[sizes.indexOf(pack.packSize)]);
          } else {
            assert.deepEqual(line.packs, []);
          }
        }
      }
    }
  }
});

test('only linked pantry grams reduce demand, once, rounding the amount to buy up', () => {
  const { context, item, store, view } = setup();
  context.pantry.push({ id: 'stock', name: 'Rice', quantityG: 299.125 });
  const rice = item({ pantryItemId: 'stock' });
  store();
  assert.equal(view().items[0].needed, 201);
  assert.equal(view().items[0].pantryUsed, 299.125);
  assert.throws(() => item({ name: 'More rice', pantryItemId: 'stock' }), { status: 409 });
  assert.throws(() => item({ name: 'Milk', unit: 'ml', pantryItemId: 'stock' }), { status: 400 });
  context.pantry[0].quantityG = 700;
  assert.equal(view().items[0].pantryUsed, rice.quantity);
  assert.deepEqual(view().comparisons[0].lines, []);
  assert.equal(view().comparisons[0].eligible, false);
  assert.deepEqual(view().lowestStoreIds, []);
  assert.equal(context.pantry[0].quantityG, 700);
});

test('never combines partial stores, even when their cheapest packs would cover every item together', () => {
  const { act, item, store, offer, view } = setup();
  const rice = item();
  const eggs = item({ name: 'Eggs', unit: 'pcs', quantity: 6 });
  const first = store();
  const second = store({ name: 'Other shop' });
  offer(first, rice);
  offer(second, eggs, { packSize: 6 });
  assert.equal(view().comparableStoreCount, 0);
  assert.deepEqual(view().lowestStoreIds, []);
  for (const comparison of view().comparisons) {
    assert.equal(comparison.totalPaise, null);
    assert.equal(comparison.remainingGroceryPaise, null);
    assert.equal(comparison.matchedCount, 1);
    assert.throws(() => act('cart.build', { storeId: comparison.storeId }), { status: 409 });
  }
});

test('fees count once, ties are preserved and a budget overrun stays visible', () => {
  const { item, store, offer, view } = setup();
  const rice = item();
  const one = store({ feePaise: 100 });
  const two = store({ name: 'Second' });
  const three = store({ name: 'Third', feePaise: 300 });
  offer(one, rice, { pricePaise: 9_901 });
  offer(two, rice, { pricePaise: 10_001 });
  offer(three, rice, { pricePaise: 9_800 });
  const result = view();
  assert.deepEqual(result.lowestStoreIds, [one.id, two.id]);
  assert.equal(result.comparisons[0].remainingGroceryPaise, -1);
  assert.equal(result.comparisons[2].totalPaise, 10_100);
});

test('locality, unknown fees and the seven-calendar-day boundary gate the whole total', () => {
  const { act, context, item, store, offer, view } = setup();
  const rice = item();
  const shop = store({ locality: 'south end', feeObservedOn: '2026-02-24' });
  offer(shop, rice, { observedOn: '2026-02-24' });
  assert.equal(view().comparisons[0].totalPaise, 2_500);
  context.today = '2026-03-03';
  let quote = view().comparisons[0];
  assert.equal(quote.totalPaise, null);
  assert.match(quote.reasons.join(' '), /fees.*fresh/i);
  assert.match(quote.lines[0].issue, /refresh/i);
  context.today = today;
  act('store.save', { ...shop, feePaise: null });
  assert.equal(view().comparisons[0].eligible, false);
  act('store.save', { ...shop, feePaise: 0 });
  context.plan.locality = 'North End';
  quote = view().comparisons[0];
  assert.equal(quote.totalPaise, null);
  assert.match(quote.reasons.join(' '), /locality/i);
  context.plan.locality = '';
  assert.equal(view().comparisons[0].eligible, false);
});

test('explicitly approved brands, confirmed stock and valid dates constrain pack choice', () => {
  const { act, item, store, offer, view } = setup();
  const rice = item({ allowedBrands: ['House label'] });
  const shop = store();
  offer(shop, rice, { brand: 'Different', pricePaise: 1 });
  assert.match(view().comparisons[0].lines[0].issue, /brand/i);
  const valid = offer(shop, rice, { brand: ' HOUSE   Label ', availablePacks: null });
  assert.match(view().comparisons[0].lines[0].issue, /unconfirmed/i);
  act('quote.save', { ...valid, storeId: shop.id, availablePacks: 0 });
  assert.match(view().comparisons[0].lines[0].issue, /too few/i);
  act('quote.save', { ...valid, storeId: shop.id, availablePacks: 1 });
  assert.equal(view().comparisons[0].totalPaise, 2_500);
  for (const observedOn of ['2026-02-29', '2026-03-03', '2026-2-20']) {
    assert.throws(() => offer(shop, rice, { observedOn, packSize: 200 }), { status: 400 });
  }
});

test('a cart snapshots the chosen store across changes and expiry until explicitly replaced or cleared', () => {
  const { act, context, item, store, offer, view } = setup();
  const rice = item();
  const a = store();
  const b = store({ name: 'Alternative' });
  const pack = offer(a, rice);
  offer(b, rice, { pricePaise: 1_500 });
  act('cart.build', { storeId: a.id });
  assert.equal(view().cart.current, true);
  context.today = '2026-03-09';
  assert.equal(view().cart.current, false);
  context.today = today;
  act('quote.save', { ...pack, storeId: a.id, pricePaise: 2_999 });
  assert.equal(view().cart.current, false);
  assert.equal(view().cart.totalPaise, 2_500);
  act('cart.build', { storeId: b.id });
  assert.equal(view().cart.storeId, b.id);
  act('store.remove', { id: b.id });
  assert.equal(view().cart.current, false);
  act('cart.clear', {});
  assert.equal(view().cart, null);
  assert.equal(view().items.length, 1);
});

test('store review requires an exact variant for every chosen pack and keeps long IDs intact', () => {
  const { act, item, store, offer, view } = setup();
  const rice = item({ quantity: 1_250 });
  const shop = store({ merchantHost: 'https://Corner-Shop.myshopify.com/' });
  const id = '99999999999999999999';
  offer(shop, rice, { availablePacks: 2, variantId: id });
  const small = offer(shop, rice, { packSize: 250, pricePaise: 1_500 });
  act('cart.build', { storeId: shop.id });
  assert.equal(view().cart.handoffUrl, null);
  act('quote.save', { ...small, storeId: shop.id, variantId: '123' });
  act('cart.build', { storeId: shop.id });
  assert.equal(
    view().cart.handoffUrl,
    'https://corner-shop.myshopify.com/cart/' + id + ':2,123:1?storefront=true',
  );
  assert.throws(
    () => act('quote.save', { ...small, storeId: shop.id, packSize: 1000, variantId: '123' }),
    /pack changed/,
  );
  act('store.save', { ...shop, merchantHost: 'new-shop.myshopify.com' });
  assert.ok(shop.offers.every((pack) => pack.variantId === null));
  assert.equal(view().cart.current, false);
  assert.throws(() => act('store.save', { ...shop, merchantHost: 'not-a-shop.example' }), { status: 400 });
  assert.throws(() => act('quote.save', { ...small, storeId: shop.id, variantId: '12.5' }), { status: 400 });
});

test('editing quantities preserves quotes while changing the product or removing it drops them', () => {
  const { act, item, store, offer } = setup();
  const rice = item();
  const shop = store();
  offer(shop, rice);
  act('item.save', { ...rice, quantity: 350 });
  assert.equal(shop.offers.length, 1);
  act('item.save', { ...rice, unit: 'ml' });
  assert.equal(shop.offers.length, 0);
  offer(shop, rice);
  act('item.remove', { id: rice.id });
  assert.equal(shop.offers.length, 0);
});

test('downloaded lists show price provenance, pack counts, fees, dates and outdated status', () => {
  const { act, item, store, offer, view } = setup();
  const rice = item({ quantity: 900 });
  const shop = store({ feePaise: 125 });
  offer(shop, rice, { availablePacks: 2, brand: 'House label' });
  act('cart.build', { storeId: shop.id });
  const text = cartText(view().cart);
  assert.match(text, /Your recorded prices/);
  assert.match(text, /2 × 500 g · House label/);
  assert.match(text, /Fees ₹1.25/);
  assert.match(text, /Estimated total ₹51.25/);
  assert.match(text, /2026/);
  act('item.remove', { id: rice.id });
  assert.match(cartText(view().cart), /Outdated cart/);
});
