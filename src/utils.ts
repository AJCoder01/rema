import type { Category } from './types';

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const money = (paise: number) => rupees.format(paise / 100);

export const signedMoney = (paise: number) =>
  paise < 0 ? '−' + money(Math.abs(paise)) : money(paise);

export function toPaise(value: FormDataEntryValue | null) {
  const raw = String(value ?? '').trim();
  if (!raw) return 0;
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(raw)) {
    throw new Error('Enter an amount in rupees with up to two decimal places.');
  }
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

export function ordinalDay(day: number) {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  const mod10 = day % 10;
  if (mod10 === 1) return `${day}st`;
  if (mod10 === 2) return `${day}nd`;
  if (mod10 === 3) return `${day}rd`;
  return `${day}th`;
}

export function nextPaydayEndDate(today: string, payday: number) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const dom = Number(today.slice(8, 10));
  let y = year;
  let m = month;
  if (dom >= payday) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  const next = new Date(Date.UTC(y, m - 1, payday, 12, 0, 0));
  next.setUTCDate(next.getUTCDate() - 1);
  return next.toISOString().slice(0, 10);
}

export const categoryLabel: Record<Category, string> = {
  food: 'Food & Dining',
  travel: 'Travel & Commute',
  shopping: 'Shopping & Fun',
  bills: 'Bills & Fixed',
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

export function sanitizeCsvCell(cell: string): string {
  const text = String(cell ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) unless plain signed number.
  const safe =
    /^[=+\-@\t\r]/.test(text) && !/^-\d+(?:\.\d+)?$/.test(text) ? "'" + text : text;
  return /[",\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

export function downloadCsv(rows: string[][], name: string) {
  const csv = rows.map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
