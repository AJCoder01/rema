import { useEffect, useRef, useState } from 'react';
import { money, signedMoney } from '../utils';

interface AnimatedMoneyProps {
  paise: number;
  signed?: boolean;
  className?: string;
}

export default function AnimatedMoney({ paise, signed = false, className }: AnimatedMoneyProps) {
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
    const duration = 240;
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

  return <span className={className}>{signed ? signedMoney(display) : money(Math.abs(display))}</span>;
}
