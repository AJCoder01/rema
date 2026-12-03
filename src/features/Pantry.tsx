import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Camera,
  Check,
  CookingPot,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import Dialog from '../components/Dialog';
import ProteinShop from './ProteinShop';
import type { PantryItem } from '../types';
import { dateLabel, money, toPaise } from '../utils';
import { useWorkspace } from '../workspace';
import { readNutritionLabel, type LabelDraft, type ProteinBasis } from './label-reader';
import { gramLabel, nextPortions, proteinIn, proteinPer100 } from './meal-choices';
import './pantry.css';

type Intent = { kind: 'add' } | { kind: 'edit' | 'swap' | 'consume'; item: PantryItem };

type Save = (action: string, data: object, message: string) => Promise<void>;
const weightProps = {
  type: 'number',
  inputMode: 'decimal',
  min: '0.001',
  max: '10000000',
  step: '0.001',
  required: true,
} as const;
const proteinLabel = (grams: number | null) =>
  grams === null ? 'Protein unknown' : gramLabel(grams) + ' protein';
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

function LabelReader({
  onUse,
  onPending,
}: {
  onUse: (draft: LabelDraft) => void;
  onPending: (value: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const current = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [draft, setDraft] = useState<LabelDraft | null>(null);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const [photo, setPhoto] = useState('');
  useEffect(() => () => current.current?.abort(), []);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );

  async function read(file: File) {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    onPending(true);
    setPhoto('');
    setProgress(0);
    setDraft(null);
    setApplied(false);
    setError('');
    try {
      const result = await readNutritionLabel(file, controller.signal, setProgress);
      if (!controller.signal.aborted) {
        setDraft(result);
        setPhoto(URL.createObjectURL(file));
        onPending(result.protein !== null);
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(errorText(cause));
        onPending(false);
      }
    } finally {
      if (current.current === controller) setProgress(null);
    }
  }

  return (
    <div className="pantry-scan">
      <input
        ref={input}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        aria-label="Nutrition label photo"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void read(file);
        }}
      />
      {progress === null ? (
        <button type="button" className="text-button" onClick={() => input.current?.click()}>
          <Camera aria-hidden="true" size={17} />
          Read a label photo
        </button>
      ) : (
        <button
          type="button"
          className="text-button"
          onClick={() => {
            current.current?.abort();
            setProgress(null);
            onPending(false);
          }}
        >
          Stop reading
        </button>
      )}
      <small>Photos stay on this device. Use a clear English label, or enter the figures below.</small>
      <div role="status">
        {progress !== null && <p>Reading the label{progress ? ' (' + progress + '%)' : ''}…</p>}
        {draft &&
          (applied ? (
            <p>Figures copied. Check the weights and protein below before saving.</p>
          ) : draft.protein === null ? (
            <p>
              The label has no clear protein value. Check the photo and enter the figures yourself, or leave
              protein blank.
            </p>
          ) : (
            <>
              <p>
                Check against the pack. The scan suggests{' '}
                <strong>
                  {gramLabel(draft.protein)} protein {draft.basis === 'per100' ? 'per 100 g' : 'per serving'}
                </strong>
                .
                {draft.servingG !== null &&
                  ' The pack serving appears to be ' + gramLabel(draft.servingG) + '.'}
                {draft.basis === 'perServing' &&
                  draft.servingG === null &&
                  ' Enter the pack serving weight below.'}
              </p>
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  onUse(draft);
                  setApplied(true);
                  onPending(false);
                }}
              >
                <Check aria-hidden="true" size={15} />
                Use these figures
              </button>
              <button
                type="button"
                className="text-button pantry-manual"
                onClick={() => {
                  setDraft(null);
                  onPending(false);
                }}
              >
                Enter manually
              </button>
            </>
          ))}
      </div>
      {photo && (
        <details>
          <summary>Review the photo and text</summary>
          <img src={photo} alt="Your nutrition label" width="440" height="290" />
          {draft?.text && <pre>{draft.text}</pre>}
        </details>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error} You can still enter the label by hand.
        </p>
      )}
    </div>
  );
}

function SwapComparison({
  original,
  name,
  servingG,
  per100,
}: {
  original: PantryItem;
  name: string;
  servingG: number;
  per100: number | null;
}) {
  const { state } = useWorkspace();
  const before = proteinIn(original.servingG, original.proteinPer100G);
  const after = servingG > 0 ? proteinIn(servingG, per100) : null;
  const difference = before === null || after === null ? null : Math.round((after - before) * 1000) / 1000;
  const ideas =
    difference !== null && difference < 0
      ? nextPortions(
          state.pantry.filter((item) => item.id !== original.id),
          -difference,
        )
      : [];
  return (
    <section className="pantry-comparison" aria-label="Serving comparison">
      <h3>One serving of each</h3>
      <dl>
        <div>
          <dt>
            {original.name} · {gramLabel(original.servingG)}
          </dt>
          <dd>{proteinLabel(before)}</dd>
        </div>
        <div>
          <dt>
            {name.trim() || 'Replacement'}
            {servingG > 0 && ' · ' + gramLabel(servingG)}
          </dt>
          <dd>{proteinLabel(after)}</dd>
        </div>
      </dl>
      <p aria-live="polite">
        {difference === null
          ? 'Both servings need protein figures for a comparison.'
          : difference === 0
            ? 'Both servings have the same recorded protein.'
            : 'The new serving has ' +
              gramLabel(Math.abs(difference)) +
              (difference > 0 ? ' more' : ' less') +
              ' protein.'}
      </p>
      {ideas.length > 0 && (
        <p>
          From the rest of your pantry,{' '}
          {ideas.map((p) => gramLabel(p.grams) + ' of ' + p.item.name).join(' and ')} would add{' '}
          {gramLabel(ideas.reduce((total, p) => total + p.proteinG, 0))} of protein. Log each portion when you
          eat it.
        </p>
      )}
    </section>
  );
}

function StockForm({
  intent,
  onCancel,
  onRemove,
  save,
  busy,
  error,
}: {
  intent: Intent;
  onCancel: () => void;
  onRemove: () => void;
  save: Save;
  busy: boolean;
  error: string;
}) {
  const { state } = useWorkspace();
  const editing = intent.kind === 'edit' ? intent.item : undefined;
  const replacing = intent.kind === 'swap' ? intent.item : undefined;
  const [name, setName] = useState(editing?.name ?? '');
  const [serving, setServing] = useState(String(editing?.servingG ?? replacing?.servingG ?? ''));
  const [protein, setProtein] = useState(String(editing?.proteinPer100G ?? ''));
  const [basis, setBasis] = useState<ProteinBasis>('per100');
  const [labelWeight, setLabelWeight] = useState('');
  const [purchase, setPurchase] = useState(false);
  const [scanPending, setScanPending] = useState(false);
  const [validation, setValidation] = useState('');
  const weight = basis === 'per100' ? 100 : Number(labelWeight);
  const per100 = protein === '' ? null : proteinPer100(Number(protein), weight);
  const invalidProtein = protein !== '' && per100 === null;
  const servingG = Number(serving);
  const linked =
    (editing || replacing) &&
    state.basket.items.some((item) => item.pantryItemId === (editing ?? replacing)?.id);

  function useLabel(draft: LabelDraft) {
    if (draft.protein === null || !draft.basis) return;
    setProtein(String(draft.protein));
    setBasis(draft.basis);
    setLabelWeight(String(draft.servingG ?? ''));
    if (!serving && draft.servingG) setServing(String(draft.servingG));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || scanPending) return;
    const data = new FormData(event.currentTarget);
    setValidation('');
    try {
      if (!name.trim()) throw new Error('Enter a food name.');
      if (invalidProtein)
        throw new Error(
          'Check the weight and protein on the label. Protein cannot exceed the serving weight. Leave it blank if unknown.',
        );
      const expense = purchase
        ? { amountPaise: toPaise(data.get('amount')), date: data.get('date') }
        : undefined;
      const item = {
        id: editing?.id ?? replacing?.id,
        name: name.trim(),
        quantityG: Number(data.get('quantityG')),
        servingG,
        proteinPer100G: per100,
        purchase: expense,
      };
      const action = replacing || purchase ? 'pantry.swap' : 'pantry.upsert';
      const message = replacing
        ? replacing.name + ' replaced with ' + item.name + '.'
        : item.name + (editing ? ' updated.' : ' added to your pantry.');
      void save(
        action,
        item,
        message + (expense ? ' Recorded ' + money(expense.amountPaise) + ' for groceries.' : ''),
      );
    } catch (cause) {
      setValidation(errorText(cause));
    }
  }

  return (
    <form className="dialog-body form-stack pantry-form" autoComplete="off" onSubmit={submit}>
      <p className="form-intro">
        {replacing
          ? 'This replaces all ' +
            gramLabel(replacing.quantityG) +
            ' of ' +
            replacing.name +
            '. Add a separate item if you’re keeping both. Past portions stay as logged.'
          : editing
            ? 'Enter what’s left. Changes here leave your spending and previous portions untouched.'
            : 'Add what you have. Only portions you log as eaten count towards today’s protein.'}
      </p>
      <fieldset disabled={busy} className="form-stack">
        <label className="field">
          {replacing ? 'Replacement food' : 'Food name'}
          <input
            name="name"
            maxLength={120}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={replacing ? 'e.g. Regular yogurt' : 'e.g. Rolled oats'}
          />
        </label>
        <div className="form-grid">
          <label className="field">
            On hand (g)
            <input
              {...weightProps}
              name="quantityG"
              min={editing ? 0 : 0.001}
              defaultValue={editing?.quantityG}
              placeholder="e.g. 400"
            />
          </label>
          <label className="field">
            Your usual serving (g)
            <input
              {...weightProps}
              name="servingG"
              value={serving}
              onChange={(e) => setServing(e.target.value)}
              placeholder="e.g. 150"
            />
          </label>
        </div>
        <LabelReader onUse={useLabel} onPending={setScanPending} />
        <div className="form-grid">
          <label className="field">
            Protein (g)
            <input
              {...weightProps}
              name="protein"
              required={false}
              min="0"
              max={weight || undefined}
              value={protein}
              onChange={(e) => setProtein(e.target.value)}
              placeholder="Blank if unknown"
            />
          </label>
          <label className="field">
            As printed on the label
            <select name="basis" value={basis} onChange={(e) => setBasis(e.target.value as ProteinBasis)}>
              <option value="per100">Per 100 g</option>
              <option value="perServing">Per pack serving</option>
            </select>
          </label>
        </div>
        {basis === 'perServing' && (
          <label className="field">
            Serving weight on the pack (g)
            <input
              {...weightProps}
              name="labelWeightG"
              required={protein !== ''}
              value={labelWeight}
              onChange={(e) => setLabelWeight(e.target.value)}
              placeholder="e.g. 125"
            />
          </label>
        )}
        <p className="pantry-hint">
          {invalidProtein
            ? 'Check the protein amount and the weight it applies to.'
            : per100 === null
              ? 'Leave protein blank if you’re unsure. Unknown portions are listed separately.'
              : gramLabel(per100) +
                ' protein per 100 g' +
                (servingG > 0
                  ? ' · ' + proteinLabel(proteinIn(servingG, per100)) + ' in your serving.'
                  : '.')}
        </p>
        {replacing && <SwapComparison original={replacing} name={name} servingG={servingG} per100={per100} />}
        {linked && (replacing || name.trim() !== editing?.name) && (
          <p className="pantry-hint">
            This change unlinks the old food from your basket. The shopping item stays on your list.
          </p>
        )}
        {!editing && (
          <>
            <label className="pantry-check">
              <input
                type="checkbox"
                name="purchase"
                checked={purchase}
                onChange={(e) => setPurchase(e.target.checked)}
              />
              <span>
                Also record a grocery purchase<small>Leave unchecked if you already logged this cost.</small>
              </span>
            </label>
            {purchase && (
              <div className="form-grid">
                <label className="field">
                  Amount paid (₹)
                  <input
                    name="amount"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    max="100000000"
                    required
                  />
                </label>
                <label className="field">
                  Purchase date
                  <input name="date" type="date" defaultValue={state.today} max={state.today} required />
                </label>
              </div>
            )}
          </>
        )}
      </fieldset>
      {scanPending && (
        <p className="pantry-hint">Finish reviewing the photo or choose manual entry before saving.</p>
      )}
      {(error || validation) && (
        <p role="alert" className="form-error">
          {error || validation}
        </p>
      )}
      <div className="dialog-actions">
        {editing && (
          <button type="button" className="text-button pantry-remove" onClick={onRemove} disabled={busy}>
            <Trash2 size={15} aria-hidden="true" />
            Remove
          </button>
        )}
        <button type="button" className="button secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="button primary" disabled={busy || scanPending}>
          {busy ? 'Saving…' : replacing ? 'Confirm swap' : editing ? 'Save changes' : 'Add item'}
        </button>
      </div>
    </form>
  );
}

function PortionForm({
  item,
  onCancel,
  save,
  busy,
  error,
}: {
  item: PantryItem;
  onCancel: () => void;
  save: Save;
  busy: boolean;
  error: string;
}) {
  const { state } = useWorkspace();
  const [amount, setAmount] = useState(String(Math.min(item.quantityG, item.servingG)));
  const grams = Number(amount);
  const valid = grams > 0 && grams <= item.quantityG;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const date = new FormData(event.currentTarget).get('date');
    void save(
      'pantry.consume',
      { id: item.id, quantityG: grams, date },
      'Logged ' + gramLabel(grams) + ' of ' + item.name + '.',
    );
  }
  return (
    <form className="dialog-body form-stack pantry-form" onSubmit={submit}>
      <p className="form-intro">
        <strong>{item.name}</strong> · {gramLabel(item.quantityG)} on hand. Use the same weight basis as the
        label, such as dry weight for dry dal.
      </p>
      <div className="form-grid">
        <label className="field">
          Amount eaten (g)
          <input
            {...weightProps}
            name="quantityG"
            max={item.quantityG}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="field">
          Date eaten
          <input name="date" type="date" defaultValue={state.today} max={state.today} required />
        </label>
      </div>
      <p className="pantry-hint" aria-live="polite">
        {valid
          ? proteinLabel(proteinIn(grams, item.proteinPer100G)) +
            ' · ' +
            gramLabel(item.quantityG - grams) +
            ' will remain.'
          : 'Enter an amount up to ' + gramLabel(item.quantityG) + '.'}
        {item.proteinPer100G === null &&
          ' This entry will stay unknown. You can cancel and edit the food first to include its protein.'}
      </p>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="button secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button className="button primary" disabled={busy}>
          {busy ? 'Saving…' : 'Log portion'}
        </button>
      </div>
    </form>
  );
}

const titles = {
  add: 'Add a pantry item',
  edit: 'Edit pantry item',
  swap: 'Swap a food',
  consume: 'Log a portion',
  remove: 'Remove this food?',
};

function PantryDialog({ intent, onClose }: { intent: Intent; onClose: (message?: string) => void }) {
  const { state, run } = useWorkspace();
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const item = intent.kind === 'add' ? undefined : intent.item;
  const current = state.pantry.find((row) => row.id === item?.id);
  const stale =
    item &&
    (!current ||
      current.name !== item.name ||
      current.quantityG !== item.quantityG ||
      current.proteinPer100G !== item.proteinPer100G ||
      current.servingG !== item.servingG);
  const cancel = () => {
    if (!busy) onClose();
  };

  const save: Save = async (action, data, message) => {
    if (busy || stale) return;
    setBusy(true);
    setError('');
    try {
      await run(action, data);
      onClose(message);
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={titles[removing ? 'remove' : intent.kind]} onClose={cancel}>
      {stale && !busy ? (
        <div className="dialog-body">
          <p role="alert">
            This food changed while the form was open. Close it to review your pantry and try again.
          </p>
          <button className="button primary" onClick={cancel}>
            Back to pantry
          </button>
        </div>
      ) : intent.kind === 'consume' ? (
        <PortionForm item={intent.item} save={save} busy={busy} error={error} onCancel={cancel} />
      ) : (
        <>
          <div hidden={removing}>
            <StockForm
              intent={intent}
              save={save}
              busy={busy}
              error={error}
              onCancel={cancel}
              onRemove={() => {
                setError('');
                setRemoving(true);
              }}
            />
          </div>
          {removing && item && (
            <div className="dialog-body">
              <p>
                Remove {item.name} and its remaining {gramLabel(item.quantityG)} from your pantry? Past
                portions and expenses will stay. Any basket link will be cleared.
              </p>
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
              <div className="dialog-actions">
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setRemoving(false);
                  }}
                >
                  Keep item
                </button>
                <button
                  className="button danger"
                  disabled={busy}
                  onClick={() =>
                    void save('pantry.delete', { id: item.id }, item.name + ' removed from the pantry.')
                  }
                >
                  {busy ? 'Removing…' : 'Remove item'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}

function ProteinToday({ log }: { log: (item: PantryItem) => void }) {
  const { state } = useWorkspace();
  const { knownProteinG, unknownPortions } = state.nutritionToday;
  const goal = state.plan.proteinGoalG;
  const gap = goal === null ? null : Math.max(0, Math.round((goal - knownProteinG) * 1000) / 1000);
  const ideas = nextPortions(state.pantry, gap ?? 0);
  const extra = ideas.reduce((total, p) => total + p.proteinG, 0);
  return (
    <section aria-labelledby="protein-today" className="panel pantry-protein">
      <div className="pantry-total">
        <div className="pantry-total-heading">
          <h2 id="protein-today">Protein today</h2>
          <a
            href="#/pantry?settings=1"
            className="small-link"
            aria-label={goal === null ? 'Set a daily protein goal' : 'Edit daily protein goal'}
          >
            <Settings2 aria-hidden="true" size={16} />
            {goal === null ? 'Set goal' : 'Edit goal'}
          </a>
        </div>
        <div className="budget-number">
          {gramLabel(knownProteinG)}
          {goal !== null && <span> of {gramLabel(goal)}</span>}
        </div>
        {goal !== null && (
          <progress aria-label="Daily protein goal" value={Math.min(goal, knownProteinG)} max={goal} />
        )}
        <p>
          {gap === null
            ? 'From portions you logged with known protein. Set an optional goal for portion ideas.'
            : gap === 0
              ? 'Your logged protein meets your goal.'
              : gramLabel(gap) + ' to your goal, counting known protein.'}
        </p>
        {unknownPortions > 0 && (
          <p>
            <strong>
              {unknownPortions} {unknownPortions === 1 ? 'portion has' : 'portions have'} unknown protein.
            </strong>{' '}
            Your total may be higher.
          </p>
        )}
      </div>
      {gap !== null && gap > 0 && (
        <div className="pantry-ideas">
          <h3>From your pantry</h3>
          {ideas.length ? (
            <>
              <p>
                These portions would add <strong>{gramLabel(extra)}</strong> of protein
                {extra + 0.000001 < gap
                  ? ', leaving ' + gramLabel(gap - extra) + ' to your goal.'
                  : ' and cover the remaining amount.'}
              </p>
              <ul className="journal-list">
                {ideas.map(({ item, grams, proteinG }) => (
                  <li className="list-row" key={item.id}>
                    <div className="row-body">
                      <strong>{item.name}</strong>
                      <small>
                        {gramLabel(grams)} · {proteinLabel(proteinG)}
                      </small>
                    </div>
                    <button
                      className="text-button"
                      aria-label={'Log suggested portion of ' + item.name}
                      onClick={() => log(item)}
                    >
                      Log <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <small>Up to one usual serving of each food. Log only what you eat.</small>
            </>
          ) : (
            <p>Add a food with stock and a known protein value to see portion ideas here.</p>
          )}
        </div>
      )}
    </section>
  );
}

function PortionHistory() {
  const { state } = useWorkspace();
  const today = state.consumption.filter((entry) => entry.date === state.today);
  const earlier = state.consumption
    .filter((entry) => entry.date !== state.today)
    .sort((a, b) => b.date.localeCompare(a.date));
  const rows = (entries: typeof today) => (
    <ul className="journal-list">
      {entries.map((entry) => (
        <li className="list-row" key={entry.id}>
          <div className="row-body">
            <strong>{entry.name}</strong>
            <small>
              {gramLabel(entry.quantityG)} eaten
              {entry.date !== state.today &&
                ' · ' + dateLabel(entry.date, { day: 'numeric', month: 'short', year: 'numeric' })}
            </small>
          </div>
          <span className="row-value">{proteinLabel(entry.proteinG)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="pantry-history">
      <div className="section-heading">
        <h2>What you ate today</h2>
        <span>{dateLabel(state.today)}</span>
      </div>
      {today.length ? rows(today) : <p>Log a portion from your pantry to see it here.</p>}
      {earlier.length > 0 && (
        <details>
          <summary>Earlier portions ({earlier.length})</summary>
          {rows(earlier)}
        </details>
      )}
    </section>
  );
}

export default function Pantry() {
  const { state } = useWorkspace();
  const [intent, setIntent] = useState<Intent | null>(() =>
    new URLSearchParams(window.location.hash.split('?')[1]).get('new') === '1' ? { kind: 'add' } : null,
  );
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  function close(message = '') {
    setIntent(null);
    setNotice(message);
    if (new URLSearchParams(window.location.hash.split('?')[1]).get('new') === '1') {
      window.history.replaceState(window.history.state, '', '#/pantry');
    }
  }
  const log = (item: PantryItem) => setIntent({ kind: 'consume', item });
  return (
    <>
      <div className="page-intro">
        <div>
          <span className="kicker">
            <CookingPot size={16} aria-hidden="true" />
            Your kitchen
          </span>
          <h1>
            Pantry<span className="heading-dot">.</span>
          </h1>
          <p>Add food by hand or from a label photo. Log portions as you eat.</p>
        </div>
        <button className="button primary" onClick={() => setIntent({ kind: 'add' })}>
          <Plus size={17} aria-hidden="true" />
          Add item
        </button>
      </div>
      <div className="pantry-layout">
        <section className="panel pantry-stock">
          <div className="section-heading">
            <h2>On hand</h2>
            <span>{state.pantry.filter((i) => i.quantityG > 0).length} in stock</span>
          </div>
          {state.pantry.length ? (
            <ul className="journal-list">
              {state.pantry.map((item) => (
                <li className="pantry-row" key={item.id}>
                  <div className="row-body">
                    <strong>{item.name}</strong>
                    <small>{item.quantityG ? gramLabel(item.quantityG) + ' left' : 'Out of stock'}</small>
                  </div>
                  <span className="protein-tag">
                    {proteinLabel(proteinIn(item.servingG, item.proteinPer100G))}
                    <small>per {gramLabel(item.servingG)} serving</small>
                  </span>
                  <div className="pantry-actions">
                    {item.quantityG > 0 && (
                      <button
                        className="button secondary"
                        aria-label={'Log portion of ' + item.name}
                        onClick={() => log(item)}
                      >
                        <Utensils aria-hidden="true" size={15} />
                        Log portion
                      </button>
                    )}
                    <button
                      className="text-button"
                      aria-label={'Swap ' + item.name}
                      onClick={() => setIntent({ kind: 'swap', item })}
                    >
                      <ArrowLeftRight aria-hidden="true" size={15} />
                      Swap
                    </button>
                    <button
                      className="icon-button"
                      aria-label={'Edit ' + item.name}
                      title={'Edit ' + item.name}
                      onClick={() => setIntent({ kind: 'edit', item })}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="home-empty">
              <p>Start with one food you have at home. You can add its label later.</p>
              <button className="text-button" onClick={() => setIntent({ kind: 'add' })}>
                Add your first item <ArrowRight aria-hidden="true" size={15} />
              </button>
            </div>
          )}
        </section>
        <ProteinToday log={log} />
        <PortionHistory />
      </div>
      <ProteinShop />
      {intent && <PantryDialog intent={intent} onClose={close} />}
      <div className="toast-region" aria-live="polite">
        {notice && (
          <div className="toast">
            <Check size={16} aria-hidden="true" />
            {notice}
            <button onClick={() => setNotice('')} aria-label="Dismiss pantry message">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
