import { useState, type FormEvent } from 'react';
import { ArrowRight, Download, FileSpreadsheet, Trash2 } from 'lucide-react';
import Dialog from './Dialog';
import { useWorkspace } from '../workspace';
import { categoryLabel, downloadCsv, downloadJson } from '../utils';
import PlanFields, { planValues } from './PlanFields';

export default function PlanDialog({
  onClose,
  notify,
}: {
  onClose: () => void;
  notify: (s: string) => void;
}) {
  const { state, run, erase } = useWorkspace();
  const [tab, setTab] = useState<'plan' | 'privacy'>('plan');
  const [intent, setIntent] = useState<'form' | 'delete'>('form');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await run('plan.update', planValues(event.currentTarget, state.today));
      notify('Plan figures updated.');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmErase() {
    setBusy(true);
    setError('');
    try {
      await erase();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const rows: string[][] = [
      ['Date', 'Title', 'Category', 'Amount (INR)'],
      ...state.expenses.map((e) => [
        e.date,
        e.title,
        categoryLabel[e.category],
        (e.amountPaise / 100).toFixed(2),
      ]),
    ];
    downloadCsv(rows, 'rema-expenses-' + state.today + '.csv');
  }

  return (
    <Dialog
      title="Plan settings"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {intent === 'delete' ? (
        <div className="dialog-body">
          <h3>Erase this workspace?</h3>
          <p>
            This permanently deletes your cycle plan, recurring bills, expenses, holds and past cycle
            history. Download a copy first if you want to keep it.
          </p>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button className="button secondary" disabled={busy} onClick={() => setIntent('form')}>
              Keep workspace
            </button>
            <button
              className="button danger"
              aria-busy={busy}
              disabled={busy}
              onClick={() => void confirmErase()}
            >
              {busy ? 'Erasing…' : 'Erase workspace'}
            </button>
          </div>
        </div>
      ) : (
        <div className="dialog-tabs" role="group" aria-label="Plan settings sections">
          <button type="button" aria-pressed={tab === 'plan'} onClick={() => setTab('plan')}>
            Plan figures
          </button>
          <button type="button" aria-pressed={tab === 'privacy'} onClick={() => setTab('privacy')}>
            Your data
          </button>
        </div>
      )}

      {intent === 'form' && tab === 'privacy' && (
        <div className="dialog-body form-stack">
          <h3>Your browser holds the key.</h3>
          <p>
            Your workspace is tied to a private, encrypted session in this browser. Clearing site cookies
            disconnects this browser profile, so download a backup anytime to keep an offline copy.
          </p>
          <p>
            Payment screenshots and pasted SMS alerts are processed directly inside your browser and are
            never uploaded to external servers. Read our <a href="#/privacy" onClick={onClose}>Privacy Policy</a>.
          </p>
          <div className="export-buttons">
            <button
              type="button"
              className="button secondary wide"
              onClick={() => downloadJson(state, 'rema-workspace-' + state.today + '.json')}
            >
              <Download size={16} aria-hidden="true" /> Download JSON backup
            </button>
            <button type="button" className="button ghost wide" onClick={exportCsv}>
              <FileSpreadsheet size={16} aria-hidden="true" /> Export expenses (CSV)
            </button>
          </div>
          <button
            type="button"
            className="text-button danger-text"
            onClick={() => {
              setError('');
              setIntent('delete');
            }}
          >
            <Trash2 size={16} aria-hidden="true" /> Erase this workspace
          </button>
        </div>
      )}

      <div hidden={intent !== 'form' || tab !== 'plan'}>
        <form onSubmit={submit} className="dialog-body form-stack">
          <p className="form-intro">
            Update your opening balance, payday date or reserve. Existing bills and recorded expenses stay
            intact.
          </p>
          <PlanFields today={state.today} plan={state.plan} />
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" className="button secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="button primary" aria-busy={busy} disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
