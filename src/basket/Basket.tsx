import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Download, MapPin, Pencil, Plus } from 'lucide-react';
import Dialog from '../components/Dialog';
import { money } from '../utils';
import { useWorkspace } from '../workspace';
import BasketDialog, { Receipt, type Editor } from './BasketDialog';
import RecordShop from './RecordShop';
import StoreQuote from './StoreQuote';
import { amount, checkedOn, downloadCart } from './receipt';
import type { BasketView, Cart } from './types';
import './basket.css';

function MerchantReview({ cart }: { cart: Cart }) {
  const { refresh } = useWorkspace();
  const [checking, setChecking] = useState(false);
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  if (!cart.current || !cart.handoffUrl) return null;
  async function check() {
    setChecking(true);
    setError('');
    try {
      // A second tab or a new day can invalidate a saved cart while this page is open.
      const { basket } = await refresh();
      if (basket.cart?.current && basket.cart.handoffUrl === cart.handoffUrl) setReview(true);
      else setError('Your cart changed. Review the saved list before opening the store.');
    } catch {
      setError('Could not check this cart. Reconnect and try again.');
    } finally {
      setChecking(false);
    }
  }
  return (
    <>
      <button className="button primary" disabled={checking} onClick={check}>
        {checking ? 'Checking…' : 'Review at store'}
        <ArrowUpRight size={16} aria-hidden="true" />
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {review && (
        <Dialog title="Open the store cart?" onClose={() => setReview(false)}>
          <div className="dialog-body form-stack shop-editor">
            <p className="form-intro">
              This opens {cart.merchantHost} in a new tab with the pack IDs and quantities you saved. Check
              the products, availability, fees and final price there before buying.
            </p>
            <div className="dialog-actions">
              <button className="button secondary" onClick={() => setReview(false)}>
                Cancel
              </button>
              <a
                className="button primary"
                href={cart.handoffUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setReview(false)}
              >
                Open store <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

function SavedCart({ cart, clear }: { cart: Cart; clear: () => void }) {
  const {
    state: { mode },
  } = useWorkspace();
  return (
    <section className="shop-cart panel" aria-label="Saved cart">
      <div className="kicker">Saved cart · {checkedOn(cart.createdOn)}</div>
      <div className="shop-split">
        <h2>{cart.storeName}</h2>
        <strong className="shop-total">{money(cart.totalPaise)}</strong>
      </div>
      <p className="shop-subline">
        {cart.locality} · {mode === 'demo' ? 'Sample prices' : 'Your recorded prices'} · Includes{' '}
        {money(cart.feePaise)} in fees
      </p>
      {!cart.current && (
        <p className="shop-warning" role="status">
          This saved cart is out of date. Check the latest list, stock and fees below and build a new cart
          before shopping.
        </p>
      )}
      <details>
        <summary>
          Saved packs &amp; totals <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <Receipt quote={cart} />
      </details>
      <div className="shop-cart-actions">
        <MerchantReview cart={cart} />
        <button className="button secondary" onClick={() => downloadCart(cart, mode === 'demo')}>
          <Download size={16} aria-hidden="true" />
          Download list
        </button>
        <RecordShop />
        <button className="text-button shop-remove" onClick={clear}>
          Clear cart
        </button>
      </div>
      {cart.current && !cart.handoffUrl && (
        <p className="shop-note">
          Take the list to the shop. To open a Shopify cart, add the store domain and a variant ID for each
          chosen pack, then rebuild.
        </p>
      )}
    </section>
  );
}

function ShoppingList({ edit }: { edit: (editor: Editor) => void }) {
  const {
    state: {
      basket: { items, fundedGroceryPaise },
      summary,
    },
  } = useWorkspace();
  return (
    <section className="shop-list">
      <div className="section-heading">
        <h2>Shopping list</h2>
        <a href="#/pantry" className="small-link">
          Pantry <ArrowRight size={15} aria-hidden="true" />
        </a>
      </div>
      {items.length ? (
        <ul className="journal-list">
          {items.map((item) => (
            <li className="list-row" key={item.id}>
              <div className="row-body">
                <strong>{item.name}</strong>
                {item.pantryName && (
                  <small>
                    {amount(item.quantity, item.unit)} needed · {amount(item.pantryUsed, 'g')} from{' '}
                    {item.pantryName}
                  </small>
                )}
                <small>{item.allowedBrands.length ? item.allowedBrands.join(', ') : 'Any brand'}</small>
              </div>
              <span className="row-value">
                {item.needed ? (
                  <>
                    {amount(item.needed, item.unit)}
                    <small>To buy</small>
                  </>
                ) : (
                  <span className="shop-picked">
                    <Check size={15} aria-hidden="true" />
                    Covered
                  </span>
                )}
              </span>
              <button
                className="icon-button"
                onClick={() => edit({ kind: 'item', item })}
                aria-label={'Edit ' + item.name}
              >
                <Pencil size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="home-empty">
          <p>Add your first item and how much you need. Link pantry stock to buy just the difference.</p>
          <button className="text-button" onClick={() => edit({ kind: 'item' })}>
            <Plus size={15} aria-hidden="true" />
            Start your list
          </button>
        </div>
      )}
      <div className="shop-allowance shop-split">
        <span>Available for groceries</span>
        <strong>{money(fundedGroceryPaise)}</strong>
      </div>
      {fundedGroceryPaise < summary.groceryLeftPaise && (
        <p className="shop-note">
          You earmarked {money(summary.groceryLeftPaise)}. This figure also accounts for the gap in your other
          commitments.
        </p>
      )}
    </section>
  );
}

const messages: Record<string, string> = {
  'basket.item.save': 'Shopping list updated.',
  'basket.item.remove': 'Item and its pack prices removed.',
  'basket.store.save': 'Store saved. Check its pack prices below.',
  'basket.store.remove': 'Store and its pack prices removed.',
  'basket.quote.save': 'Pack price saved. Totals updated.',
  'basket.quote.remove': 'Pack price removed.',
  'basket.cart.build': 'Cart saved.',
  'basket.cart.clear': 'Saved cart cleared.',
};

export default function Basket() {
  const {
    state: { basket, plan, mode },
  } = useWorkspace();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const status = useRef<HTMLDivElement>(null);
  const comparisonList = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<'cart' | 'store' | null>(null);
  const quotes = [...basket.comparisons].sort(
    (a, b) => (a.totalPaise ?? Infinity) - (b.totalPaise ?? Infinity),
  );
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 5500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (editor || !pendingFocus.current) return;
    const target =
      pendingFocus.current === 'cart'
        ? status.current
        : comparisonList.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
    pendingFocus.current = null;
  }, [editor]);
  function saved(action: string, next: BasketView) {
    if (action === 'basket.store.save') {
      const id = editor?.kind === 'store' ? editor.store?.id : null;
      const added = next.stores.find((store) => !basket.stores.some((prior) => prior.id === store.id));
      setExpanded(id ?? added?.id ?? null);
      pendingFocus.current = 'store';
    }
    if (action === 'basket.cart.build' || action === 'basket.cart.clear') pendingFocus.current = 'cart';
    setNotice(messages[action]);
    setEditor(null);
  }
  return (
    <div className="shop">
      <div className="page-intro">
        <div>
          <div className="kicker">
            <MapPin size={15} aria-hidden="true" />
            {plan.locality || 'Set a locality'} · {mode === 'demo' ? 'Sample prices' : 'Your recorded prices'}
          </div>
          <h1>
            Shopping basket<span className="heading-dot">.</span>
          </h1>
          <p>Count what’s in your pantry, then compare the full cost at each store.</p>
        </div>
        <button className="button primary" onClick={() => setEditor({ kind: 'item' })}>
          <Plus size={17} aria-hidden="true" />
          Add item
        </button>
      </div>
      <div role="status" ref={status} tabIndex={-1} className="shop-status">
        {notice}
      </div>
      {basket.cart && <SavedCart cart={basket.cart} clear={() => setEditor({ kind: 'clear' })} />}
      <div className="shop-grid">
        <ShoppingList edit={setEditor} />
        <section className="shop-compare">
          <div className="section-heading">
            <h2>Store comparison</h2>
            <button className="text-button" onClick={() => setEditor({ kind: 'store' })}>
              <Plus size={15} aria-hidden="true" />
              Add store
            </button>
          </div>
          <p className="shop-note">
            {quotes.length > 0 && (
              <strong>
                {basket.comparableStoreCount} of {quotes.length} complete.{' '}
              </strong>
            )}
            Totals include fees and stock checked in the last {basket.quoteDays} days. Confirm prices with the
            store before buying.
          </p>
          {!plan.locality && (
            <p className="shop-warning">Set a shopping locality in workspace settings to compare stores.</p>
          )}
          {quotes.length ? (
            <div ref={comparisonList} className="shop-quotes panel">
              {quotes.map((quote) => (
                <StoreQuote
                  key={quote.storeId}
                  quote={quote}
                  store={basket.stores.find((store) => store.id === quote.storeId)!}
                  expanded={expanded === quote.storeId}
                  toggle={() => setExpanded(expanded === quote.storeId ? null : quote.storeId)}
                  edit={setEditor}
                />
              ))}
            </div>
          ) : (
            <div className="shop-empty panel">
              <h3>What does your local store charge?</h3>
              <p>
                Add a store, its fees and a price for each pack. A total appears when that store can cover the
                whole list.
              </p>
              <button className="button secondary" onClick={() => setEditor({ kind: 'store' })}>
                Add your first store <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      </div>
      {editor && <BasketDialog editor={editor} onClose={() => setEditor(null)} onSaved={saved} />}
    </div>
  );
}
