import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, MapPin, Settings2, X } from 'lucide-react';
import DaybookCover, { Brand, isCoverSection } from './components/DaybookCover';
import type { View } from './types';
import { useWorkspace } from './workspace';
import Today from './Today';
import Activity from './Activity';
import ExpenseDialog from './components/ExpenseDialog';
import PlanDialog from './components/PlanDialog';
const Outings = lazy(() => import('./features/Outings'));
const Pantry = lazy(() => import('./features/Pantry'));
const Basket = lazy(() => import('./basket/Basket'));

const nav = [
  { id: 'today', text: 'Daybook' },
  { id: 'outings', text: 'Outings' },
  { id: 'pantry', text: 'Pantry' },
  { id: 'basket', text: 'Basket' },
  { id: 'activity', text: 'Activity' },
] as const;
function route() {
  const raw = window.location.hash.slice(1).replace(/^\//, '');
  const [page, query = ''] = raw.split('?');
  return {
    view: (!page || page === 'about' ? 'about' : nav.some((n) => n.id === page) ? page : 'today') as
      View | 'about',
    query,
  };
}
export default function App() {
  const { state } = useWorkspace();
  const [location, setLocation] = useState(route);
  const [dialog, setDialog] = useState<'expense' | 'plan' | null>(() =>
    route().query === 'settings=1' ? 'plan' : null,
  );
  const [notice, setNotice] = useState('');
  const content = useRef<HTMLElement>(null);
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
      document.title = 'About Rema';
      return;
    }
    // Back can revisit setup fragments after the plan has replaced the cover.
    const fromSetup = isCoverSection(window.location.hash);
    if (fromSetup) history.replaceState(null, '', '#/today');
    document.title = nav.find((n) => n.id === view)!.text + ' · Rema';
    if (document.querySelector('dialog[open]')) return;
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
    if (fromSetup) {
      // A history traversal can restore the old section's scroll after hashchange.
      const frame = requestAnimationFrame(() => window.scrollTo(0, 0));
      return () => cancelAnimationFrame(frame);
    }
  }, [location]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => setNotice(''), 6500);
      return () => clearTimeout(id);
    }
  }, [notice]);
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
          <nav className="primary-nav" aria-label="Main navigation">
            {nav.map(({ id, text }) => (
              <a
                key={id}
                href={'#/' + id}
                className={view === id ? 'active' : ''}
                aria-current={view === id ? 'page' : undefined}
              >
                <span>{text}</span>
              </a>
            ))}
          </nav>
          <div className="account-nav">
            <span className="personal-tag">{state.plan.name}</span>
            <button className="settings-button" onClick={openPlan} aria-label="Workspace settings">
              <Settings2 size={17} />
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" ref={content} className="main-wrap" tabIndex={-1}>
        <Suspense
          fallback={
            <p role="status" className="route-loading">
              Opening {view}…
            </p>
          }
        >
          {view === 'today' ? (
            <Today onPlan={openPlan} onExpense={() => setDialog('expense')} />
          ) : view === 'outings' ? (
            <Outings key={query} />
          ) : view === 'pantry' ? (
            <Pantry key={query} />
          ) : view === 'basket' ? (
            <Basket key={query} />
          ) : (
            <Activity onExpense={() => setDialog('expense')} />
          )}
        </Suspense>
      </main>
      <footer className="site-footer">
        <a className="brand" href="#/about" aria-label="About Rema">
          <Brand />
        </a>
        <span>
          {state.plan.locality && (
            <>
              <MapPin size={13} aria-hidden="true" />
              {state.plan.locality} <b>·</b>
            </>
          )}
          INR
        </span>
        <button onClick={() => setDialog('plan')}>
          Workspace settings <ArrowUpRight size={13} />
        </button>
      </footer>
      {dialog === 'plan' && <PlanDialog onClose={close} notify={setNotice} />}
      {dialog === 'expense' && <ExpenseDialog onClose={close} notify={setNotice} />}
      <div className="toast-region" aria-live="polite">
        {notice && (
          <div className="toast">
            <Check size={16} />
            {notice}
            <button onClick={() => setNotice('')} aria-label="Dismiss message">
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
