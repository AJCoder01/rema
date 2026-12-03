import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNutritionLabel, readNutritionLabel } from '../src/features/label-reader.ts';

test('a single weight column accepts decimal commas, the unit in a heading, and a separate daily percentage', () => {
  const text = 'Nutrition per 100 g\nServing size 1 pot (125 grams)\nProtein (g) 3,5  7%';
  assert.deepEqual(parseNutritionLabel(text), { text, servingG: 125, protein: 3.5, basis: 'per100' });
});

test('pack servings and genuine zero values stay distinct from missing data', () => {
  const text = 'Serving size: 42.5 g\nAmount per serving\nTotal protein: 0g';
  assert.deepEqual(parseNutritionLabel(text), { text, servingG: 42.5, protein: 0, basis: 'perServing' });
  assert.equal(parseNutritionLabel('Per serving\nProtein 9g').servingG, null);
  assert.equal(
    parseNutritionLabel('Serving size 100 g\nServing size 80 g\nPer serving\nProtein 5g').servingG,
    null,
  );
});

test('an explicit unit and basis on the protein row can disambiguate surrounding text', () => {
  const text = 'Serving size (80g)\nAmount per serving\nProtein 5g/100g';
  assert.deepEqual(parseNutritionLabel(text), { text, servingG: 80, protein: 5, basis: 'per100' });
});

test('ambiguous, unitless, impossible and threshold values require manual entry', () => {
  for (const text of [
    '',
    'Protein 12 g',
    'Per 100 ml\nProtein 3.2g',
    'Per 100 g\nProtein 12',
    'Per 100 g\nProtein <1 g',
    'Per serving\nProtein -2 g',
    'Per serving\nProtein 5%',
    'Per 100 g\nProtein 120 g',
    'Serving size 10g\nPer serving\nProtein 20g',
    'Per 100 g | Per serving\nProtein 12 g',
    'Per 100 g\nProtein 12 g 6 g',
    'Per serving\nProtein 5 g\nProtein 11 g',
    'Per serving\nProtein 120 mg',
  ]) {
    const result = parseNutritionLabel(text);
    assert.equal(result.protein, null, text);
    assert.equal(result.basis, null, text);
  }
});

test('cancelled, unsupported and empty files fail before image decoding or OCR starts', async () => {
  const skip = () => assert.fail('OCR should not start');
  const signal = new AbortController().signal;
  const unsupported = new File(['text'], 'label.svg', { type: 'image/svg+xml' });
  await assert.rejects(readNutritionLabel(unsupported, AbortSignal.abort(), skip), { name: 'AbortError' });
  await assert.rejects(readNutritionLabel(unsupported, signal, skip), /JPEG, PNG or WebP/);
  await assert.rejects(
    readNutritionLabel(new File([], 'label.png', { type: 'image/png' }), signal, skip),
    /16 MB/,
  );
});
