import type { Category } from './types';

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const money = (paise: number) => rupees.format(paise / 100);
export function toPaise(value: FormDataEntryValue | null) {
  const raw = String(value ?? '').trim();
  if (!raw) return 0;
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(raw))
    throw new Error('Enter an amount in rupees with up to two decimal places.');
  const [whole, decimal = ''] = raw.split('.');
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
}
export function dateLabel(
  value: string,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
) {
  return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: 'UTC' }).format(
    new Date(value + 'T12:00:00Z'),
  );
}
export function offsetDate(value: string, days: number) {
  const date = new Date(value + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export const categoryLabel: Record<Category, string> = {
  grocery: 'Groceries',
  outing: 'Outings',
  bills: 'Bills',
  other: 'Other',
};
export function downloadJson(value: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
