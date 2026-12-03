import { useRef, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import Dialog from '../components/Dialog';
import { money, toPaise } from '../utils';
import { useWorkspace } from '../workspace';
import { amount, checkedOn, packLabel } from './receipt';
import type { BasketItem, BasketView, CompleteQuote, Offer, Store, Unit } from './types';

export type Editor =
  | { kind: 'item'; item?: BasketItem }
  | { kind: 'store'; store?: Store }
  | { kind: 'quote'; store: Store; item: BasketItem; offer?: Offer }
  | { kind: 'build'; storeId: string }
  | { kind: 'clear' };

const normal = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
const maxAmount = (unit: Unit) => (unit === 'pcs' ? 500 : 60_000);

function ItemFields({ item }: { item?: BasketItem }) {
  const {
    state: { pantry, basket },
  } = useWorkspace();
  const [unit, setUnit] = useState<Unit>(item?.unit ?? 'g');
  const [name, setName] = useState(item?.name ?? '');
  const linked = new Set(
    basket.items.filter((other) => other.id !== item?.id).map((other) => other.pantryItemId),
  );
  const clearsPrices =
    item &&
    (normal(item.name) !== normal(name) || item.unit !== unit) &&
    basket.stores.some((store) => store.offers.some((offer) => offer.itemId === item.id));
  return (
    <>
      <label className="field">
        Item name
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={80}
          placeholder="e.g. Toor dal…"
        />
      </label>
      <div className="form-grid">
        <label className="field">
          Total needed
          <input
            name="quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={maxAmount(unit)}
            required
            defaultValue={item?.quantity}
          />
        </label>
        <label className="field">
          Unit
          <select name="unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            <option value="g">Grams (g)</option>
            <option value="ml">Millilitres (ml)</option>
            <option value="pcs">Pieces</option>
          </select>
        </label>
      </div>
      {unit === 'g' ? (
        <label className="field">
          Use pantry stock (optional)
          <select name="pantryItemId" defaultValue={item?.pantryItemId ?? ''}>
            <option value="">Buy the full amount</option>
            {pantry.map((entry) => (
              <option key={entry.id} value={entry.id} disabled={linked.has(entry.id)}>
                {entry.name} · {amount(entry.quantityG, 'g')}
                {linked.has(entry.id) ? ' · already linked' : ''}
              </option>
            ))}
          </select>
          <small>
            {pantry.length
              ? 'Subtract this stock from the total needed. Your pantry stays unchanged.'
              : 'Add stock in Pantry to subtract what you already have.'}
          </small>
        </label>
      ) : (
        <p className="form-intro">Pantry stock can only be linked to items measured in grams.</p>
      )}
      <label className="field">
        Approved brands (optional)
        <input
          name="brands"
          defaultValue={item?.allowedBrands.join(', ')}
          placeholder="e.g. Farm Fresh, House label…"
        />
        <small>Separate up to 8 brands with commas. Leave blank to accept any brand.</small>
      </label>
      {clearsPrices && (
        <label className="shop-confirm">
          <input type="checkbox" required />
          Changing the name or unit removes this item’s pack prices at every store. Remove those prices when
          saving.
        </label>
      )}
    </>
  );
}

function StoreFields({ store }: { store?: Store }) {
  const {
    state: { plan, today },
  } = useWorkspace();
  const [name, setName] = useState(store?.name ?? '');
  const [locality, setLocality] = useState(store?.locality ?? plan.locality);
  const [host, setHost] = useState(store?.merchantHost ?? '');
  const clearsPrices =
    store?.offers.length &&
    (normal(name) !== normal(store.name) || normal(locality) !== normal(store.locality));
  const clearsVariants =
    store?.offers.some((offer) => offer.variantId) &&
    normal(host)
      .replace(/^https:\/\//, '')
      .replace(/\/$/, '') !== store.merchantHost;
  return (
    <>
      <label className="field">
        Store name
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          required
          placeholder="e.g. Grove Provisions…"
        />
      </label>
      <label className="field">
        Locality
        <input
          name="locality"
          value={locality}
          onChange={(e) => setLocality(e.target.value)}
          maxLength={120}
          required
        />
        <small>
          {plan.locality
            ? 'Only stores in ' + plan.locality + ' qualify for this plan.'
            : 'Set your shopping locality in workspace settings to compare totals.'}
        </small>
      </label>
      <div>
        <div className="form-grid">
          <label className="field">
            Total fees (₹)
            <input
              name="fee"
              type="number"
              min="0"
              max="1000000"
              step="0.01"
              inputMode="decimal"
              defaultValue={store?.feePaise == null ? '' : store.feePaise / 100}
              placeholder="Unknown"
            />
          </label>
          <label className="field">
            Fees checked on
            <input
              name="date"
              type="date"
              required
              defaultValue={store?.feeObservedOn ?? today}
              max={today}
            />
          </label>
        </div>
        <small className="shop-hint">
          Include delivery, handling and other charges. Enter 0 for no fees or leave blank if unknown.
        </small>
      </div>
      <label className="field">
        Shopify store domain (optional)
        <input
          name="host"
          value={host}
          onChange={(e) => setHost(e.target.value)}
          maxLength={100}
          spellCheck={false}
          autoCapitalize="none"
          placeholder="store-name.myshopify.com"
        />
        <small>
          With a domain and exact variant IDs for every selected pack, you can open the cart at the store.
        </small>
      </label>
      {clearsPrices ? (
        <label className="shop-confirm">
          <input type="checkbox" required />
          Changing the name or locality removes every pack price at this store. Remove those prices when
          saving.
        </label>
      ) : (
        clearsVariants && (
          <label className="shop-confirm">
            <input type="checkbox" required />
            Changing the store domain clears all its variant IDs. Clear those IDs when saving.
          </label>
        )
      )}
    </>
  );
}

function QuoteFields({ store, item, offer }: Extract<Editor, { kind: 'quote' }>) {
  const {
    state: { today },
  } = useWorkspace();
  const [variant, setVariant] = useState(offer?.variantId ?? '');
  return (
    <>
      <p className="form-intro">
        {item.name} · {store.name}
      </p>
      <label className="field">
        Brand (optional)
        <input
          name="brand"
          maxLength={48}
          defaultValue={offer?.brand ?? ''}
          onChange={() => setVariant('')}
        />
        {item.allowedBrands.length > 0 && (
          <small>Only these brands count for this item — {item.allowedBrands.join(', ')}.</small>
        )}
      </label>
      <div className="form-grid">
        <label className="field">
          Pack size ({item.unit})
          <input
            name="size"
            type="number"
            required
            min={1}
            max={maxAmount(item.unit)}
            inputMode="numeric"
            defaultValue={offer?.packSize}
            onChange={() => setVariant('')}
          />
        </label>
        <label className="field">
          Price per pack (₹)
          <input
            name="price"
            type="number"
            required
            min="0.01"
            max="1000000"
            step="0.01"
            inputMode="decimal"
            defaultValue={offer ? offer.pricePaise / 100 : ''}
          />
        </label>
      </div>
      <div>
        <div className="form-grid">
          <label className="field">
            Packs available
            <input
              name="stock"
              type="number"
              min={0}
              max={100_000}
              inputMode="numeric"
              defaultValue={offer?.availablePacks ?? ''}
              placeholder="Unknown"
            />
          </label>
          <label className="field">
            Checked on
            <input name="date" type="date" required max={today} defaultValue={offer?.observedOn ?? today} />
          </label>
        </div>
        <small className="shop-hint">
          Enter 0 if sold out. Leave blank if unsure. Only confirmed stock counts.
        </small>
      </div>
      {store.merchantHost && (
        <label className="field">
          Shopify variant ID (optional)
          <input
            name="variant"
            inputMode="numeric"
            pattern="[1-9][0-9]{0,19}"
            maxLength={20}
            spellCheck={false}
            value={variant}
            onChange={(e) => setVariant(e.target.value)}
          />
          <small>Use the numeric ID for this exact pack at {store.merchantHost}.</small>
        </label>
      )}
    </>
  );
}

export function Receipt({ quote }: { quote: CompleteQuote }) {
  return (
    <div className="shop-receipt">
      <ul className="journal-list">
        {quote.lines.map((line) => (
          <li key={line.itemId}>
            <div className="shop-split">
              <strong>{line.name}</strong>
              <strong>{money(line.costPaise)}</strong>
            </div>
            {line.packs.map((pack) => (
              <small key={pack.offerId}>
                {packLabel(pack, line.unit)} · {checkedOn(pack.observedOn)}
              </small>
            ))}
            {line.purchased > line.needed && (
              <small>
                Includes {amount(line.purchased - line.needed, line.unit)} extra to reach the pack size.
              </small>
            )}
          </li>
        ))}
      </ul>
      <dl>
        <div>
          <dt>Items</dt>
          <dd>{money(quote.subtotalPaise)}</dd>
        </div>
        <div>
          <dt>Fees · {checkedOn(quote.feeObservedOn)}</dt>
          <dd>{money(quote.feePaise)}</dd>
        </div>
        <div>
          <dt>Estimated total</dt>
          <dd>{money(quote.totalPaise)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function BudgetAfter({ remaining }: { remaining: number }) {
  return (
    <span className={remaining < 0 ? 'shop-warning' : ''}>
      {money(Math.abs(remaining))}
      {remaining < 0 ? ' over your grocery budget' : ' left for groceries'} after this shop
    </span>
  );
}

function change(editor: Editor, data: FormData) {
  switch (editor.kind) {
    case 'item':
      return {
        action: 'basket.item.save',
        payload: {
          id: editor.item?.id,
          name: data.get('name'),
          unit: data.get('unit'),
          quantity: Number(data.get('quantity')),
          pantryItemId: data.get('pantryItemId') || null,
          allowedBrands: String(data.get('brands'))
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
        },
      };
    case 'store':
      return {
        action: 'basket.store.save',
        payload: {
          id: editor.store?.id,
          name: data.get('name'),
          locality: data.get('locality'),
          feePaise: data.get('fee') ? toPaise(data.get('fee')) : null,
          feeObservedOn: data.get('date'),
          merchantHost: String(data.get('host')).trim(),
        },
      };
    case 'quote':
      return {
        action: 'basket.quote.save',
        payload: {
          storeId: editor.store.id,
          itemId: editor.item.id,
          id: editor.offer?.id,
          brand: data.get('brand'),
          packSize: Number(data.get('size')),
          pricePaise: toPaise(data.get('price')),
          availablePacks: data.get('stock') ? Number(data.get('stock')) : null,
          observedOn: data.get('date'),
          variantId: data.get('variant') || null,
        },
      };
    case 'build':
      return { action: 'basket.cart.build', payload: { storeId: editor.storeId } };
    case 'clear':
      return { action: 'basket.cart.clear', payload: {} };
  }
}

function removal(editor: Editor) {
  if (editor.kind === 'item' && editor.item)
    return {
      action: 'basket.item.remove',
      payload: { id: editor.item.id },
      warning:
        'Remove ' +
        editor.item.name +
        ' from your list and delete all its pack prices? Your pantry stays unchanged.',
    };
  if (editor.kind === 'store' && editor.store)
    return {
      action: 'basket.store.remove',
      payload: { id: editor.store.id },
      warning: 'Remove ' + editor.store.name + ' and all its pack prices?',
    };
  if (editor.kind === 'quote' && editor.offer)
    return {
      action: 'basket.quote.remove',
      payload: { id: editor.offer.id, storeId: editor.store.id },
      warning: 'Remove this pack price for ' + editor.item.name + ' at ' + editor.store.name + '?',
    };
  return null;
}

export default function BasketDialog({
  editor,
  onClose,
  onSaved,
}: {
  editor: Editor;
  onClose: () => void;
  onSaved: (action: string, basket: BasketView) => void;
}) {
  const {
    state: { basket, mode },
    run,
  } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);
  const remove = removal(editor);
  const quote = editor.kind === 'build' ? basket.comparisons.find((c) => c.storeId === editor.storeId) : null;
  const title =
    editor.kind === 'clear'
      ? 'Clear saved cart?'
      : editor.kind === 'build'
        ? 'Review your cart'
        : (remove ? 'Edit ' : 'Add ') + (editor.kind === 'quote' ? 'pack price' : editor.kind);
  const save =
    editor.kind === 'clear'
      ? 'Clear cart'
      : editor.kind === 'build'
        ? 'Save cart'
        : 'Save ' + (editor.kind === 'quote' ? 'pack price' : editor.kind);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { action, payload } =
        confirm && remove ? remove : change(editor, new FormData(event.currentTarget));
      const next = await run(action, payload);
      onSaved(action, next.basket);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save. Please try again.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="dialog-body form-stack shop-editor" onSubmit={submit} autoComplete="off">
        <fieldset className="form-stack" disabled={busy || confirm} hidden={confirm}>
          {editor.kind === 'item' && <ItemFields item={editor.item} />}
          {editor.kind === 'store' && <StoreFields store={editor.store} />}
          {editor.kind === 'quote' && <QuoteFields {...editor} />}
          {editor.kind === 'clear' && (
            <p className="form-intro">Your shopping list, store prices and spending will stay the same.</p>
          )}
          {editor.kind === 'build' &&
            (quote?.eligible ? (
              <>
                <p className="form-intro">
                  <strong>{quote.storeName}</strong> · {quote.locality} ·{' '}
                  {mode === 'demo' ? 'Sample prices' : 'Your prices'}
                </p>
                <Receipt quote={quote} />
                <p className="form-intro">
                  <BudgetAfter remaining={quote.remainingGroceryPaise} />.
                </p>
                <p className="form-intro">
                  Saving {basket.cart ? 'replaces your existing cart and ' : ''}keeps this list in Rema. You
                  can check prices at the store and record the expense after buying.
                </p>
              </>
            ) : (
              <p className="form-error" role="alert">
                This quote is no longer complete. Close this window and check the store prices.
              </p>
            ))}
        </fieldset>
        {confirm && remove && (
          <p className="form-intro" role="alert">
            {remove.warning}
          </p>
        )}
        {error && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          {remove && !confirm && (
            <button
              type="button"
              className="text-button shop-remove"
              disabled={busy}
              onClick={() => {
                setError('');
                setConfirm(true);
              }}
            >
              <Trash2 size={15} aria-hidden="true" /> Remove
            </button>
          )}
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => {
              if (confirm) {
                setConfirm(false);
                setError('');
              } else onClose();
            }}
          >
            {confirm ? 'Keep' : 'Cancel'}
          </button>
          <button
            className={'button ' + (confirm || editor.kind === 'clear' ? 'danger' : 'primary')}
            disabled={busy || (editor.kind === 'build' && !quote?.eligible)}
          >
            {busy ? 'Saving…' : confirm ? 'Confirm removal' : save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
