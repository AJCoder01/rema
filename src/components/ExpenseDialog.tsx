import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Check, ClipboardPaste, Plus, ScanLine } from 'lucide-react';
import Dialog from './Dialog';
import { useWorkspace } from '../workspace';
import { categoryLabel, money, toPaise } from '../utils';
import { parsePaymentText, readPaymentScreenshot, type PaymentDraft } from '../features/receipt-reader';
import type { Category, Expense } from '../types';

export default function ExpenseDialog({
  onClose,
  notify,
  expense,
  initialScan = false,
}: {
  onClose: () => void;
  notify: (message: string) => void;
  expense?: Expense;
  initialScan?: boolean;
}) {
  const { state, run } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState(expense?.title ?? '');
  const [amountText, setAmountText] = useState(expense ? String(expense.amountPaise / 100) : '');
  const [date, setDate] = useState(expense?.date ?? state.today);
  const [category, setCategory] = useState<Category>(expense?.category ?? 'food');
  const [removing, setRemoving] = useState(false);

  // Local UPI SMS & Screenshot OCR capture state
  const [showCapture, setShowCapture] = useState(!expense && initialScan);
  const [smsText, setSmsText] = useState('');
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [captureNote, setCaptureNote] = useState('');
  const [captureError, setCaptureError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const ocrAbort = useRef<AbortController | null>(null);

  useEffect(() => () => ocrAbort.current?.abort(), []);

  function applyDraft(draft: PaymentDraft, source: 'sms' | 'photo') {
    const found: string[] = [];
    if (draft.amountPaise !== null) {
      setAmountText(String(draft.amountPaise / 100));
      found.push(money(draft.amountPaise));
    }
    if (draft.title) {
      setTitle(draft.title);
      found.push(draft.title);
    }
    if (draft.date) {
      setDate(draft.date);
    }
    if (draft.category) {
      setCategory(draft.category);
    }
    if (!found.length) {
      setCaptureNote(
        source === 'photo'
          ? 'Could not spot a clear rupee amount in that screenshot. Enter the figures below.'
          : 'No clear rupee amount found in that message. Check the text or enter manually.',
      );
    } else {
      setCaptureNote('Filled ' + found.join(' · ') + '. Review the fields below before saving.');
    }
  }

  function extractFromSms() {
    setCaptureError('');
    if (!smsText.trim()) {
      setCaptureError('Paste a UPI alert or bank SMS first.');
      return;
    }
    applyDraft(parsePaymentText(smsText, state.today), 'sms');
  }

  async function scanFile(file: File) {
    ocrAbort.current?.abort();
    const controller = new AbortController();
    ocrAbort.current = controller;
    setCaptureError('');
    setCaptureNote('');
    setOcrProgress(0);
    try {
      const draft = await readPaymentScreenshot(file, state.today, controller.signal, setOcrProgress);
      if (!controller.signal.aborted) applyDraft(draft, 'photo');
    } catch (cause) {
      if (!controller.signal.aborted) {
        setCaptureError(cause instanceof Error ? cause.message : 'Could not read that screenshot.');
      }
    } finally {
      if (ocrAbort.current === controller) setOcrProgress(null);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const next = removing
        ? await run('expense.remove', { id: expense?.id })
        : await run(expense ? 'expense.correct' : 'expense.add', {
            id: expense?.id,
            title: title.trim(),
            amountPaise: toPaise(amountText),
            category,
            date,
          });
      notify(
        (removing ? 'Expense removed. ' : 'Expense saved. ') +
          (next.summary.safeTodayPaise >= 0
            ? money(next.summary.safeTodayPaise) + ' safe left today.'
            : money(Math.abs(next.summary.safeTodayPaise)) + ' over today’s pace.'),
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
      title={expense ? 'Edit expense' : 'Log an expense'}
      onClose={() => {
        if (!busy) {
          ocrAbort.current?.abort();
          onClose();
        }
      }}
    >
      <form className="dialog-body form-stack" onSubmit={submit}>
        {!expense && (
          <div className="upi-capture">
            <div className="upi-capture-bar">
              <button
                type="button"
                className="text-button"
                aria-expanded={showCapture}
                onClick={() => setShowCapture(!showCapture)}
              >
                <ScanLine size={15} aria-hidden="true" />
                {showCapture ? 'Hide UPI / SMS auto-fill' : 'Auto-fill from UPI SMS or screenshot'}
              </button>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept="image/jpeg,image/png,image/webp"
                aria-label="Payment screenshot photo"
                onChange={(ev) => {
                  const file = ev.target.files?.[0];
                  ev.target.value = '';
                  if (file) {
                    setShowCapture(true);
                    void scanFile(file);
                  }
                }}
              />
            </div>

            {showCapture && (
              <div className="upi-capture-panel">
                <label className="field">
                  Paste UPI / bank SMS
                  <textarea
                    rows={2}
                    placeholder="e.g. Rs.340.00 debited from A/c **4821 to VPA thirdwave@okicici on 06-12-26"
                    value={smsText}
                    onChange={(e) => setSmsText(e.target.value)}
                  />
                </label>
                <div className="upi-capture-actions">
                  <button type="button" className="button secondary" onClick={extractFromSms}>
                    <ClipboardPaste size={15} aria-hidden="true" />
                    Parse SMS
                  </button>
                  {ocrProgress === null ? (
                    <button
                      type="button"
                      className="button ghost"
                      onClick={() => fileRef.current?.click()}
                    >
                      <Camera size={15} aria-hidden="true" />
                      Scan screenshot
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button ghost"
                      onClick={() => {
                        ocrAbort.current?.abort();
                        setOcrProgress(null);
                      }}
                    >
                      Stop scan ({ocrProgress}%)
                    </button>
                  )}
                </div>
                <small>Runs 100% locally in your browser. Screenshots never leave this device.</small>
                {captureNote && (
                  <p className="capture-note" role="status">
                    <Check size={14} aria-hidden="true" /> {captureNote}
                  </p>
                )}
                {captureError && (
                  <p className="form-error" role="alert">
                    {captureError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <label className="field">
          What was it for?
          <input
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Coffee at Third Wave"
            maxLength={120}
            required
            autoFocus={!initialScan}
          />
        </label>
        <div className="form-grid">
          <label className="field">
            Amount paid
            <span className="input-affix">
              <span aria-hidden="true">₹</span>
              <input
                name="amount"
                type="number"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                inputMode="decimal"
                min={expense?.decisionId ? '0' : '0.01'}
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
              value={date}
              onChange={(e) => setDate(e.target.value)}
              max={state.today}
            />
          </label>
        </div>
        <label className="field">
          Category
          <select
            name="category"
            disabled={Boolean(expense?.billId)}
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

        {expense && !removing && (
          <button className="text-button danger-text" type="button" onClick={() => setRemoving(true)}>
            Remove this expense
          </button>
        )}
        {removing && (
          <p className="form-intro">
            Remove this expense?{' '}
            {expense?.decisionId
              ? 'The linked purchase hold will reopen in Decide.'
              : expense?.billId
                ? 'The linked recurring bill will return to upcoming in Bills.'
                : 'Your daily Safe-to-Spend will recalculate immediately.'}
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
            aria-busy={busy}
            disabled={busy}
          >
            {!expense && <Plus size={16} aria-hidden="true" />}{' '}
            {busy ? 'Saving…' : removing ? 'Confirm removal' : 'Save expense'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
