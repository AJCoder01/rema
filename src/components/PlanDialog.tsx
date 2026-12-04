import { useState, type FormEvent } from 'react';
import { Download, Trash2, ArrowRight } from 'lucide-react';
import Dialog from './Dialog';
import { useWorkspace } from '../workspace';
import { downloadJson } from '../utils';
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
      await run('plan.update', planValues(event.currentTarget));
      notify('Your plan has been updated.');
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
            <button className="button danger" disabled={busy} onClick={() => void confirmErase()}>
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
            Rema uses your opening figures and recorded spending to update what you have left. You can leave
            the locality and protein goal blank.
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
            <button className="button primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'} <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
