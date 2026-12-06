import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Download, Plus, Trash2 } from 'lucide-react';
import type { SetupState } from '../types';
import { dateLabel, money, toPaise } from '../utils';
import PlanFields, { planValues, type PlanDraftValues } from './PlanFields';
import DaybookCover from './DaybookCover';
import './setup.css';

interface DraftBill {
  id: string;
  title: string;
  amount: string;
  dueDay: number;
}

export interface StartPlanPayload extends PlanDraftValues {
  bills: { title: string; amountPaise: number; dueDay: number }[];
}

const BILL_PRESETS = [
  { title: 'Rent', dueDay: 1 },
  { title: 'Wi-Fi', dueDay: 5 },
  { title: 'Subscriptions', dueDay: 10 },
  { title: 'SIP / Savings', dueDay: 7 },
];

export default function Setup({
  state,
  start,
}: {
  state: SetupState;
  start: (plan: StartPlanPayload, replacePrevious: boolean) => Promise<void>;
}) {
  const [draft, setDraft] = useState<StartPlanPayload | null>(null);
  const [bills, setBills] = useState<DraftBill[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);

  useEffect(() => {
    document.title = draft ? 'Check your plan · Rema' : 'Rema · Safe-to-Spend Cashflow';
    if (draft) {
      title.current?.focus({ preventScroll: true });
      title.current?.scrollIntoView({ block: 'start' });
    } else if (returning.current) reviewButton.current?.focus();
  }, [draft]);

  function addBillRow(preset?: { title: string; dueDay: number }) {
    setBills((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        title: preset?.title ?? '',
        amount: '',
        dueDay: preset?.dueDay ?? 1,
      },
    ]);
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      const base = planValues(event.currentTarget, state.today);
      const parsedBills: { title: string; amountPaise: number; dueDay: number }[] = [];
      for (const b of bills) {
        if (!b.title.trim() && !b.amount.trim()) continue;
        if (!b.title.trim()) throw new Error('Enter a name for each fixed bill you add.');
        const amountPaise = toPaise(b.amount);
        if (amountPaise <= 0) throw new Error(`Enter a rupee amount for ${b.title.trim()}.`);
        parsedBills.push({ title: b.title.trim(), amountPaise, dueDay: b.dueDay });
      }
      setDraft({ ...base, bills: parsedBills });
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

  const billsTotal = draft ? draft.bills.reduce((sum, b) => sum + b.amountPaise, 0) : 0;
  const flexible = draft ? draft.openingPaise - billsTotal - draft.reservePaise : 0;
  const days = draft
    ? Math.max(
        1,
        Math.round((Date.parse(draft.endDate + 'T00:00:00Z') - Date.parse(state.today + 'T00:00:00Z')) / 86_400_000) +
          1,
      )
    : 1;
  const safeToday = Math.floor(Math.max(0, flexible) / days);

  return (
    <DaybookCover>
      <section className="setup-editor" aria-labelledby="setup-title">
        <h2 id="setup-title" ref={title} tabIndex={-1}>
          {draft ? 'Check your daily number' : 'Start your plan'}
          <span className="heading-dot">.</span>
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
          <p>
            Enter your balance and monthly payday. Add recurring bills now or later. You can change any of
            this anytime.
          </p>
          <form className="form-stack" onSubmit={review} autoComplete="off">
            <PlanFields today={state.today} />

            <div className="setup-bills">
              <div className="setup-bills-head">
                <strong>Fixed bills to protect</strong>
                <span>Optional</span>
              </div>
              <div className="setup-bill-presets">
                {BILL_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    className="preset-chip"
                    onClick={() => addBillRow(preset)}
                  >
                    <Plus size={13} aria-hidden="true" /> {preset.title}
                  </button>
                ))}
                <button type="button" className="preset-chip" onClick={() => addBillRow()}>
                  <Plus size={13} aria-hidden="true" /> Custom bill
                </button>
              </div>
              {bills.length > 0 && (
                <div className="setup-bill-rows">
                  {bills.map((bill, idx) => (
                    <div className="setup-bill-row" key={bill.id}>
                      <input
                        aria-label={`Bill ${idx + 1} name`}
                        placeholder="Bill name"
                        maxLength={80}
                        value={bill.title}
                        onChange={(e) =>
                          setBills((prev) =>
                            prev.map((row) => (row.id === bill.id ? { ...row, title: e.target.value } : row)),
                          )
                        }
                      />
                      <span className="input-affix">
                        <span aria-hidden="true">₹</span>
                        <input
                          aria-label={`Bill ${idx + 1} amount`}
                          type="number"
                          inputMode="decimal"
                          min="1"
                          step="0.01"
                          placeholder="Amount"
                          value={bill.amount}
                          onChange={(e) =>
                            setBills((prev) =>
                              prev.map((row) =>
                                row.id === bill.id ? { ...row, amount: e.target.value } : row,
                              ),
                            )
                          }
                        />
                      </span>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Remove bill ${bill.title || idx + 1}`}
                        onClick={() => setBills((prev) => prev.filter((row) => row.id !== bill.id))}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button ref={reviewButton} className="button primary">
              Review my daily number <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
        </div>

        {draft && (
          <form className="form-stack" onSubmit={save}>
            <div className="setup-hero-preview">
              <span>{flexible < 0 ? 'Gap to cover' : 'Starting Safe-to-Spend'}</span>
              <strong className={flexible < 0 ? 'deficit' : 'mint'}>
                {flexible < 0 ? money(Math.abs(flexible)) : money(safeToday)}
                {flexible >= 0 && <small>/day</small>}
              </strong>
              <p>
                {draft.name} · {days} {days === 1 ? 'day' : 'days'} through{' '}
                {dateLabel(draft.endDate, { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
            <dl className="setup-summary">
              <div>
                <dt>Opening balance</dt>
                <dd>{money(draft.openingPaise)}</dd>
              </div>
              <div>
                <dt>Protected fixed bills ({draft.bills.length})</dt>
                <dd>{money(billsTotal)}</dd>
              </div>
              <div>
                <dt>Savings reserve</dt>
                <dd>{money(draft.reservePaise)}</dd>
              </div>
              <div className={flexible < 0 ? 'deficit' : ''}>
                <dt>{flexible < 0 ? 'Shortfall' : 'Flexible cash for cycle'}</dt>
                <dd>{money(Math.abs(flexible))}</dd>
              </div>
            </dl>
            {flexible < 0 && (
              <p>
                Your protected bills and reserve exceed your balance. You can adjust them now or keep the gap
                visible in your daybook.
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
              <button className="button primary" aria-busy={busy} disabled={busy}>
                {busy ? 'Starting…' : 'Start my plan'} <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
        <p className="setup-privacy">
          Stored locally in SQLite on this machine. <a href="#privacy">About your data</a>
        </p>
      </section>
    </DaybookCover>
  );
}
