import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import AnimatedMoney from './AnimatedMoney';
import { MusicButton } from './Music';
import { money } from '../utils';
import './setup.css';

export function isCoverSection(hash: string) {
  return ['#setup-title', '#guide', '#privacy', '#top'].includes(hash);
}

export function Brand() {
  return (
    <span className="wordmark">
      rema<i>.</i>
    </span>
  );
}

const DEMO_BALANCE_PAISE = 1_800_000;
const DEMO_PROTECTED_PAISE = 950_000;
const DEMO_FLEXIBLE_PAISE = DEMO_BALANCE_PAISE - DEMO_PROTECTED_PAISE;
const DEMO_DAYS = 15;
const DEMO_DAILY_START = Math.floor(DEMO_FLEXIBLE_PAISE / DEMO_DAYS);

const DEMO_PRESETS = [
  { label: 'No spend', paise: 0 },
  { label: '₹120 Coffee', paise: 12_000 },
  { label: '₹850 Dinner', paise: 85_000 },
  { label: '₹2,400 ÷ 4 Split', paise: 60_000 },
  { label: '₹4,200 Sneakers', paise: 420_000 },
];

/**
 * 15-day daily pace tape: Day 1 highlights today's spend against the daily allowance,
 * while Days 2-15 rise or fall together to show how today's choice ripples until payday.
 */
function PaydayTape({
  spendPaise,
  tomorrowPace,
  toneCls,
}: {
  spendPaise: number;
  tomorrowPace: number;
  toneCls: 'ok' | 'tight' | 'over';
}) {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const ceiling = Math.max(DEMO_DAILY_START * 1.38, tomorrowPace * 1.18, 78_000);
  const baselinePct = Math.min(100, Math.round((DEMO_DAILY_START / ceiling) * 100));
  const futurePct = Math.max(4, Math.min(100, Math.round((tomorrowPace / ceiling) * 100)));
  const todayLeft = Math.max(0, DEMO_DAILY_START - spendPaise);
  const todayPct = Math.max(5, Math.min(100, Math.round((todayLeft / ceiling) * 100)));

  const activeDay = hoveredDay ?? 1;
  const activeCaption =
    activeDay === 1
      ? `Day 1 (Today) · ${spendPaise === 0 ? `${money(DEMO_DAILY_START)} untouched` : `${money(spendPaise)} tested against ${money(DEMO_DAILY_START)} limit`}`
      : `Day ${activeDay} · ${money(tomorrowPace)}/day projected pace`;

  return (
    <div className="pace-tape" onMouseLeave={() => setHoveredDay(null)}>
      <div className="pace-tape-head">
        <span>15-day daily pace tape</span>
        <span className="pace-tape-readout">{activeCaption}</span>
      </div>
      <div className="pace-bars" role="img" aria-label="15-day daily pace bar comparison">
        <div className="pace-track">
          <div className="pace-baseline" style={{ bottom: `${baselinePct}%` }} aria-hidden="true" />
          {Array.from({ length: DEMO_DAYS }, (_, idx) => {
            const day = idx + 1;
            const isToday = day === 1;
            const height = isToday ? todayPct : futurePct;
            const isSelected = activeDay === day;
            return (
              <button
                key={day}
                type="button"
                className={
                  'pace-col' +
                  (isToday ? ` is-today is-${toneCls}` : '') +
                  (isSelected ? ' is-selected' : '')
                }
                aria-label={isToday ? 'Today' : `Day ${day}`}
                onMouseEnter={() => setHoveredDay(day)}
                onFocus={() => setHoveredDay(day)}
              >
                <span className="pace-bar" style={{ height: `${height}%` }} />
                <small>{day === 1 ? 'D1' : day === 8 ? 'D8' : day === 15 ? '15' : ''}</small>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function DaybookCover({ children }: { children?: ReactNode }) {
  const starting = children != null;
  const daybook = starting ? '#setup-title' : '#/today';
  const top = starting ? 'top' : '/about';
  const guideId = starting ? 'guide' : '/about?section=guide';
  const privacy = starting ? 'privacy' : '/about?section=privacy';
  const [menu, setMenu] = useState(false);
  const [demoSpendPaise, setDemoSpendPaise] = useState(12_000);
  const toggle = useRef<HTMLButtonElement>(null);
  const followFragment = useRef(Boolean(window.location.hash));

  useEffect(() => {
    if (!followFragment.current) return;
    followFragment.current = false;
    const section = document.getElementById(window.location.hash.slice(1)) ?? document.getElementById(top);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }, [top]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        toggle.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !toggle.current?.closest('header')?.contains(event.target)) close();
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('hashchange', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('hashchange', close);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);

  const remainingFlex = DEMO_FLEXIBLE_PAISE - demoSpendPaise;
  const safeTodayAfter = DEMO_DAILY_START - demoSpendPaise;
  const tomorrowPace = Math.floor(Math.max(0, remainingFlex) / (DEMO_DAYS - 1));

  const tone: { cls: 'ok' | 'tight' | 'over'; label: string } =
    remainingFlex < 0
      ? { cls: 'over', label: 'Dips into protected reserve' }
      : safeTodayAfter >= 0
        ? { cls: 'ok', label: 'Fits today’s safe limit' }
        : { cls: 'tight', label: 'Adjusts tomorrow’s pace' };

  return (
    <main className="setup minimal-page">
      <header
        className={'cover-header' + (menu ? ' expanded' : '')}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMenu(false);
        }}
      >
        <div className="cover-header-inner">
          <a className="brand" href={'#' + top} onClick={() => setMenu(false)} aria-label="Rema home">
            <Brand />
          </a>
          <nav id="cover-nav" aria-label="About Rema" onClick={() => setMenu(false)}>
            <a href={daybook}>Daybook</a>
            <a href={'#' + guideId}>How it works</a>
            <a href={'#' + privacy}>Privacy</a>
          </nav>
          <div className="cover-tools">
            <MusicButton />
            <a href={daybook} className="button primary cover-start" onClick={() => setMenu(false)}>
              {starting ? 'Get started' : 'Open daybook'}
            </a>
          </div>
          <button
            ref={toggle}
            className="menu-toggle"
            type="button"
            aria-expanded={menu}
            aria-controls="cover-nav"
            aria-label={menu ? 'Close menu' : 'Open menu'}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>

      <section className="hero-block" aria-label="Introduction" id={top} tabIndex={-1}>
        <div className="hero-lead">
          <span className="issue-tag">Daily cashflow · Payday ledger</span>
          <h1>
            Know what’s safe to spend <em>today.</em>
          </h1>
          <p>
            Set aside rent, fixed bills, and savings first. Rema divides what is left across the days until
            payday, and lets you test a purchase or bill split before you pay.
          </p>
          <div className="hero-actions">
            <a className="button primary" href={daybook}>
              {starting ? 'Start my plan' : 'Open my daybook'} <ArrowRight size={15} aria-hidden="true" />
            </a>
            <a className="line-link" href={'#' + guideId}>
              How it works
            </a>
          </div>

          <dl className="spec-strip">
            <div>
              <dt>Accounting</dt>
              <dd>Integer paise · IST</dd>
            </div>
            <div>
              <dt>Storage</dt>
              <dd>Local SQLite</dd>
            </div>
            <div>
              <dt>UPI capture</dt>
              <dd>On-device WASM OCR</dd>
            </div>
          </dl>
        </div>

        <aside className={'ledger-sheet tone-' + tone.cls} aria-label="Interactive Safe-to-Spend preview">
          <div className="sample-top">
            <span className="sample-meta">Sample · ₹18,000 balance · ₹9,500 bills · 15 days</span>
            <span className={'sim-pill ' + tone.cls}>{tone.label}</span>
          </div>

          <div className="sample-numbers">
            <div className="sample-main-num">
              <small>{safeTodayAfter >= 0 ? 'Safe left today' : 'Over today’s pace'}</small>
              <strong className={safeTodayAfter < 0 ? 'deficit' : 'mint'}>
                <AnimatedMoney paise={safeTodayAfter} signed />
              </strong>
            </div>
            <div>
              <small>Tomorrow’s pace</small>
              <strong>
                <AnimatedMoney paise={tomorrowPace} />
                <span className="unit">/day</span>
              </strong>
            </div>
            <div>
              <small>Flexible pool</small>
              <strong>{money(Math.max(0, remainingFlex))}</strong>
            </div>
          </div>

          <PaydayTape spendPaise={demoSpendPaise} tomorrowPace={tomorrowPace} toneCls={tone.cls} />

          <div className="sample-controls">
            <div className="slider-row">
              <label htmlFor="hero-sim-range">Test a spend today</label>
              <strong>{money(demoSpendPaise)}</strong>
            </div>
            <input
              id="hero-sim-range"
              type="range"
              min={0}
              max={600_000}
              step={5_000}
              value={demoSpendPaise}
              onChange={(e) => setDemoSpendPaise(Number(e.target.value))}
            />
            <div className="hero-sim-chips" role="group" aria-label="Sample spending scenarios">
              {DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={demoSpendPaise === preset.paise ? 'active' : ''}
                  aria-pressed={demoSpendPaise === preset.paise}
                  onClick={() => setDemoSpendPaise(preset.paise)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </section>

      <section className="guide-block" id={guideId} tabIndex={-1} aria-label="How Rema works">
        <div className="guide-grid">
          <div>
            <span className="guide-num">01</span>
            <h2>Bills come out first</h2>
            <p>
              Enter your balance and monthly payday. Rent, Wi-Fi, subscriptions, and savings are subtracted
              before today’s number is calculated.
            </p>
          </div>
          <div>
            <span className="guide-num">02</span>
            <h2>Leftover cash rolls over</h2>
            <p>
              Spend less than today’s allowance and tomorrow’s pace rises automatically. Spend more and the
              remaining days absorb the difference.
            </p>
          </div>
          <div>
            <span className="guide-num">03</span>
            <h2>Split bills or log in seconds</h2>
            <p>
              Check a group split (÷2 to ÷6) before paying. Log daily spends with one tap, a pasted UPI SMS,
              or a payment screenshot read locally in your browser.
            </p>
          </div>
        </div>
      </section>

      <section className="setup-band" aria-label="Start or open workspace">
        <div className="setup-band-inner">
          {children ?? (
            <aside className="cover-index" aria-label="Daybook sections">
              <h2>Your daybook</h2>
              <div className="cover-index-links">
                {sections.map(([id, label]) => (
                  <a key={id} className="line-link" href={'#/' + id}>
                    {label} <ArrowRight size={14} aria-hidden="true" />
                  </a>
                ))}
              </div>
            </aside>
          )}
        </div>
      </section>

      <section className="privacy-block" aria-labelledby={privacy}>
        <h2 id={privacy} tabIndex={-1}>
          Private by <em>default.</em>
        </h2>
        <div>
          <p>
            Rema stores your ledger locally on this machine in SQLite with an HttpOnly session cookie. Pasted
            bank SMS alerts and UPI screenshots are parsed inside your browser and never leave your device.
          </p>
          <p>
            Open Workspace settings anytime to export a JSON or CSV backup, or erase your workspace.
          </p>
          <a href={daybook} className="line-link">
            {starting ? 'Set up my plan' : 'Return to my daybook'}
          </a>
        </div>
      </section>

      <footer className="cover-footer">
        <Brand />
        <span className="music-credit">
          Chopin,{' '}
          <a
            href="https://commons.wikimedia.org/wiki/File:Ivan_Ili%C4%87-Chopin_Prelude_Opus_28_n.4.ogg"
            target="_blank"
            rel="noopener noreferrer"
          >
            Prelude in E minor
          </a>
          {' — '}Ivan Ilić (
          <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">
            CC BY 3.0
          </a>
          )
        </span>
        <a className="line-link" href={'#' + top}>
          Back to top
        </a>
      </footer>
    </main>
  );
}

const sections = [
  ['today', 'Today’s safe-to-spend'],
  ['decide', 'Can I afford this?'],
  ['bills', 'Recurring bills & cycles'],
  ['activity', 'Spending ledger'],
];
