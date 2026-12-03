import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import Dialog from './Dialog';
import { useWorkspace } from '../workspace';
import { categoryLabel, money, toPaise } from '../utils';
import type { Category, Expense } from '../types';

export default function ExpenseDialog({
  onClose,
  notify,
  expense,
}: {
  onClose: () => void;
  notify: (message: string) => void;
  expense?: Expense;
}) {
  const { state, run } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [category, setCategory] = useState<Category>(expense?.category ?? 'grocery');
  const [removing, setRemoving] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      const next = removing
        ? await run('expense.remove', { id: expense?.id })
        : await run(expense ? 'expense.correct' : 'expense.add', {
            id: expense?.id,
            title: String(data.get('title')).trim(),
            amountPaise: toPaise(data.get('amount')),
            category,
            date: data.get('date'),
          });
      notify(
        (removing ? 'Expense removed. ' : 'Expense recorded. ') +
          'Your flexible balance is ' +
          money(next.summary.availablePaise) +
          '.',
      );
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={expense ? 'Correct an expense' : 'Add an expense'}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="dialog-body form-stack" onSubmit={submit}>
        <label className="field">
          What was it for?
          <input
            name="title"
            defaultValue={expense?.title}
            placeholder="e.g. Vegetables at the market"
            maxLength={120}
            required
            autoFocus
          />
        </label>
        <div className="form-grid">
          <label className="field">
            Amount paid
            <span className="input-affix">
              <span>₹</span>
              <input
                name="amount"
                type="number"
                defaultValue={expense && expense.amountPaise / 100}
                inputMode="decimal"
                min={expense?.outingId ? '0' : '0.01'}
                step="0.01"
                max="100000000"
                placeholder="0.00"
                required
              />
            </span>
          </label>
          <label className="field">
            Date
            <input
              name="date"
              type="date"
              required
              defaultValue={expense?.date ?? state.today}
              max={state.today}
            />
          </label>
        </div>
        <label className="field">
          Category
          <select
            name="category"
            disabled={Boolean(expense?.outingId)}
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
          >
            {Object.entries(categoryLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {!expense && category === 'outing' && state.outings.some((o) => o.status === 'planned') && (
          <p className="form-intro">
            For a planned outing,{' '}
            <a href="#/outings" onClick={onClose}>
              record the actual cost in Outings
            </a>{' '}
            to release the money set aside for it.
          </p>
        )}
        {expense && !removing && (
          <button className="text-button danger-text" type="button" onClick={() => setRemoving(true)}>
            Remove this expense
          </button>
        )}
        {removing && (
          <p className="form-intro">
            Remove this spending record?{' '}
            {expense?.outingId
              ? 'The original outing will reopen with its estimate set aside.'
              : 'You can adjust any related food quantities in Pantry.'}
          </p>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            className="button secondary"
            type="button"
            onClick={removing ? () => setRemoving(false) : onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className={removing ? 'button danger' : 'button primary'}
            formNoValidate={removing}
            disabled={busy}
          >
            {!expense && <Plus size={16} />}{' '}
            {busy ? 'Saving…' : removing ? 'Confirm removal' : 'Save expense'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
