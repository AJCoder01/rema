import { useEffect, useRef, useState } from 'react';
import { money, signedMoney } from '../utils';

interface AnimatedMoneyProps {
  paise: number;
  signed?: boolean;
  sculpted?: boolean;
  className?: string;
}

export default function AnimatedMoney({
  paise,
  signed = false,
  sculpted = false,
  className,
}: AnimatedMoneyProps) {
  const [display, setDisplay] = useState(paise);
  const current = useRef(paise);

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || current.current === paise) {
      current.current = paise;
      setDisplay(paise);
      return;
    }

    const from = current.current;
    const delta = paise - from;
    const start = performance.now();
    const duration = 260;
    let frame = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + delta * eased);
      current.current = next;
      setDisplay(next);
      if (t < 1) {
        frame = requestAnimationFrame(step);
      } else {
        current.current = paise;
        setDisplay(paise);
      }
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [paise]);

  if (sculpted) {
    const neg = signed && display < 0;
    const absPaise = Math.abs(display);
    const whole = Math.floor(absPaise / 100).toLocaleString('en-IN');
    const rem = String(absPaise % 100).padStart(2, '0');
    return (
      <span className={'money-sculpted' + (className ? ' ' + className : '')}>
        <span className="money-sym">{neg ? '−₹' : '₹'}</span>
        <span className="money-whole">{whole}</span>
        <span className="money-dec">.{rem}</span>
      </span>
    );
  }

  return <span className={className}>{signed ? signedMoney(display) : money(Math.abs(display))}</span>;
}
