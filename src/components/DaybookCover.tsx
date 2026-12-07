import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
import AnimatedMoney from './AnimatedMoney';
import { useAuroraMood } from './AuroraCanvas';
import { MusicButton } from './Music';
import { ThemeButton } from './Theme';
import SiteFooter from './SiteFooter';
import { isOpeningActive, onOpeningReveal } from './useOpening';
import { money } from '../utils';
import './setup.css';

gsap.registerPlugin(ScrollTrigger);

export function isCoverSection(hash: string) {
  return ['#setup-title', '#how-it-works', '#top'].includes(hash);
}

export function Brand() {
  return (
    <span className="wordmark">
      <span className="brand-orb" aria-hidden="true" />
      rema
    </span>
  );
}

function AllocationDiagram() {
  return (
    <svg className="clarity-diagram" viewBox="0 0 92 28" fill="none" aria-hidden="true">
      <rect x="1" y="7" width="90" height="14" rx="7" className="diag-rail" />
      <rect x="4" y="10" width="22" height="8" rx="4" className="diag-locked" />
      <rect x="29" y="10" width="15" height="8" rx="4" className="diag-locked soft" />
      <line x1="49" y1="3" x2="49" y2="25" className="diag-datum" />
      <rect x="54" y="10" width="34" height="8" rx="4" className="diag-accent diag-grow" />
    </svg>
  );
}

function RolloverDiagram() {
  return (
    <svg className="clarity-diagram" viewBox="0 0 92 28" fill="none" aria-hidden="true">
      <line x1="4" y1="25" x2="88" y2="25" className="diag-rule" />
      <rect x="8" y="15" width="12" height="10" rx="2.5" className="diag-locked soft" />
      <rect x="8" y="9" width="12" height="4.5" rx="2" className="diag-ghost" />
      <path d="M20 11 C 27 4, 34 4, 39 10" className="diag-arc" />
      <rect x="33" y="11" width="12" height="14" rx="2.5" className="diag-accent diag-bar" />
      <rect x="52" y="8" width="12" height="17" rx="2.5" className="diag-accent diag-bar" />
      <rect x="71" y="5" width="12" height="20" rx="2.5" className="diag-accent diag-bar" />
    </svg>
  );
}

function SplitLedgerDiagram() {
  return (
    <svg className="clarity-diagram" viewBox="0 0 92 28" fill="none" aria-hidden="true">
      <rect x="2" y="5" width="44" height="8" rx="4" className="diag-rail" />
      <rect x="3.5" y="6.5" width="10" height="5" rx="2.5" className="diag-accent" />
      <line x1="15.5" y1="5" x2="15.5" y2="13" className="diag-rule" />
      <line x1="25.5" y1="5" x2="25.5" y2="13" className="diag-rule" />
      <line x1="35.5" y1="5" x2="35.5" y2="13" className="diag-rule" />
      <line x1="6" y1="20" x2="38" y2="20" className="diag-rule" />
      <circle cx="57" cy="9" r="3" className="diag-accent" />
      <line x1="64" y1="9" x2="88" y2="9" className="diag-stroke-ink" />
      <line x1="57" y1="16" x2="82" y2="16" className="diag-rule" />
      <line x1="57" y1="22" x2="74" y2="22" className="diag-rule" />
    </svg>
  );
}

const PREVIEW_BALANCE_PAISE = 1_800_000;
const PREVIEW_PROTECTED_PAISE = 950_000;
const PREVIEW_FLEXIBLE_PAISE = PREVIEW_BALANCE_PAISE - PREVIEW_PROTECTED_PAISE;
const PREVIEW_DAYS = 15;
const PREVIEW_DAILY_START = Math.floor(PREVIEW_FLEXIBLE_PAISE / PREVIEW_DAYS);
const PREVIEW_MAX_SPEND = 600_000;

const START_ANGLE_DEG = -225;
const SWEEP_ANGLE_DEG = 270;
const TICK_COUNT = 54;
const DIAL_CENTER = 172;
const DIAL_RADIUS = 154;
const KNOB_RADIUS = 148;

const PRESET_SCENARIOS = [
  { label: '₹0', paise: 0 },
  { label: '₹120 Coffee', paise: 12_000 },
  { label: '₹600 Split', paise: 60_000 },
  { label: '₹850 Dinner', paise: 85_000 },
  { label: '₹4,200 Sneakers', paise: 420_000 },
];

const DIAL_TICKS = Array.from({ length: TICK_COUNT + 1 }, (_, i) => {
  const deg = START_ANGLE_DEG + (i / TICK_COUNT) * SWEEP_ANGLE_DEG;
  const rad = (deg * Math.PI) / 180;
  const major = i % 9 === 0;
  const rInner = major ? DIAL_RADIUS - 15 : DIAL_RADIUS - 8;
  return {
    i,
    major,
    x1: (DIAL_CENTER + Math.cos(rad) * rInner).toFixed(1),
    y1: (DIAL_CENTER + Math.sin(rad) * rInner).toFixed(1),
    x2: (DIAL_CENTER + Math.cos(rad) * DIAL_RADIUS).toFixed(1),
    y2: (DIAL_CENTER + Math.sin(rad) * DIAL_RADIUS).toFixed(1),
  };
});

export default function DaybookCover({ children }: { children?: ReactNode }) {
  const starting = children != null;
  const daybook = starting ? '#setup-title' : '#/today';
  const top = starting ? 'top' : '/about';
  const [spendPaise, setSpendPaise] = useState(12_000);
  const [dialAngleSpend, setDialAngleSpend] = useState(12_000);
  const [dragging, setDragging] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const { setMood } = useAuroraMood();
  const rootRef = useRef<HTMLElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const dialTweenRef = useRef<gsap.core.Tween | null>(null);
  const angleProxy = useRef({ value: 12_000 });
  const followFragment = useRef(Boolean(window.location.hash));

  const remainingFlex = PREVIEW_FLEXIBLE_PAISE - spendPaise;
  const safeTodayAfter = PREVIEW_DAILY_START - spendPaise;
  const tomorrowPace = Math.floor(Math.max(0, remainingFlex) / (PREVIEW_DAYS - 1));

  const tone: { cls: 'ok' | 'tight' | 'over'; label: string } =
    remainingFlex < 0
      ? { cls: 'over', label: 'Dips into reserve' }
      : safeTodayAfter >= 0
        ? { cls: 'ok', label: 'Fits today’s safe limit' }
        : { cls: 'tight', label: 'Adjusts tomorrow’s pace' };

  useEffect(() => {
    setMood(tone.cls);
    return () => setMood('ok');
  }, [tone.cls, setMood]);

  // Smooth GSAP spring spin for the orbital bezel knob when clicking presets or scrubbing
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || draggingRef.current) {
      dialTweenRef.current?.kill();
      angleProxy.current.value = spendPaise;
      setDialAngleSpend(spendPaise);
      return;
    }
    dialTweenRef.current?.kill();
    dialTweenRef.current = gsap.to(angleProxy.current, {
      value: spendPaise,
      duration: 0.52,
      ease: 'power3.out',
      onUpdate: () => setDialAngleSpend(angleProxy.current.value),
    });
    return () => {
      dialTweenRef.current?.kill();
    };
  }, [spendPaise]);

  useEffect(() => {
    if (!followFragment.current) return;
    followFragment.current = false;
    const section = document.getElementById(window.location.hash.slice(1)) ?? document.getElementById(top);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }, [top]);

  // GSAP Hero Entrance + ScrollTrigger Choreography
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      const playIntro = () => {
        gsap.fromTo(
          '.gsap-hero',
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.68, stagger: 0.075, ease: 'power3.out', clearProps: 'transform,opacity' },
        );
        gsap.fromTo(
          '.prism-dial',
          { scale: 0.93, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.8, ease: 'power3.out', delay: 0.06, clearProps: 'transform,opacity' },
        );
      };

      if (isOpeningActive()) {
        onOpeningReveal(playIntro);
      } else {
        playIntro();
      }

      gsap.from('.clarity-step', {
        y: 22,
        opacity: 0,
        duration: 0.6,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.clarity-triptych',
          start: 'top 86%',
          once: true,
        },
      });

      gsap.from('.diag-bar', {
        scaleY: 0,
        transformOrigin: 'bottom center',
        duration: 0.55,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.clarity-triptych',
          start: 'top 84%',
          once: true,
        },
      });

      gsap.from('.diag-grow', {
        scaleX: 0,
        transformOrigin: 'left center',
        duration: 0.6,
        ease: 'power3.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '.clarity-triptych',
          start: 'top 84%',
          once: true,
        },
      });

      gsap.from('.setup-band-inner', {
        y: 26,
        opacity: 0,
        duration: 0.68,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.setup-band',
          start: 'top 88%',
          once: true,
        },
      });
    }, root);

    return () => ctx.revert();
  }, []);

  function updateFromPointer(clientX: number, clientY: number) {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    let rel = deg - 135;
    if (rel < 0) rel += 360;
    if (rel > 315) rel = 0;
    else if (rel > SWEEP_ANGLE_DEG) rel = SWEEP_ANGLE_DEG;
    const rawPaise = (rel / SWEEP_ANGLE_DEG) * PREVIEW_MAX_SPEND;
    const snapped = Math.max(0, Math.min(PREVIEW_MAX_SPEND, Math.round(rawPaise / 5_000) * 5_000));
    setSpendPaise(snapped);
  }

  function onDialDown(e: PointerEvent<HTMLDivElement>) {
    draggingRef.current = true;
    setDragging(true);
    setInteracted(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  }

  function onDialMove(e: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    updateFromPointer(e.clientX, e.clientY);
  }

  function onDialUp() {
    draggingRef.current = false;
    setDragging(false);
  }

  function onDialKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 50_000 : 10_000;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      setInteracted(true);
      setSpendPaise((v) => Math.min(PREVIEW_MAX_SPEND, v + step));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setInteracted(true);
      setSpendPaise((v) => Math.max(0, v - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setInteracted(true);
      setSpendPaise(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setInteracted(true);
      setSpendPaise(PREVIEW_MAX_SPEND);
    }
  }

  const frac = Math.max(0, Math.min(1, dialAngleSpend / PREVIEW_MAX_SPEND));
  const knobRad = ((START_ANGLE_DEG + frac * SWEEP_ANGLE_DEG) * Math.PI) / 180;
  const knobLeftPct = ((DIAL_CENTER + Math.cos(knobRad) * KNOB_RADIUS) / (DIAL_CENTER * 2)) * 100;
  const knobTopPct = ((DIAL_CENTER + Math.sin(knobRad) * KNOB_RADIUS) / (DIAL_CENTER * 2)) * 100;
  const activeTick = Math.round(frac * TICK_COUNT);

  return (
    <main ref={rootRef} className="setup prism-page">
      <header className="cover-header">
        <div className="cover-header-inner">
          <a className="brand" href={'#' + top} aria-label="Rema home">
            <Brand />
          </a>
          <div className="cover-tools">
            <ThemeButton />
            <MusicButton />
            <a href={daybook} className="button primary cover-start">
              {starting ? 'Get started' : 'Open daybook'}
            </a>
          </div>
        </div>
      </header>

      <section className="hero-orbital" aria-label="Safe-to-Spend preview" id={top} tabIndex={-1}>
        <div className="hero-copy gsap-hero">
          <h1>Spend without guessing.</h1>
          <p className="hero-explain">
            Set aside rent, fixed bills, and savings first. Rema divides what remains across the days until
            payday.
          </p>
        </div>

        <div className="orbital-assembly">
          <aside className="orbital-wing left gsap-hero" aria-label="Projected tomorrow pace">
            <div className="wing-glass">
              <span className="wing-kicker">Tomorrow’s pace</span>
              <strong className="wing-figure">
                <AnimatedMoney paise={tomorrowPace} />
                <span className="wing-unit">/day</span>
              </strong>
              <small>Lifts when you spend less</small>
            </div>
            <span className="wing-leader" aria-hidden="true" />
          </aside>

          <div
            ref={dialRef}
            className={'prism-dial tone-' + tone.cls + (dragging ? ' is-dragging' : '')}
            role="slider"
            tabIndex={0}
            aria-label="Preview today’s spend"
            aria-valuemin={0}
            aria-valuemax={PREVIEW_MAX_SPEND / 100}
            aria-valuenow={Math.round(spendPaise / 100)}
            aria-valuetext={`${money(spendPaise)} spent today, ${money(safeTodayAfter)} safe left today`}
            onPointerDown={onDialDown}
            onPointerMove={onDialMove}
            onPointerUp={onDialUp}
            onPointerCancel={onDialUp}
            onKeyDown={onDialKeyDown}
          >
            <div className="dial-inner-ring" aria-hidden="true" />
            <svg className="dial-ticks" viewBox="0 0 344 344" aria-hidden="true">
              {DIAL_TICKS.map((tk) => (
                <line
                  key={tk.i}
                  x1={tk.x1}
                  y1={tk.y1}
                  x2={tk.x2}
                  y2={tk.y2}
                  strokeLinecap="round"
                  strokeWidth={tk.major ? 2 : 1.25}
                  className={
                    'dial-tick' +
                    (tk.i <= activeTick ? ` is-lit is-${tone.cls}` : '') +
                    (tk.major ? ' is-major' : '')
                  }
                />
              ))}
            </svg>

            <span
              className={'dial-knob is-' + tone.cls + (dragging ? ' is-dragging' : '')}
              style={{ left: `${knobLeftPct}%`, top: `${knobTopPct}%` }}
              aria-hidden="true"
            />

            <div className="dial-readout">
              <span className={'dial-status is-' + tone.cls}>
                <i aria-hidden="true" />
                {tone.label}
              </span>
              <div className={'dial-amount' + (safeTodayAfter < 0 ? ' is-over' : '')}>
                <AnimatedMoney paise={safeTodayAfter} signed sculpted />
              </div>
              <span className="dial-spend-pill">Spending {money(spendPaise)}</span>
              <span className={'dial-hint' + (interacted ? ' is-quiet' : '')} aria-hidden="true">
                Drag dial to preview
              </span>
            </div>
          </div>

          <aside className="orbital-wing right gsap-hero" aria-label="Flexible pool remaining">
            <span className="wing-leader" aria-hidden="true" />
            <div className="wing-glass">
              <span className="wing-kicker">Flexible pool</span>
              <strong className="wing-figure">
                <AnimatedMoney paise={Math.max(0, remainingFlex)} />
              </strong>
              <small>After ₹9,500 bills locked</small>
            </div>
          </aside>
        </div>

        <div className="scenario-dock gsap-hero" role="group" aria-label="Spending scenarios">
          {PRESET_SCENARIOS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={spendPaise === preset.paise ? 'active' : ''}
              aria-pressed={spendPaise === preset.paise}
              onClick={() => {
                setInteracted(true);
                setSpendPaise(preset.paise);
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="hero-cta gsap-hero">
          <a className="button primary hero-pill" href={daybook}>
            {starting ? 'Calculate my daily number' : 'Open my daybook'}{' '}
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="clarity-section" id="how-it-works" aria-label="How Rema works">
        <div className="clarity-triptych">
          <article className="clarity-step">
            <div className="clarity-step-head">
              <span className="clarity-num">01</span>
              <AllocationDiagram />
            </div>
            <h2>Bills come out first</h2>
            <p>Rent, utilities, subscriptions, and savings stay set aside before your daily limit is calculated.</p>
          </article>

          <article className="clarity-step">
            <div className="clarity-step-head">
              <span className="clarity-num">02</span>
              <RolloverDiagram />
            </div>
            <h2>Leftover cash rolls over</h2>
            <p>Spend less than today’s allowance and tomorrow’s daily pace lifts automatically until payday.</p>
          </article>

          <article className="clarity-step">
            <div className="clarity-step-head">
              <span className="clarity-num">03</span>
              <SplitLedgerDiagram />
            </div>
            <h2>Split bills or scan UPI</h2>
            <p>Preview group splits before paying, or parse bank UPI SMS and payment screenshots right on your device.</p>
          </article>
        </div>
      </section>

      <section className="setup-band" aria-label="Start or open workspace">
        <div className="setup-band-inner">
          {children ?? (
            <aside className="cover-index" aria-label="Daybook sections">
              <h2>Your daybook</h2>
              <div className="cover-index-links">
                {sections.map(([id, label]) => (
                  <a key={id} className="cover-index-tile" href={'#/' + id}>
                    <span>{label}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </a>
                ))}
              </div>
            </aside>
          )}
        </div>
      </section>

      <SiteFooter variant="cover" brandHref={'#' + top} topHref={'#' + top} />
    </main>
  );
}

const sections = [
  ['today', 'Today’s Safe-to-Spend'],
  ['decide', 'Purchase & Split Simulator'],
  ['bills', 'Recurring Bills & Cycles'],
  ['activity', 'Spending Ledger'],
];
