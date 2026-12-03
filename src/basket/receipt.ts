import { dateLabel, money } from '../utils.ts';
import type { Cart, Pack, Unit } from './types';

export function amount(value: number, unit: Unit) {
  return value.toLocaleString('en-IN') + ' ' + (value === 1 && unit === 'pcs' ? 'pc' : unit);
}

export function checkedOn(date: string) {
  return dateLabel(date, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function packLabel(pack: Pack, unit: Unit) {
  return (
    pack.count +
    ' × ' +
    amount(pack.packSize, unit) +
    (pack.brand ? ' · ' + pack.brand : '') +
    ' · ' +
    money(pack.pricePaise) +
    ' each'
  );
}

export function cartText(cart: Cart, demo: boolean) {
  return [
    cart.storeName + ' · ' + cart.locality,
    'Saved ' + checkedOn(cart.createdOn) + ' · ' + (demo ? 'Sample prices' : 'Your recorded prices'),
    cart.current
      ? 'Check prices and stock at the store.'
      : 'Outdated cart. Check the latest quote before shopping.',
    '',
    ...cart.lines.flatMap((line) => [
      line.name + ' · Need ' + amount(line.needed, line.unit) + ' · ' + money(line.costPaise),
      ...line.packs.map(
        (pack) => '[ ] ' + packLabel(pack, line.unit) + ' · Checked ' + checkedOn(pack.observedOn),
      ),
      '',
    ]),
    'Items ' + money(cart.subtotalPaise),
    'Fees ' + money(cart.feePaise) + ' · Checked ' + checkedOn(cart.feeObservedOn),
    'Estimated total ' + money(cart.totalPaise),
    '',
  ].join('\n');
}

export function downloadCart(cart: Cart, demo: boolean) {
  const text = cartText(cart, demo);
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'rema-shopping-' + cart.createdOn + '.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
