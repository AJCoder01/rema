import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Download, Sun } from 'lucide-react';
import type { Plan, SetupState } from '../types';
import { dateLabel, money } from '../utils';
import PlanFields, { planValues } from './PlanFields';
import './setup.css';

export default function Setup({
  state,
  start,
}: {
  state: SetupState;
  start: (plan: Plan, replacePrevious: boolean) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    document.title = 'Start your daybook · Rema';
    if (draft) title.current?.focus();
    else if (returning.current) reviewButton.current?.focus();
  }, [draft]);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      setDraft(planValues(event.currentTarget));
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const confirmed = new FormData(event.currentTarget).has('replacePrevious');
    setBusy(true);
    setError('');
    try {
      await start(draft, confirmed);
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  }

  const left = draft ? draft.openingPaise - draft.groceryPaise - draft.billsPaise - draft.reservePaise : 0;
  return (
    <>
      <header className="site-header">
        <div className="header-inner setup-header">
          <div className="brand">
            <img width="35" height="35" src="/rema.svg" alt="" />
            <span>rema</span>
          </div>
          <span className="kicker date-kicker">
            <Sun size={16} aria-hidden="true" />
            {dateLabel(state.today, { weekday: 'long', day: 'numeric', month: 'long' })}
          </span>
        </div>
      </header>
      <main className="main-wrap setup">
        <div className="setup-story">
          <img src="/images/bengaluru-dosa.webp" width="1120" height="747" alt="" fetchPriority="high" />
          <p>
            Room for dinner
            <br />
            with friends?
          </p>
          <div>
            Check an outing against your budget, keep money for groceries and adjust the days ahead when the
            bill arrives.
          </div>
        </div>
        <section className="setup-editor" aria-labelledby="setup-title">
          <h1 id="setup-title" ref={title} tabIndex={-1}>
            {draft ? 'Check your plan' : 'Start your daybook'}
            <span className="heading-dot">.</span>
          </h1>
          {state.hasPreviousData && (
            <div className="previous-plan">
              <p>
                This browser has edits from an earlier example workspace. Download a copy before starting a
                new plan if you want to keep them.
              </p>
              <a href="/api/previous-workspace" download>
                <Download size={16} aria-hidden="true" /> Download previous records
              </a>
            </div>
          )}
          <div hidden={!!draft}>
            <p>
              Enter your balance in rupees and the last day it needs to cover. Rema works out what you can
              spend each day after essentials.
            </p>
            <form className="form-stack" onSubmit={review} autoComplete="off">
              <PlanFields today={state.today} />
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <button ref={reviewButton} className="button primary">
                Review my plan <ArrowRight size={17} aria-hidden="true" />
              </button>
            </form>
          </div>
          {draft && (
            <form className="form-stack" onSubmit={save}>
              <p>
                {draft.name} runs through{' '}
                {dateLabel(draft.endDate, { day: 'numeric', month: 'long', year: 'numeric' })}.
              </p>
              <dl className="setup-summary">
                <div>
                  <dt>Opening balance</dt>
                  <dd>{money(draft.openingPaise)}</dd>
                </div>
                <div>
                  <dt>Groceries</dt>
                  <dd>{money(draft.groceryPaise)}</dd>
                </div>
                <div>
                  <dt>Bills</dt>
                  <dd>{money(draft.billsPaise)}</dd>
                </div>
                <div>
                  <dt>Reserve</dt>
                  <dd>{money(draft.reservePaise)}</dd>
                </div>
                {draft.locality && (
                  <div>
                    <dt>Grocery locality</dt>
                    <dd>{draft.locality}</dd>
                  </div>
                )}
                {draft.proteinGoalG !== null && (
                  <div>
                    <dt>Daily protein goal</dt>
                    <dd>{draft.proteinGoalG} g</dd>
                  </div>
                )}
                <div className={left < 0 ? 'deficit' : ''}>
                  <dt>{left < 0 ? 'Gap to cover' : 'Flexible money'}</dt>
                  <dd>{money(Math.abs(left))}</dd>
                </div>
              </dl>
              {left < 0 && (
                <p>
                  You’ve set aside more than your balance. You can adjust the amounts or keep the gap visible
                  in your daybook.
                </p>
              )}
              {state.hasPreviousData && (
                <div className="previous-plan">
                  <label>
                    <input name="replacePrevious" type="checkbox" required /> Permanently replace the previous
                    workspace and its records
                  </label>
                </div>
              )}
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <div className="setup-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => {
                    returning.current = true;
                    setError('');
                    setDraft(null);
                  }}
                >
                  Go back
                </button>
                <button className="button primary" disabled={busy}>
                  {busy ? 'Starting…' : 'Start my plan'} <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            </form>
          )}
          <p className="setup-privacy">
            Rema saves your records on this server. A cookie gives this browser access. You can export or
            erase your data in settings.
          </p>
        </section>
      </main>
    </>
  );
}
