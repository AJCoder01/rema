import { useState, type FormEvent } from 'react';
import { Download, Trash2, ArrowRight } from 'lucide-react';
import Dialog from './Dialog';
import { api, useWorkspace } from '../workspace';
import { dateLabel, downloadJson, money, offsetDate, toPaise } from '../utils';
import type { Plan } from '../types';

export default function PlanDialog({
  onClose,
  notify,
  starting,
}: {
  onClose: () => void;
  notify: (s: string) => void;
  starting: boolean;
}) {
  const { state, run, refresh } = useWorkspace();
  const { plan, mode } = state;
  const [tab, setTab] = useState<'plan' | 'privacy'>('plan');
  const [intent, setIntent] = useState<'form' | 'delete' | 'start'>('form');
  const [payload, setPayload] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(values: object) {
    setBusy(true);
    try {
      await run(starting ? 'plan.start' : 'plan.update', values);
      notify(starting ? 'Your personal plan is ready.' : 'Your plan has been updated.');
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setIntent('form');
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const f = new FormData(event.currentTarget);
    try {
      const values = {
        name: String(f.get('name')).trim() || 'My plan',
        locality: String(f.get('locality')).trim() || 'Bengaluru',
        endDate: String(f.get('endDate')),
        openingPaise: toPaise(f.get('opening')),
        groceryPaise: toPaise(f.get('grocery')),
        billsPaise: toPaise(f.get('bills')),
        reservePaise: toPaise(f.get('reserve')),
        proteinGoalG: String(f.get('protein') || '').trim() ? Number(f.get('protein')) : null,
      };
      if (starting) {
        setPayload(values);
        setIntent('start');
      } else void save(values);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function erase() {
    setBusy(true);
    setError('');
    try {
      await api('/api/workspace', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: state.version, workspaceId: state.workspaceId }),
      });
      await refresh();
      notify('Your workspace was erased. A fresh sample is open.');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const currencyField = (label: string, name: string, paise: number, required = false) => (
    <label className="field">
      {label}
      <span className="input-affix">
        <span>₹</span>
        <input
          name={name}
          type="number"
          inputMode="decimal"
          min="0"
          max="100000000"
          step="0.01"
          defaultValue={starting ? undefined : paise / 100}
          placeholder={required ? 'e.g. 12000' : '0'}
          required={required}
        />
      </span>
    </label>
  );
  return (
    <Dialog
      title={starting ? 'Your own plan' : 'Plan settings'}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {intent === 'start' && payload ? (
        <div className="dialog-body">
          <h3>Start with these figures?</h3>
          <p>
            {money(payload.openingPaise)} through {dateLabel(payload.endDate)}, with{' '}
            {money(payload.groceryPaise + payload.billsPaise + payload.reservePaise)} set aside for groceries,
            bills and your reserve.
          </p>
          <p>
            This replaces the sample, including any changes you made to it. Your personal pantry, expenses and
            basket will start empty.
          </p>
          <div className="dialog-actions">
            <button className="button secondary" disabled={busy} onClick={() => setIntent('form')}>
              Go back
            </button>
            <button className="button primary" disabled={busy} onClick={() => void save(payload)}>
              {busy ? 'Starting…' : 'Start personal plan'}
            </button>
          </div>
        </div>
      ) : intent === 'delete' ? (
        <div className="dialog-body">
          <h3>Erase this workspace?</h3>
          <p>
            This permanently removes its spending records, pantry, store quotes and saved cart. Download a
            copy first if you want to keep them.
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
            <button className="button danger" disabled={busy} onClick={() => void erase()}>
              {busy ? 'Erasing…' : 'Erase workspace'}
            </button>
          </div>
        </div>
      ) : (
        <div className="dialog-tabs" aria-label="Plan settings sections">
          <button aria-pressed={tab === 'plan'} onClick={() => setTab('plan')}>
            Plan figures
          </button>
          <button aria-pressed={tab === 'privacy'} onClick={() => setTab('privacy')}>
            Your data
          </button>
        </div>
      )}
      {intent === 'form' && tab === 'privacy' && (
        <div className="dialog-body">
          <h3>This browser holds the key.</h3>
          <p>
            A private cookie opens this workspace. Clearing cookies or switching browsers removes your access.
            Anyone using this browser profile can open it.
          </p>
          <p>
            Your records are stored on the Rema server. Label photos are read on your device. Only the figures
            you confirm are saved.
          </p>
          <button
            className="button secondary wide"
            onClick={() => downloadJson(state, 'rema-daybook-' + state.today + '.json')}
          >
            <Download size={17} /> Download my data
          </button>
          <button
            className="text-button danger-text"
            onClick={() => {
              setError('');
              setIntent('delete');
            }}
          >
            <Trash2 size={16} /> Erase this workspace
          </button>
        </div>
      )}
      <div hidden={intent !== 'form' || tab !== 'plan'}>
        <form onSubmit={submit} className="dialog-body form-stack">
          <p className="form-intro">
            {starting
              ? 'Start with the money you have available and the date it needs to last until.'
              : mode === 'demo'
                ? 'Try different figures in this sample. Use Start my plan for a clean personal workspace.'
                : 'Rema uses your opening figures and recorded spending to update what you have left.'}
          </p>
          <div className="form-grid">
            {currencyField(
              starting ? 'Money available now' : 'Opening balance',
              'opening',
              plan.openingPaise,
              true,
            )}
            <label className="field">
              Plan through
              <input
                type="date"
                name="endDate"
                min={state.today}
                required
                defaultValue={starting ? offsetDate(state.today, 13) : plan.endDate}
              />
            </label>
          </div>
          <div className="form-grid">
            {currencyField('Groceries to protect', 'grocery', plan.groceryPaise)}
            {currencyField('Bills to protect', 'bills', plan.billsPaise)}
          </div>
          <div className="form-grid">
            {currencyField('Keep in reserve', 'reserve', plan.reservePaise)}
            <label className="field">
              Daily protein goal <small>Optional</small>
              <input
                name="protein"
                type="number"
                min="1"
                max="500"
                step="0.1"
                inputMode="decimal"
                defaultValue={starting ? undefined : (plan.proteinGoalG ?? undefined)}
                placeholder="Grams per day"
              />
            </label>
          </div>
          <div className="form-grid">
            <label className="field">
              Plan name
              <input name="name" maxLength={60} defaultValue={starting ? 'My plan' : plan.name} />
            </label>
            <label className="field">
              Grocery locality
              <input name="locality" maxLength={80} defaultValue={starting ? 'Bengaluru' : plan.locality} />
            </label>
          </div>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" className="button secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="button primary" disabled={busy}>
              {busy ? 'Saving…' : starting ? 'Review my plan' : 'Save changes'} <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
