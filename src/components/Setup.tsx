import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Download } from 'lucide-react';
import type { Plan, SetupState } from '../types';
import { dateLabel, money } from '../utils';
import PlanFields, { planValues } from './PlanFields';
import DaybookCover from './DaybookCover';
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
    document.title = draft ? 'Check your plan · Rema' : 'Start your daybook · Rema';
    if (draft) {
      title.current?.focus({ preventScroll: true });
      title.current?.scrollIntoView({ block: 'start' });
    } else if (returning.current) reviewButton.current?.focus();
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
    <DaybookCover>
      <section className="setup-editor" aria-labelledby="setup-title">
        <h2 id="setup-title" ref={title} tabIndex={-1}>
          {draft ? 'Check your plan' : 'Start your daybook'}.
        </h2>
        {state.hasPreviousData && (
          <div className="previous-plan">
            <p>
              This browser has edits from an earlier example workspace. Download a copy before starting a new
              plan if you want to keep them.
            </p>
            <a href="/api/previous-workspace" download>
              <Download size={16} aria-hidden="true" /> Download previous records
            </a>
          </div>
        )}
        <div hidden={!!draft}>
          <p>Enter your balance in rupees and the last day it needs to cover. You can change these later.</p>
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
                You’ve set aside more than your balance. You can adjust the amounts or keep the gap visible in
                your daybook.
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
          Rema saves your plan on this server when you start it. <a href="#privacy">About your data</a>
        </p>
      </section>
    </DaybookCover>
  );
}
