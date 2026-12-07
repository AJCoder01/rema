import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Check, Settings2, X } from 'lucide-react';
import DaybookCover, { Brand, isCoverSection } from './components/DaybookCover';
import { MusicButton } from './components/Music';
import { ThemeButton } from './components/Theme';
import SiteFooter from './components/SiteFooter';
import type { View } from './types';
import { useWorkspace } from './workspace';
import { ordinalDay } from './utils';
import Today from './Today';
import Activity from './Activity';
import ExpenseDialog from './components/ExpenseDialog';
import PlanDialog from './components/PlanDialog';

const Decide = lazy(() => import('./features/Decide'));
const Bills = lazy(() => import('./features/Bills'));

const nav = [
  { id: 'today', text: 'Daybook' },
  { id: 'decide', text: 'Decide' },
  { id: 'bills', text: 'Bills' },
  { id: 'activity', text: 'Activity' },
] as const;

function route() {
  const raw = window.location.hash.slice(1).replace(/^\//, '');
  const [page, query = ''] = raw.split('?');
  return {
    view: (!page || page === 'about' ? 'about' : nav.some((n) => n.id === page) ? page : 'today') as
      | View
      | 'about',
    query,
  };
}

export default function App() {
  const { state } = useWorkspace();
  const [location, setLocation] = useState(route);
  const [dialog, setDialog] = useState<'expense' | 'scan' | 'plan' | null>(() =>
    route().query === 'settings=1' ? 'plan' : null,
  );
  const [notice, setNotice] = useState('');
  const [pillStyle, setPillStyle] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const content = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const { view, query } = location;

  useEffect(() => {
    const update = () => {
      const next = route();
      setLocation(next);
      setDialog(next.query === 'settings=1' ? 'plan' : null);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  useEffect(() => {
    if (view === 'about') {
      document.title = 'Rema — Safe-to-Spend Daily Cashflow';
      return;
    }
    const fromSetup = isCoverSection(window.location.hash);
    if (fromSetup) history.replaceState(null, '', '#/today');
    document.title = nav.find((n) => n.id === view)!.text + ' · Rema';
    if (document.querySelector('dialog[open]')) return;
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
    if (fromSetup) {
      const frame = requestAnimationFrame(() => window.scrollTo(0, 0));
      return () => cancelAnimationFrame(frame);
    }
  }, [location]);

  // Gliding pill indicator measurement for main navigation
  useLayoutEffect(() => {
    if (view === 'about') return;
    const container = navRef.current;
    if (!container) return;

    const measure = () => {
      const activeEl = container.querySelector<HTMLAnchorElement>('a.active');
      if (!activeEl) return;
      setPillStyle({
        x: activeEl.offsetLeft,
        y: activeEl.offsetTop,
        w: activeEl.offsetWidth,
        h: activeEl.offsetHeight,
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [view]);

  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => setNotice(''), 6000);
      return () => clearTimeout(id);
    }
  }, [notice]);

  // Quick keyboard shortcuts inside the daybook: N to log an expense, S to scan UPI/SMS.
  useEffect(() => {
    if (view === 'about') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;
      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        setDialog('expense');
      } else if (key === 's') {
        e.preventDefault();
        setDialog('scan');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  // Subtle GSAP fade-lift when switching between interior views
  useLayoutEffect(() => {
    if (view === 'about' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = content.current;
    if (!el) return;
    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out', clearProps: 'transform,opacity' },
    );
    return () => {
      tween.kill();
    };
  }, [view]);

  const close = useCallback(() => {
    setDialog(null);
    if (route().query === 'settings=1') {
      history.replaceState(null, '', '#/' + route().view);
      setLocation(route());
    }
  }, []);

  if (view === 'about') return <DaybookCover />;

  const openPlan = () => setDialog('plan');

  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          content.current?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#/about" aria-label="About Rema">
            <Brand />
          </a>
          <nav
            ref={navRef}
            className={'primary-nav' + (pillStyle ? ' has-indicator' : '')}
            aria-label="Main navigation"
          >
            {pillStyle && (
              <span
                className="nav-indicator"
                aria-hidden="true"
                style={{
                  width: pillStyle.w,
                  height: pillStyle.h,
                  transform: `translate3d(${pillStyle.x}px, ${pillStyle.y}px, 0)`,
                }}
              />
            )}
            {nav.map(({ id, text }) => (
              <a
                key={id}
                href={'#/' + id}
                className={view === id ? 'active' : ''}
                aria-current={view === id ? 'page' : undefined}
              >
                {text}
              </a>
            ))}
          </nav>
          <div className="account-nav">
            <span className="personal-tag">{state.plan.name}</span>
            <ThemeButton />
            <button className="settings-button" onClick={openPlan} aria-label="Workspace settings">
              <Settings2 size={16} aria-hidden="true" />
            </button>
            <MusicButton />
          </div>
        </div>
      </header>
      <main id="main-content" ref={content} className="main-wrap" tabIndex={-1}>
        <Suspense
          fallback={
            <div role="status" className="route-loading">
              <p>Loading {view}…</p>
            </div>
          }
        >
          {view === 'today' ? (
            <Today
              onPlan={openPlan}
              onExpense={() => setDialog('expense')}
              onScan={() => setDialog('scan')}
              notify={setNotice}
            />
          ) : view === 'decide' ? (
            <Decide key={query} />
          ) : view === 'bills' ? (
            <Bills key={query} />
          ) : (
            <Activity onExpense={() => setDialog('expense')} />
          )}
        </Suspense>
      </main>
      <SiteFooter
        variant="app"
        brandHref="#/about"
        meta={`Payday ${ordinalDay(state.plan.payday)} · INR`}
        onSettings={openPlan}
      />
      {dialog === 'plan' && <PlanDialog onClose={close} notify={setNotice} />}
      {(dialog === 'expense' || dialog === 'scan') && (
        <ExpenseDialog onClose={close} notify={setNotice} initialScan={dialog === 'scan'} />
      )}
      <div className="toast-region" aria-live="polite">
        {notice && (
          <div className="toast">
            <Check size={15} aria-hidden="true" />
            <span>{notice}</span>
            <button onClick={() => setNotice('')} aria-label="Dismiss message">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
