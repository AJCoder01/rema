import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  CookingPot,
  MapPin,
  ReceiptText,
  Settings2,
  ShoppingBasket,
  X,
} from 'lucide-react';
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
  { id: 'today', text: 'Daybook', icon: BookOpen },
  { id: 'outings', text: 'Outings', icon: CalendarDays },
  { id: 'pantry', text: 'Pantry', icon: CookingPot },
  { id: 'basket', text: 'Basket', icon: ShoppingBasket },
  { id: 'activity', text: 'Activity', icon: ReceiptText },
] as const;
function route() {
  const raw = window.location.hash.slice(1).replace(/^\//, '');
  const [page, query = ''] = raw.split('?');
  return { view: (nav.some((n) => n.id === page) ? page : 'today') as View, query };
}
export default function App() {
  const { state } = useWorkspace();
  const [location, setLocation] = useState(route);
  const [dialog, setDialog] = useState<'expense' | 'plan' | 'start' | null>(() =>
    route().query === 'settings=1' ? 'plan' : null,
  );
  const [notice, setNotice] = useState('');
  const content = useRef<HTMLElement>(null);
  const initial = useRef(true);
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
    document.title = nav.find((n) => n.id === view)!.text + ' · Rema';
    if (initial.current) {
      initial.current = false;
      return;
    }
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  }, [view, query]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => setNotice(''), 6500);
      return () => clearTimeout(id);
    }
  }, [notice]);
  const close = useCallback(() => {
    setDialog(null);
    if (route().query === 'settings=1') {
      history.replaceState(null, '', '#/pantry');
      setLocation(route());
    }
  }, []);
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
          <a className="brand" href="#/today" aria-label="Rema daybook">
            <img width="35" height="35" src="/rema.svg" alt="" />
            <span>rema</span>
          </a>
          <nav className="primary-nav" aria-label="Main navigation">
            {nav.map(({ id, text, icon: Icon }) => (
              <a
                key={id}
                href={'#/' + id}
                className={view === id ? 'active' : ''}
                aria-current={view === id ? 'page' : undefined}
              >
                <Icon aria-hidden="true" size={16} />
                <span>{text}</span>
              </a>
            ))}
          </nav>
          <div className="account-nav">
            {state.mode === 'demo' ? (
              <>
                <span className="sample-tag">
                  <i />
                  Sample plan
                </span>
                <button className="start-plan-link" onClick={() => setDialog('start')}>
                  Start my plan <ArrowUpRight size={14} />
                </button>
              </>
            ) : (
              <span className="personal-tag">{state.plan.name}</span>
            )}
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
        <span className="footer-brand">
          rema<span>.</span>
        </span>
        <span>
          <MapPin size={13} />
          {state.plan.locality} <b>·</b> INR
        </span>
        <button onClick={() => setDialog('plan')}>
          Workspace settings <ArrowUpRight size={13} />
        </button>
      </footer>
      {(dialog === 'plan' || dialog === 'start') && (
        <PlanDialog starting={dialog === 'start'} onClose={close} notify={setNotice} />
      )}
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
