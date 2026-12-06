import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import Dialog from '../components/Dialog';
import { useWorkspace } from '../workspace';
import { dateLabel, money, nextPaydayEndDate, ordinalDay, signedMoney, toPaise } from '../utils';
import type { RecurringBill } from '../types';
import './bills.css';

function BillEditorDialog({
  bill,
  onClose,
  onDone,
}: {
  bill?: RecurringBill;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const { run } = useWorkspace();
  const [title, setTitle] = useState(bill?.title ?? '');
  const [amount, setAmount] = useState(bill ? String(bill.amountPaise / 100) : '');
  const [dueDay, setDueDay] = useState(bill?.dueDay ?? 1);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (removing && bill) {
        await run('bill.remove', { id: bill.id });
        onDone(`Removed ${bill.title} from recurring bills.`);
      } else {
        await run('bill.save', {
          id: bill?.id,
          title: title.trim(),
          amountPaise: toPaise(amount),
          dueDay,
        });
        onDone(bill ? `Updated ${title.trim()}.` : `Added ${title.trim()} to protected bills.`);
      }
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={bill ? 'Edit recurring bill' : 'Add recurring bill'}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="dialog-body form-stack" onSubmit={submit}>
        {removing && bill ? (
          <p className="form-intro">
            Remove <strong>{bill.title}</strong> from recurring bills? Any payments already logged in
            Activity will stay untouched.
          </p>
        ) : (
          <>
            <p className="form-intro">
              Recurring bills stay protected from your daily Safe-to-Spend until you mark them paid each
              cycle.
            </p>
            <label className="field">
              Bill name
              <input
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Rent, Wi-Fi, Netflix, SIP"
                maxLength={80}
                required
                autoFocus
              />
            </label>
            <div className="form-grid">
              <label className="field">
                Monthly amount (₹)
                <span className="input-affix">
                  <span aria-hidden="true">₹</span>
                  <input
                    name="amount"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    max="100000000"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    required
                  />
                </span>
              </label>
              <label className="field">
                Due day of month
                <select value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))}>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {ordinalDay(d)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}

        <div className="dialog-actions">
          {bill && !removing && (
            <button
              type="button"
              className="text-button bill-remove"
              disabled={busy}
              onClick={() => setRemoving(true)}
            >
              <Trash2 size={15} aria-hidden="true" /> Remove
            </button>
          )}
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={removing ? () => setRemoving(false) : onClose}
          >
            Cancel
          </button>
          <button
            className={removing ? 'button danger' : 'button primary'}
            formNoValidate={removing}
            aria-busy={busy}
            disabled={busy}
          >
            {busy ? 'Saving…' : removing ? 'Confirm removal' : bill ? 'Save bill' : 'Add bill'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function PayBillDialog({
  bill,
  onClose,
  onDone,
}: {
  bill: RecurringBill;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const { state, run } = useWorkspace();
  const [amount, setAmount] = useState(String(bill.amountPaise / 100));
  const [date, setDate] = useState(state.today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await run('bill.pay', { id: bill.id, amountPaise: toPaise(amount), date });
      onDone(`Marked ${bill.title} paid (${money(toPaise(amount))}) and logged it in Activity.`);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={`Mark ${bill.title} paid`}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="dialog-body form-stack" onSubmit={submit}>
        <p className="form-intro">
          Confirm the actual amount you paid. Any difference from the {money(bill.amountPaise)} estimate
          automatically adjusts your flexible cash.
        </p>
        <div className="form-grid">
          <label className="field">
            Actual paid (₹)
            <span className="input-affix">
              <span aria-hidden="true">₹</span>
              <input
                name="amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                max="100000000"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </span>
          </label>
          <label className="field">
            Date paid
            <input
              name="date"
              type="date"
              max={state.today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" aria-busy={busy} disabled={busy}>
            {busy ? 'Recording…' : 'Confirm payment'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function RolloverDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const { state, run } = useWorkspace();
  const { plan, summary, today } = state;
  const leftover = Math.max(0, summary.balancePaise);
  const [opening, setOpening] = useState(String((plan.openingPaise + leftover) / 100));
  const [payday, setPayday] = useState(plan.payday);
  const [endDate, setEndDate] = useState(nextPaydayEndDate(today, plan.payday));
  const [reserve, setReserve] = useState(String(plan.reservePaise / 100));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await run('plan.rollover', {
        openingPaise: toPaise(opening),
        payday,
        endDate,
        reservePaise: toPaise(reserve),
      });
      onDone('Previous cycle archived. Your recurring bills are freshly protected for the new cycle.');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Start next payday cycle"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="dialog-body form-stack" onSubmit={submit}>
        <p className="form-intro">
          This archives your current cycle ({money(summary.spentPaise)} spent across {state.expenses.length}{' '}
          entries), resets recurring bills to upcoming, and starts a fresh daily allowance.
        </p>
        <div className="form-grid">
          <label className="field">
            New available balance (₹)
            <span className="input-affix">
              <span aria-hidden="true">₹</span>
              <input
                name="opening"
                type="number"
                inputMode="decimal"
                min="0"
                max="100000000"
                step="0.01"
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
                required
              />
            </span>
            <small>Pre-filled with prior opening + {money(leftover)} remaining cash.</small>
          </label>
          <label className="field">
            Savings reserve (₹)
            <span className="input-affix">
              <span aria-hidden="true">₹</span>
              <input
                name="reserve"
                type="number"
                inputMode="decimal"
                min="0"
                max="100000000"
                step="0.01"
                value={reserve}
                onChange={(e) => setReserve(e.target.value)}
              />
            </span>
          </label>
        </div>
        <div className="form-grid">
          <label className="field">
            Monthly payday
            <select
              value={payday}
              onChange={(e) => {
                const next = Number(e.target.value);
                setPayday(next);
                setEndDate(nextPaydayEndDate(today, next));
              }}
            >
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {ordinalDay(d)} of every month
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Next cycle ends
            <input
              type="date"
              min={today}
              max="9999-12-31"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" aria-busy={busy} disabled={busy}>
            {busy ? 'Starting…' : 'Archive & start new cycle'} <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Bills() {
  const { state, run } = useWorkspace();
  const query = new URLSearchParams(window.location.hash.split('?')[1]);
  const [editing, setEditing] = useState<RecurringBill | 'new' | null>(null);
  const [paying, setPaying] = useState<RecurringBill | null>(null);
  const [rollingOver, setRollingOver] = useState(query.get('rollover') === '1');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const totalMonthly = state.bills.reduce((sum, b) => sum + b.amountPaise, 0);
  const paidCount = state.bills.filter((b) => b.paidExpenseId !== null).length;

  async function undoPaid(bill: RecurringBill) {
    if (busyId) return;
    setBusyId(bill.id);
    try {
      await run('bill.unpay', { id: bill.id });
      setNote(`Returned ${bill.title} to upcoming protected bills.`);
    } catch (cause) {
      setNote((cause as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="page-intro">
        <div>
          <span className="kicker">Protected obligations &amp; payday cycles</span>
          <h1>
            Recurring <em>bills</em>
            <span className="heading-dot">.</span>
          </h1>
          <p>
            Rent, Wi-Fi, subscriptions and SIPs are walled off from Safe-to-Spend automatically every month.
          </p>
        </div>
        <div className="intro-actions">
          <button className="button ghost" onClick={() => setRollingOver(true)}>
            <RefreshCw size={15} aria-hidden="true" /> Start new cycle
          </button>
          <button className="button primary" onClick={() => setEditing('new')}>
            <Plus size={16} aria-hidden="true" /> Add bill
          </button>
        </div>
      </div>

      {note && (
        <div className="status-banner" role="status">
          <Check size={16} aria-hidden="true" />
          <span>{note}</span>
          <button type="button" onClick={() => setNote('')} aria-label="Dismiss message">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      <section className="bills-metrics" aria-label="Bills summary">
        <div>
          <span>Monthly fixed total</span>
          <strong>{money(totalMonthly)}</strong>
        </div>
        <div>
          <span>Protected this cycle</span>
          <strong>{money(state.summary.protectedBillsPaise)}</strong>
        </div>
        <div>
          <span>Paid this cycle</span>
          <strong>
            {paidCount} of {state.bills.length}
          </strong>
        </div>
      </section>

      <section className="bills-section">
        <div className="section-heading">
          <h2>This cycle’s fixed bills</h2>
          <span>Payday: {ordinalDay(state.plan.payday)}</span>
        </div>

        {state.bills.length === 0 ? (
          <div className="home-empty">
            <p>
              No recurring bills yet. Add rent, utilities, subscriptions or SIPs so Rema protects them before
              computing your daily limit.
            </p>
            <button className="text-button" onClick={() => setEditing('new')}>
              <Plus size={15} aria-hidden="true" /> Add your first bill
            </button>
          </div>
        ) : (
          <ul className="journal-list">
            {state.bills.map((bill) => {
              const paid = bill.paidExpenseId !== null;
              return (
                <li key={bill.id} className={'bill-row' + (paid ? ' is-paid' : '')}>
                  <span className="date-tile">
                    <small>Due</small>
                    <b>{bill.dueDay}</b>
                  </span>
                  <div className="row-body">
                    <strong>{bill.title}</strong>
                    <small>
                      Due on the {ordinalDay(bill.dueDay)} ·{' '}
                      {paid ? (
                        <span className="bill-paid-tag">
                          <CheckCircle2 size={12} aria-hidden="true" /> Paid this cycle
                        </span>
                      ) : (
                        'Protected from daily limit'
                      )}
                    </small>
                  </div>
                  <span className="row-value">{money(bill.amountPaise)}</span>
                  <div className="bill-actions">
                    {paid ? (
                      <button
                        className="text-button"
                        aria-busy={busyId === bill.id}
                        disabled={busyId === bill.id}
                        onClick={() => void undoPaid(bill)}
                      >
                        <RotateCcw size={14} aria-hidden="true" /> Undo
                      </button>
                    ) : (
                      <button className="button secondary" onClick={() => setPaying(bill)}>
                        <Check size={15} aria-hidden="true" /> Mark paid
                      </button>
                    )}
                    <button
                      className="icon-button"
                      aria-label={`Edit ${bill.title}`}
                      onClick={() => setEditing(bill)}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="cycles-section">
        <div className="section-heading">
          <h2>Past payday cycles</h2>
          <span>{state.cycles.length} archived</span>
        </div>
        {state.cycles.length === 0 ? (
          <p className="bills-empty-note">
            When a payday cycle ends and you roll over to the next month, a snapshot of what you spent and
            saved stays archived here.
          </p>
        ) : (
          <div className="cycles-grid">
            {state.cycles.map((c) => (
              <article className="cycle-card" key={c.id}>
                <div className="cycle-card-head">
                  <strong>{c.name}</strong>
                  <span>
                    {dateLabel(c.cycleStart)} – {dateLabel(c.endDate)}
                  </span>
                </div>
                <dl>
                  <div>
                    <dt>Opening</dt>
                    <dd>{money(c.openingPaise)}</dd>
                  </div>
                  <div>
                    <dt>Total spent ({c.expenseCount})</dt>
                    <dd>{money(c.spentPaise)}</dd>
                  </div>
                  <div>
                    <dt>Flexible left</dt>
                    <dd className={c.flexibleLeftPaise < 0 ? 'deficit' : 'mint'}>
                      {signedMoney(c.flexibleLeftPaise)}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>

      {editing && (
        <BillEditorDialog
          bill={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onDone={(msg) => {
            setEditing(null);
            setNote(msg);
          }}
        />
      )}
      {paying && (
        <PayBillDialog
          bill={paying}
          onClose={() => setPaying(null)}
          onDone={(msg) => {
            setPaying(null);
            setNote(msg);
          }}
        />
      )}
      {rollingOver && (
        <RolloverDialog
          onClose={() => setRollingOver(false)}
          onDone={(msg) => {
            setRollingOver(false);
            setNote(msg);
          }}
        />
      )}
    </>
  );
}
