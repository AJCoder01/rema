import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, Check, ChevronDown, MapPin, Plus, Receipt, Utensils } from 'lucide-react';
import { api, useWorkspace } from '../workspace';
import { dateLabel, money, toPaise } from '../utils';
import Dialog from '../components/Dialog';
import type { Outing } from '../types';
import './outings.css';

interface Preview {
  version: number;
  totalPaise: number;
  maxBillPaise: number;
  remainingFlexiblePaise: number;
  shortfallPaise: number;
}
function amount(value: string) {
  try {
    return toPaise(value);
  } catch {
    return null;
  }
}
function daily(flexible: number, days: number) {
  return days ? money(Math.floor(Math.max(0, flexible) / days)) : 'Cycle ended';
}
function AmountField({
  label,
  name,
  value,
  onChange,
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
}) {
  return (
    <label className="field">
      {label}
      <span className="input-affix">
        <span>₹</span>
        <input
          name={name}
          aria-label={label}
          type="number"
          inputMode="decimal"
          min="0"
          max="100000000"
          step="0.01"
          placeholder="0"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
    </label>
  );
}

function usePreview(food: number | null, travel: number | null, version: number) {
  const { refresh } = useWorkspace();
  const [quote, setQuote] = useState<{ key: string; data?: Preview; error?: string }>();
  const key = [food, travel, version].join('/');
  useEffect(() => {
    if (food === null || travel === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api<Preview>('/api/preview/outing', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ foodPaise: food, travelPaise: travel }),
        });
        if (data.version !== version) {
          await refresh();
          return;
        }
        if (!controller.signal.aborted) setQuote({ key, data });
      } catch (error) {
        if (!controller.signal.aborted) setQuote({ key, error: (error as Error).message });
      }
    }, 140);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [food, travel, version, key, refresh]);
  return quote?.key === key ? quote : undefined;
}

function CheckOuting({ onSaved }: { onSaved: (note: string) => void }) {
  const { state, run } = useWorkspace();
  const { summary, plan, today } = state;
  const [foodText, setFood] = useState('');
  const [travelText, setTravel] = useState('');
  const [floorText, setFloor] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const food = amount(foodText),
    travel = amount(travelText),
    floor = amount(floorText);
  const quote = usePreview(food, travel, state.version);
  const preview = quote?.data;
  const days = summary.daysLeft;
  const kept = (floor ?? 0) * days;
  const room = summary.availablePaise - kept - (travel ?? 0);
  const cap = Math.max(0, room);
  const hasPrice = foodText.length > 0;
  const gap = preview ? Math.max(0, kept - preview.remainingFlexiblePaise) : 0;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!preview || busy || floor === null) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const venue = String(f.get('venue')).trim();
      const next = await run('outing.save', {
        title: String(f.get('title')).trim() || venue || 'Dinner out',
        venue,
        date: f.get('date'),
        foodPaise: food,
        travelPaise: travel,
      });
      onSaved(money(preview.totalPaise) + ' set aside. ' + balanceNote(next.summary.availablePaise, days));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="outing-check" aria-label="Check an outing">
      <form className="panel outing-form form-stack" onSubmit={submit}>
        <h2>What’s the plan?</h2>
        <label className="field">
          Place or invitation
          <input name="venue" maxLength={120} placeholder="e.g. Dinner at MTR" />
        </label>
        <div className="form-grid">
          <AmountField
            label="Your share of the bill"
            name="food"
            value={foodText}
            onChange={setFood}
            required
          />
          <AmountField label="Return travel" name="travel" value={travelText} onChange={setTravel} />
        </div>
        <p className="out-hint">Include tax, tips and anything else you expect to pay.</p>
        <label className="field">
          When?
          <input type="date" name="date" min={today} max={plan.endDate} defaultValue={today} required />
        </label>
        <details className="out-details">
          <summary>
            Keep extra for each day or name this outing <ChevronDown size={15} />
          </summary>
          <div className="form-stack">
            <AmountField label="Keep flexible per day" name="floor" value={floorText} onChange={setFloor} />
            <p className="out-hint">
              Use this figure for this comparison. Your usual bills, groceries, reserve and other outings are
              already covered in the calculation.
            </p>
            <label className="field">
              Outing name
              <input name="title" maxLength={120} placeholder="e.g. Friday with friends" />
            </label>
          </div>
        </details>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary" disabled={busy || !preview || floor === null || !hasPrice}>
          {busy ? 'Setting money aside…' : 'Plan this outing'} <ArrowRight size={17} />
        </button>
        <p className="out-hint">Planning sets money aside. Record the actual bill when you’re back.</p>
      </form>
      <section className="outing-answer" aria-label="Your outing estimate">
        <span className="kicker">
          <Utensils size={15} /> Your spending limit
        </span>
        <div className="limit-price">{money(cap)}</div>
        <p>Maximum for your share of the bill after travel{kept > 0 ? ' and your daily cushion' : ''}.</p>
        <div aria-live="polite" className="out-result">
          {quote?.error ? (
            <p role="alert">{quote.error}</p>
          ) : food === null || travel === null || floor === null ? (
            <p>Use a positive amount or zero, with up to two decimal places.</p>
          ) : !preview ? (
            <p>Checking your plan…</p>
          ) : !hasPrice ? (
            <p>
              {room < 0
                ? 'Travel and the money you want to protect already exceed your flexible balance by ' +
                  money(-room) +
                  '.'
                : 'Enter the price at a place you’re considering to see how it fits.'}
            </p>
          ) : (
            <>
              <h2>{gap ? 'I’d look for a lower-cost option.' : 'Yes, this fits your plan.'}</h2>
              <p>
                {gap
                  ? room < 0
                    ? 'Even with a free meal, you’d need to free up ' +
                      money(-room) +
                      ' for this plan. Try a closer place or revisit a future outing.'
                    : 'Bringing the bill down by ' +
                      money(gap) +
                      ' would keep everything you’ve set aside covered.'
                  : 'The full outing comes to ' +
                    money(preview.totalPaise) +
                    '. Your protected amounts still fit.'}
              </p>
              <div className="choice-pair">
                {[
                  { label: 'Go as planned', left: preview.remainingFlexiblePaise },
                  { label: 'Skip this one', left: summary.availablePaise },
                ].map(({ label, left }) => (
                  <div key={label}>
                    <strong>{label}</strong>
                    <b>{money(Math.abs(left))}</b>
                    <span>{left < 0 ? 'gap to cover' : 'flexible left'}</span>
                    <small>{daily(left, days)} per day</small>
                  </div>
                ))}
              </div>
              <p className="out-hint">
                Daily amounts spread flexible money across {days} {days === 1 ? 'day' : 'days'}, including
                today. You can still choose either option.
              </p>
            </>
          )}
        </div>
        <details className="out-details">
          <summary>
            How Rema worked this out <ChevronDown size={15} />
          </summary>
          <dl className="budget-legend">
            {(
              [
                ['Current balance', summary.balancePaise],
                ['Groceries remaining', summary.groceryLeftPaise],
                ['Bills remaining', summary.billsLeftPaise],
                ['Reserve', summary.reservePaise],
                ['Already planned', summary.heldPaise],
                ['Extra daily cushion', kept],
                ['Return travel', travel ?? 0],
              ] as const
            ).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{money(value)}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>
    </section>
  );
}
function balanceNote(left: number, days: number) {
  if (left < 0)
    return money(-left) + ' still needs a home. Review your next outing or adjust the amounts you protect.';
  return (
    money(left) +
    ' stays flexible.' +
    (days ? ' That’s ' + daily(left, days) + ' per day through the end of this plan.' : '')
  );
}
function Settle({
  outing,
  cancel,
  close,
  done,
}: {
  outing: Outing;
  cancel: boolean;
  close: () => void;
  done: (note: string) => void;
}) {
  const { state, run } = useWorkspace();
  const held = outing.foodPaise + outing.travelPaise;
  const [paid, setPaid] = useState(String(held / 100));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const left = state.summary.availablePaise + held - (cancel ? 0 : (amount(paid) ?? 0));
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      const next = cancel
        ? await run('outing.cancel', { id: outing.id })
        : await run('outing.record', { id: outing.id, actualPaise: toPaise(paid), date: form.get('date') });
      done(
        (cancel ? 'Outing cancelled. ' : 'Actual cost recorded. ') +
          balanceNote(next.summary.availablePaise, next.summary.daysLeft),
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={cancel ? 'Cancel this outing?' : 'What did you spend?'}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form className="dialog-body form-stack" onSubmit={submit}>
        <h3>{outing.title}</h3>
        <p className="form-intro">
          {cancel
            ? 'This releases the ' + money(held) + ' you set aside.'
            : 'You set aside ' +
              money(held) +
              '. Enter the final total including travel, and Rema will adjust the remaining days.'}
        </p>
        {!cancel && (
          <>
            <AmountField label="Total paid" name="paid" value={paid} onChange={setPaid} required />
            <label className="field">
              Date paid
              <input
                name="date"
                type="date"
                defaultValue={outing.date <= state.today ? outing.date : state.today}
                max={state.today}
                required
              />
            </label>
          </>
        )}
        <p className="out-adjustment" aria-live="polite">
          {balanceNote(left, state.summary.daysLeft)}
        </p>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button className="button secondary" type="button" disabled={busy} onClick={close}>
            Go back
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? 'Updating…' : cancel ? 'Cancel outing' : 'Record actual cost'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Outings() {
  const { state } = useWorkspace();
  const query = new URLSearchParams(window.location.hash.split('?')[1]);
  const [checking, setChecking] = useState(query.has('new') || !state.outings.length);
  const [editing, setEditing] = useState<{ outing: Outing; cancel: boolean } | null>(null);
  const [note, setNote] = useState('');
  const upcoming = state.outings
    .filter((o) => o.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date));
  const history = state.outings.filter((o) => o.status !== 'planned');
  const done = (message: string) => {
    setNote(message);
    setEditing(null);
    setChecking(false);
    window.scrollTo(0, 0);
  };
  return (
    <>
      <div className="page-intro">
        <div>
          <span className="kicker">
            <CalendarDays size={15} /> Through {dateLabel(state.plan.endDate)}
          </span>
          <h1>
            Outings<span className="heading-dot">.</span>
          </h1>
          <p>{balanceNote(state.summary.availablePaise, state.summary.daysLeft)}</p>
        </div>
        <button
          className={'button ' + (checking ? 'secondary' : 'primary')}
          onClick={() => {
            setChecking(!checking);
            setNote('');
          }}
        >
          {!checking && <Plus size={17} />}
          {checking ? 'Close planner' : 'Check an outing'}
        </button>
      </div>
      {note && (
        <p className="out-adjustment" role="status">
          <Check size={17} /> {note}
        </p>
      )}
      {checking && <CheckOuting onSaved={done} />}
      <section className="outing-list">
        <div className="section-heading">
          <h2>Planned outings</h2>
          <span>{money(state.summary.heldPaise)} set aside</span>
        </div>
        {upcoming.length === 0 && (
          <p className="out-hint">When you choose an outing, you can record the final cost here.</p>
        )}
        {upcoming.map((o) => (
          <article
            key={o.id}
            className={'outing-row' + (query.get('outing') === o.id ? ' selected-outing' : '')}
          >
            <div className="date-tile">
              <small>{dateLabel(o.date, { month: 'short' })}</small>
              <b>{dateLabel(o.date, { day: 'numeric' })}</b>
            </div>
            <div className="row-body">
              <strong>{o.title}</strong>
              <small>
                {o.venue && (
                  <>
                    <MapPin size={13} aria-hidden="true" />
                    {o.venue} ·{' '}
                  </>
                )}
                {money(o.foodPaise)} bill + {money(o.travelPaise)} travel
              </small>
            </div>
            <div className="outing-actions">
              <button className="button secondary" onClick={() => setEditing({ outing: o, cancel: false })}>
                <Receipt size={15} />
                Record cost
              </button>
              <button className="text-button" onClick={() => setEditing({ outing: o, cancel: true })}>
                Cancel
              </button>
            </div>
          </article>
        ))}
      </section>
      {history.length > 0 && (
        <section className="outing-list">
          <div className="section-heading">
            <h2>Past decisions</h2>
          </div>
          {history.map((o) => (
            <div className="outing-row" key={o.id}>
              <div className="row-body">
                <strong>{o.title}</strong>
                <small>
                  Planned for {dateLabel(o.date)} · {money(o.foodPaise + o.travelPaise)} estimate
                </small>
              </div>
              <span className="row-value">
                {o.status === 'recorded' ? money(o.actualPaise ?? 0) + ' paid' : 'Cancelled'}
              </span>
            </div>
          ))}
        </section>
      )}
      {editing && <Settle {...editing} close={() => setEditing(null)} done={done} />}
    </>
  );
}
