import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Plus, Receipt, Scale, Users, X } from 'lucide-react';
import { api, useWorkspace } from '../workspace';
import { categoryLabel, dateLabel, money, signedMoney, toPaise } from '../utils';
import Dialog from '../components/Dialog';
import RunwayChart from '../components/RunwayChart';
import type { Category, Decision, DecisionPreview } from '../types';
import './decide.css';

const SPLIT_OPTIONS = [1, 2, 3, 4, 5, 6];
const DECISION_CATEGORIES: Category[] = ['food', 'shopping', 'travel', 'other'];

function parseAmount(value: string) {
  try {
    return toPaise(value);
  } catch {
    return null;
  }
}

function useDecisionPreview(
  totalCostPaise: number | null,
  splitCount: number,
  extraPaise: number | null,
  version: number,
) {
  const { refresh } = useWorkspace();
  const [quote, setQuote] = useState<{ key: string; data?: DecisionPreview; error?: string }>();
  const key = [totalCostPaise, splitCount, extraPaise, version].join('/');

  useEffect(() => {
    if (totalCostPaise === null || extraPaise === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api<DecisionPreview>('/api/preview/decision', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ totalCostPaise, splitCount, extraPaise }),
        });
        if (data.version !== version) {
          await refresh();
          return;
        }
        if (!controller.signal.aborted) setQuote({ key, data });
      } catch (error) {
        if (!controller.signal.aborted) setQuote({ key, error: (error as Error).message });
      }
    }, 120);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [totalCostPaise, splitCount, extraPaise, version, key, refresh]);

  return quote?.key === key ? quote : undefined;
}

const VERDICT_COPY: Record<DecisionPreview['verdict'], { badge: string; heading: string; cls: string }> = {
  comfortable: {
    badge: 'Fits limit',
    heading: 'Fits today’s safe limit.',
    cls: 'ok',
  },
  tight: {
    badge: 'Over today’s pace',
    heading: 'Fits your cycle, and lowers tomorrow’s pace.',
    cls: 'tight',
  },
  stretch: {
    badge: 'Tightens runway',
    heading: 'Takes a noticeable share of your remaining daily limit.',
    cls: 'tight',
  },
  over: {
    badge: 'Exceeds flexible cash',
    heading: 'Dips into protected bills or reserve.',
    cls: 'over',
  },
};

function Simulator({ onDone }: { onDone: (msg: string) => void }) {
  const { state, run } = useWorkspace();
  const { plan, summary, today } = state;
  const [title, setTitle] = useState('');
  const [costText, setCostText] = useState('');
  const [extraText, setExtraText] = useState('');
  const [splitCount, setSplitCount] = useState(1);
  const [category, setCategory] = useState<Category>('food');
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState<'hold' | 'buy' | null>(null);
  const [error, setError] = useState('');

  const totalCostPaise = parseAmount(costText);
  const extraPaise = parseAmount(extraText);
  const quote = useDecisionPreview(totalCostPaise, splitCount, extraPaise, state.version);
  const preview = quote?.data;
  const hasAmount = costText.trim().length > 0 && (totalCostPaise ?? 0) > 0;

  async function saveHold(e: FormEvent) {
    e.preventDefault();
    if (!preview || !hasAmount || busy) return;
    setBusy('hold');
    setError('');
    try {
      const next = await run('decision.save', {
        title: title.trim() || 'Planned purchase',
        category,
        totalCostPaise,
        splitCount,
        extraPaise: extraPaise ?? 0,
        date,
      });
      onDone(
        `Held ${money(preview.totalPaise)} for ${title.trim() || 'your purchase'}. ` +
          `Flexible cash remaining: ${signedMoney(next.summary.availablePaise)}.`,
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function buyNow() {
    if (!preview || !hasAmount || busy) return;
    setBusy('buy');
    setError('');
    try {
      const next = await run('expense.add', {
        title: title.trim() || 'Purchase',
        category,
        amountPaise: preview.totalPaise,
        date: date <= today ? date : today,
      });
      onDone(
        `Logged ${money(preview.totalPaise)}. ` +
          (next.summary.safeTodayPaise >= 0
            ? `${money(next.summary.safeTodayPaise)} safe left today.`
            : `${money(Math.abs(next.summary.safeTodayPaise))} over today’s pace.`),
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const verdictInfo = preview ? VERDICT_COPY[preview.verdict] : null;

  return (
    <section className="decide-grid" aria-label="Simulate a purchase or bill split">
      <form className="panel decide-form form-stack" onSubmit={saveHold}>
        <h2>What are you considering?</h2>
        <label className="field">
          Purchase, outing or plan
          <input
            name="title"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Friday dinner at MTR, sneakers, concert tickets"
          />
        </label>

        <div className="form-grid">
          <label className="field">
            {splitCount > 1 ? 'Total bill before split' : 'Price / bill'}
            <span className="input-affix">
              <span aria-hidden="true">₹</span>
              <input
                name="totalCost"
                type="number"
                inputMode="decimal"
                min="0"
                max="100000000"
                step="0.01"
                placeholder="e.g. 2400"
                required
                value={costText}
                onChange={(e) => setCostText(e.target.value)}
              />
            </span>
          </label>
          <label className="field">
            Extra travel or fees
            <span className="input-affix">
              <span aria-hidden="true">₹</span>
              <input
                name="extra"
                type="number"
                inputMode="decimal"
                min="0"
                max="100000000"
                step="0.01"
                placeholder="0"
                value={extraText}
                onChange={(e) => setExtraText(e.target.value)}
              />
            </span>
          </label>
        </div>

        <div className="split-picker">
          <div className="split-picker-head">
            <span>
              <Users size={14} aria-hidden="true" /> Split bill between
            </span>
            <strong>
              {splitCount === 1
                ? 'Just me'
                : `${splitCount} people` +
                  (preview && hasAmount ? ` · Your share ${money(preview.yourSharePaise)}` : '')}
            </strong>
          </div>
          <div className="split-chips" role="group" aria-label="Number of people splitting">
            {SPLIT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                className={splitCount === count ? 'active' : ''}
                aria-pressed={splitCount === count}
                onClick={() => setSplitCount(count)}
              >
                {count === 1 ? '1×' : `÷${count}`}
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid">
          <label className="field">
            Category
            <select
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
            >
              {DECISION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            When
            <input
              type="date"
              name="date"
              min={today}
              max={plan.endDate}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="decide-submit-row">
          <button
            className="button primary"
            aria-busy={busy === 'hold'}
            disabled={busy !== null || !preview || !hasAmount}
          >
            {busy === 'hold' ? 'Holding…' : 'Hold this money'} <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="button secondary"
            aria-busy={busy === 'buy'}
            disabled={busy !== null || !preview || !hasAmount}
            onClick={() => void buyNow()}
          >
            {busy === 'buy' ? 'Logging…' : 'Log as spent now'}
          </button>
        </div>
        <p className="decide-hint">
          Previewing changes nothing. Holding reserves your share until you settle the real bill.
        </p>
      </form>

      <section className="decide-verdict" aria-label="Affordability verdict">
        <div className="verdict-top">
          <span className="kicker">
            <Scale size={15} aria-hidden="true" /> Your share
          </span>
          {verdictInfo && hasAmount && (
            <span className={'sim-pill ' + verdictInfo.cls}>{verdictInfo.badge}</span>
          )}
        </div>

        <div className="verdict-amount">
          {preview && hasAmount ? money(preview.totalPaise) : money(0)}
          {preview && hasAmount && splitCount > 1 && (
            <span>
              ({money(preview.yourSharePaise)} share
              {preview.extraPaise > 0 ? ` + ${money(preview.extraPaise)} extra` : ''})
            </span>
          )}
        </div>

        <div aria-live="polite" className="verdict-body">
          {quote?.error ? (
            <p role="alert" className="form-error">
              {quote.error}
            </p>
          ) : !hasAmount ? (
            <p className="verdict-empty">
              Enter a price or shared bill on the left to see how it shifts today’s Safe-to-Spend and bends
              your payday runway.
            </p>
          ) : !preview ? (
            <p className="verdict-empty">Calculating runway impact…</p>
          ) : (
            <>
              <h3>{verdictInfo!.heading}</h3>
              <div className="choice-pair">
                <div>
                  <strong>If you go / buy</strong>
                  <b className={preview.safeTodayAfterPaise < 0 ? 'deficit' : 'mint'}>
                    {signedMoney(preview.safeTodayAfterPaise)}
                  </b>
                  <span>{preview.safeTodayAfterPaise < 0 ? 'over today’s pace' : 'safe left today'}</span>
                  <small>{money(preview.dailyRateAfterPaise)}/day avg through payday</small>
                </div>
                <div>
                  <strong>If you skip it</strong>
                  <b className={preview.safeTodayBeforePaise < 0 ? 'deficit' : ''}>
                    {signedMoney(preview.safeTodayBeforePaise)}
                  </b>
                  <span>{preview.safeTodayBeforePaise < 0 ? 'over today’s pace' : 'safe left today'}</span>
                  <small>{money(preview.dailyRateBeforePaise)}/day avg through payday</small>
                </div>
              </div>

              <RunwayChart
                points={preview.runwayBefore}
                comparePoints={preview.runwayAfter}
                today={today}
                label="Runway comparison before and after this purchase"
              />
            </>
          )}
        </div>

        {summary.daysLeft === 0 && (
          <p className="form-error">Your cycle ended. Roll over in Bills before holding new purchases.</p>
        )}
      </section>
    </section>
  );
}

function SettleDialog({
  decision,
  cancel,
  onClose,
  onDone,
}: {
  decision: Decision;
  cancel: boolean;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const { state, run } = useWorkspace();
  const held = decision.yourSharePaise + decision.extraPaise;
  const [paid, setPaid] = useState(String(held / 100));
  const [date, setDate] = useState(decision.date <= state.today ? decision.date : state.today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const next = cancel
        ? await run('decision.cancel', { id: decision.id })
        : await run('decision.settle', { id: decision.id, actualPaise: toPaise(paid), date });
      onDone(
        (cancel ? `Released ${money(held)} hold. ` : `Recorded final cost for ${decision.title}. `) +
          `Flexible cash remaining: ${signedMoney(next.summary.availablePaise)}.`,
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={cancel ? 'Release this hold?' : 'Record actual spend'}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="dialog-body form-stack" onSubmit={submit}>
        <h3>{decision.title}</h3>
        <p className="form-intro">
          {cancel
            ? `Cancelling immediately frees ${money(held)} back into your daily Safe-to-Spend.`
            : `You held ${money(held)}. Enter the real amount you paid and Rema will adjust your remaining days.`}
        </p>
        {!cancel && (
          <div className="form-grid">
            <label className="field">
              Actual paid (₹)
              <span className="input-affix">
                <span aria-hidden="true">₹</span>
                <input
                  name="paid"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="100000000"
                  step="0.01"
                  value={paid}
                  onChange={(e) => setPaid(e.target.value)}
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
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            Go back
          </button>
          <button className="button primary" aria-busy={busy} disabled={busy}>
            {busy ? 'Updating…' : cancel ? 'Release hold' : 'Save actual cost'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Decide() {
  const { state } = useWorkspace();
  const query = new URLSearchParams(window.location.hash.split('?')[1]);
  const [openSim, setOpenSim] = useState(true);
  const [settling, setSettling] = useState<{ decision: Decision; cancel: boolean } | null>(null);
  const [note, setNote] = useState('');

  const planned = state.decisions
    .filter((d) => d.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date));
  const past = state.decisions.filter((d) => d.status !== 'planned');

  const done = (msg: string) => {
    setNote(msg);
    setSettling(null);
    window.scrollTo(0, 0);
  };

  return (
    <>
      <div className="page-intro">
        <div>
          <span className="kicker">Purchase &amp; split simulator</span>
          <h1>
            Can I <em>afford</em> this<span className="heading-dot">?</span>
          </h1>
          <p>
            Test any dinner, split bill or purchase before committing. Your bills and reserve stay protected.
          </p>
        </div>
        <button
          className={'button ' + (openSim ? 'ghost' : 'primary')}
          onClick={() => setOpenSim(!openSim)}
        >
          {!openSim && <Plus size={16} aria-hidden="true" />}
          {openSim ? 'Hide simulator' : 'Test a purchase'}
        </button>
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

      {openSim && <Simulator onDone={done} />}

      <section className="decide-list">
        <div className="section-heading">
          <h2>Held purchases</h2>
          <span>{money(state.summary.heldPaise)} held</span>
        </div>
        {planned.length === 0 ? (
          <p className="decide-hint">
            When you hold a planned purchase or outing, it appears here until you settle the real bill.
          </p>
        ) : (
          planned.map((item) => (
            <article
              key={item.id}
              className={'decide-row' + (query.get('item') === item.id ? ' selected-row' : '')}
            >
              <div className="date-tile">
                <small>{dateLabel(item.date, { month: 'short' })}</small>
                <b>{dateLabel(item.date, { day: 'numeric' })}</b>
              </div>
              <div className="row-body">
                <strong>{item.title}</strong>
                <small>
                  {categoryLabel[item.category]}
                  {item.splitCount > 1
                    ? ` · ${money(item.totalCostPaise)} ÷ ${item.splitCount} = ${money(item.yourSharePaise)}`
                    : ` · ${money(item.yourSharePaise)}`}
                  {item.extraPaise > 0 ? ` + ${money(item.extraPaise)} extra` : ''}
                </small>
              </div>
              <div className="decide-actions">
                <button
                  className="button secondary"
                  onClick={() => setSettling({ decision: item, cancel: false })}
                >
                  <Receipt size={15} aria-hidden="true" /> Record actual
                </button>
                <button
                  className="text-button"
                  onClick={() => setSettling({ decision: item, cancel: true })}
                >
                  Release
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      {past.length > 0 && (
        <section className="decide-list">
          <div className="section-heading">
            <h2>Settled &amp; skipped</h2>
          </div>
          {past.map((item) => (
            <div className="decide-row" key={item.id}>
              <div className="row-body">
                <strong>{item.title}</strong>
                <small>
                  Planned for {dateLabel(item.date)} · {money(item.yourSharePaise + item.extraPaise)} estimate
                </small>
              </div>
              <span className="row-value">
                {item.status === 'recorded' ? `${money(item.actualPaise ?? 0)} paid` : 'Skipped'}
              </span>
            </div>
          ))}
        </section>
      )}

      {settling && <SettleDialog {...settling} onClose={() => setSettling(null)} onDone={done} />}
    </>
  );
}
