import test from 'node:test';
import assert from 'node:assert/strict';
import { inferCategory, parsePaymentText } from '../src/features/receipt-reader.ts';
import { sanitizeCsvCell } from '../src/utils.ts';

const today = '2026-12-06';

test('parses HDFC/ICICI UPI debit SMS while ignoring available balance', () => {
  const sms =
    'Rs.340.50 debited from A/c **4821 on 06-12-26 to VPA thirdwave.coffee@okicici (UPI Ref 634012891). Avl Bal Rs 24,510.00.';
  const draft = parsePaymentText(sms, today);
  assert.equal(draft.amountPaise, 34_050);
  assert.equal(draft.title, 'Thirdwave Coffee');
  assert.equal(draft.date, '2026-12-06');
  assert.equal(draft.category, 'food');
});

test('parses Google Pay / PhonePe receipt text with rupee symbol and merchant name', () => {
  const ocr = 'Payment successful\nPaid ₹1,250 to MTR Lalbagh\n5 Dec 2026\nUPI Ref 123456789012';
  const draft = parsePaymentText(ocr, today);
  assert.equal(draft.amountPaise, 125_000);
  assert.equal(draft.title, 'MTR Lalbagh');
  assert.equal(draft.date, '2026-12-05');
  assert.equal(draft.category, 'food');
});

test('parses credit card spend alert and infers travel/bills/shopping categories', () => {
  const uber = parsePaymentText('INR 285.00 spent on Axis Card ending 1122 at Uber India on 04/12/2026', today);
  assert.equal(uber.amountPaise, 28_500);
  assert.equal(uber.title, 'Uber India');
  assert.equal(uber.date, '2026-12-04');
  assert.equal(uber.category, 'travel');

  const netflix = parsePaymentText('Debited by Rs 649 to Netflix India. Available balance: Rs 19,000', today);
  assert.equal(netflix.amountPaise, 64_900);
  assert.equal(netflix.category, 'bills');

  assert.equal(inferCategory('Myntra Fashion Order'), 'shopping');
  assert.equal(inferCategory('Random Hardware Store'), 'other');
});

test('handles OCR without rupee symbol, rejects future dates, and leaves ambiguous text empty', () => {
  const noSymbol = parsePaymentText('Paid 650 to Swiggy Instamart on 06-12-2026', today);
  assert.equal(noSymbol.amountPaise, 65_000);
  assert.equal(noSymbol.title, 'Swiggy Instamart');
  assert.equal(noSymbol.category, 'food');

  const future = parsePaymentText('Paid ₹120 to Chai Point on 25-12-2026', today);
  assert.equal(future.amountPaise, 12_000);
  assert.equal(future.date, null);

  const empty = parsePaymentText('Thanks for visiting!', today);
  assert.equal(empty.amountPaise, null);
  assert.equal(empty.title, null);
  assert.equal(empty.date, null);
});

test('neutralizes spreadsheet formula injection in CSV export cells', () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sanitizeCsvCell('+1+2'), "'+1+2");
  assert.equal(sanitizeCsvCell('@SUM(A1:A5)'), "'@SUM(A1:A5)");
  assert.equal(sanitizeCsvCell('-120.50'), '-120.50');
  assert.equal(sanitizeCsvCell('Coffee, Chai'), '"Coffee, Chai"');
});
