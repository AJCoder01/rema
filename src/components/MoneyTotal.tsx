import type { CSSProperties } from 'react';
import AnimatedMoney from './AnimatedMoney';
import { money } from '../utils';

export default function MoneyTotal({
  paise,
  tone,
}: {
  paise: number;
  tone?: 'mint' | 'deficit';
}) {
  const amount = money(Math.abs(paise));
  const cls =
    'budget-number' +
    (tone === 'deficit' || paise < 0 ? ' deficit' : tone === 'mint' ? ' mint' : '');
  return (
    <div className={cls} style={{ '--amount-length': amount.length } as CSSProperties}>
      <AnimatedMoney paise={paise} />
    </div>
  );
}
