import type { CSSProperties } from 'react';
import { money } from '../utils';

export default function MoneyTotal({ paise }: { paise: number }) {
  const amount = money(Math.abs(paise));
  return (
    <div
      className={'budget-number' + (paise < 0 ? ' deficit' : '')}
      style={{ '--amount-length': amount.length } as CSSProperties}
    >
      {amount}
    </div>
  );
}
