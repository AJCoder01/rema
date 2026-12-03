import test from 'node:test';
import assert from 'node:assert/strict';
import { gramLabel, nextPortions, proteinIn, proteinPer100 } from '../src/features/meal-choices.ts';

const food = (name, proteinPer100G, servingG = 100, quantityG = 500) => ({
  id: name,
  name,
  proteinPer100G,
  servingG,
  quantityG,
});

test('the printed serving and the portion eaten can have different weights', () => {
  const per100 = proteinPer100(5, 125);
  assert.equal(per100, 4);
  assert.equal(proteinIn(150, per100), 6);
  assert.equal(proteinIn(150, 8), 12);
  assert.equal(proteinIn(150, null), null);
  assert.equal(proteinPer100(0, 125), 0);
  assert.equal(proteinPer100(4, 30), 13.333);
  assert.equal(proteinIn(33.333, 13.333), 4.444);
  assert.equal(gramLabel(0.001), '0.001 g');
});

test('invalid protein conversions stay unknown', () => {
  for (const [protein, grams] of [
    [1, 0],
    [0, 0],
    [-2, 100],
    [101, 100],
    [NaN, 100],
    [3, Infinity],
    [0.001, 1000],
  ]) {
    assert.equal(proteinPer100(protein, grams), null);
  }
});

test('prefer one suitable portion and cap a serving at what is actually left', () => {
  const yogurt = food('Yogurt', 8, 150, 75);
  const oats = food('Oats', 12, 40);
  assert.deepEqual(nextPortions([yogurt, oats], 5), [{ item: yogurt, grams: 75, proteinG: 6 }]);
  assert.deepEqual(nextPortions([yogurt, oats], 4.8), [{ item: oats, grams: 40, proteinG: 4.8 }]);
  assert.equal(yogurt.quantityG, 75);
});

test('two different portions can cover the gap more closely than choosing the largest first', () => {
  const stock = [food('A', 9), food('B', 6), food('C', 4), food('D', 3)];
  assert.deepEqual(
    nextPortions(stock, 10).map((p) => p.item.name),
    ['B', 'C'],
  );
  assert.deepEqual(
    nextPortions(stock, 21).map((p) => p.item.name),
    ['A', 'B'],
  );
  assert.deepEqual(
    stock.map((item) => item.name),
    ['A', 'B', 'C', 'D'],
  );
});

test('avoid unsupported suggestions when protein, stock or a positive goal gap is missing', () => {
  const empty = [food('Unknown', null), food('Gone', 12, 40, 0), food('Zero', 0)];
  assert.deepEqual(nextPortions(empty, 5), []);
  const stock = [...empty, food('Oats', 12, 40)];
  for (const gap of [0, -1, NaN, Infinity]) assert.deepEqual(nextPortions(stock, gap), []);
  assert.equal(nextPortions(stock, 25).length, 1);
});
