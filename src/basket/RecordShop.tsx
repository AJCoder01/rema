import { useState, type FormEvent } from 'react';
import { Receipt } from 'lucide-react';
import Dialog from '../components/Dialog';
import { useWorkspace } from '../workspace';
import { toPaise } from '../utils';

export default function RecordShop() {
  const { state, run } = useWorkspace();
  const cart = state.basket.cart;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [destinations, setDestinations] = useState<Record<string, string>>({});
  if (!cart) return null;
  const weighed = cart.lines.filter((line) => line.unit === 'g');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cart || busy) return;
    const f = new FormData(e.currentTarget);
    setError('');
    setBusy(true);
    try {
      const received = weighed
        .filter((line) => destinations[line.itemId])
        .map((line) => ({
          itemId: line.itemId,
          quantityG: Number(f.get('weight-' + line.itemId)),
          pantryItemId: destinations[line.itemId] === 'new' ? null : destinations[line.itemId],
        }));
      await run('basket.purchase', {
        storeId: cart.storeId,
        amountPaise: toPaise(f.get('amount')),
        date: f.get('date'),
        received,
      });
      setOpen(false);
      window.location.hash = '/activity';
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="button primary" onClick={() => setOpen(true)}>
        <Receipt size={16} />
        Record purchase
      </button>
      {open && (
        <Dialog
          title="What came home?"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form className="dialog-body form-stack" onSubmit={submit}>
            <p className="form-intro">
              Save the final bill from {cart.storeName} once. This closes the cart and keeps your list for
              next time.
            </p>
            <div className="form-grid">
              <label className="field">
                Total paid (₹)
                <input
                  type="number"
                  inputMode="decimal"
                  min=".01"
                  step=".01"
                  name="amount"
                  defaultValue={cart.totalPaise / 100}
                  required
                />
              </label>
              <label className="field">
                Date paid
                <input type="date" name="date" defaultValue={state.today} max={state.today} required />
              </label>
            </div>
            {weighed.length > 0 && (
              <>
                <h3>Update pantry stock</h3>
                <p className="form-intro">
                  Choose only what you received. Add to an existing item when its label matches. New items can
                  be labelled in Pantry.
                </p>
              </>
            )}
            {weighed.map((line) => (
              <div className="form-grid" key={line.itemId}>
                <label className="field">
                  {line.name}
                  <select
                    value={destinations[line.itemId] ?? ''}
                    onChange={(e) => setDestinations({ ...destinations, [line.itemId]: e.target.value })}
                  >
                    <option value="">Skip stock update</option>
                    <option value="new">Create a new item</option>
                    {state.pantry.map((item) => (
                      <option key={item.id} value={item.id}>
                        Add to {item.name} ({item.quantityG} g)
                      </option>
                    ))}
                  </select>
                </label>
                {destinations[line.itemId] && (
                  <label className="field">
                    Received (g)
                    <input
                      name={'weight-' + line.itemId}
                      type="number"
                      defaultValue={line.purchased}
                      min=".001"
                      step=".001"
                      required
                    />
                  </label>
                )}
              </div>
            ))}
            {cart.lines.length > weighed.length && (
              <p className="form-intro">
                For items sold by volume or count, add the weight in Pantry once you know it.
              </p>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Go back
              </button>
              <button className="button primary" disabled={busy}>
                {busy ? 'Recording…' : 'Save final bill'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
