import { Check, ChevronDown, Pencil, Plus, ShoppingBasket } from 'lucide-react';
import { money, offsetDate } from '../utils';
import { useWorkspace } from '../workspace';
import { amount, checkedOn } from './receipt';
import { BudgetAfter, type Editor } from './BasketDialog';
import type { BasketItem, Comparison, Offer, Store } from './types';

function stockLabel(offer: Offer) {
  if (offer.availablePacks === null) return 'Stock unconfirmed';
  return offer.availablePacks === 0 ? 'Sold out' : offer.availablePacks.toLocaleString('en-IN') + ' in stock';
}

function PackPrices({
  item,
  store,
  quote,
  edit,
}: {
  item: BasketItem;
  store: Store;
  quote: Comparison;
  edit: (editor: Editor) => void;
}) {
  const {
    state: { today, basket },
  } = useWorkspace();
  const line = quote.lines.find((row) => row.itemId === item.id);
  const offers = store.offers.filter((offer) => offer.itemId === item.id);
  const firstDay = offsetDate(today, 1 - basket.quoteDays);
  return (
    <li className="shop-prices">
      <div className="shop-split">
        <strong>{item.name}</strong>
        {line?.costPaise != null && <strong>{money(line.costPaise)}</strong>}
      </div>
      <small>
        {line ? 'Need ' + amount(line.needed, item.unit) : 'Covered by pantry stock'}
        {line &&
          line.purchased > line.needed &&
          ' · ' + amount(line.purchased - line.needed, item.unit) + ' extra in these packs'}
        {item.allowedBrands.length > 0 && ' · Approved brands only (' + item.allowedBrands.join(', ') + ')'}
      </small>
      {line?.issue && <small className="shop-warning">{line.issue}</small>}
      {offers.map((offer) => {
        const selected = line?.packs.find((pack) => pack.offerId === offer.id);
        const name = (offer.brand ? offer.brand + ' · ' : '') + amount(offer.packSize, item.unit);
        const old = offer.observedOn < firstDay || offer.observedOn > today;
        return (
          <div className="shop-offer" key={offer.id}>
            <div>
              <span>
                {name} · {money(offer.pricePaise)} each
              </span>
              <small>
                {stockLabel(offer)} · {checkedOn(offer.observedOn)}
                {old && <span className="shop-warning"> · Refresh price</span>}
              </small>
              {store.merchantHost && (
                <small>{offer.variantId ? 'Variant ' + offer.variantId : 'No variant ID'}</small>
              )}
              {selected && (
                <b className="shop-picked">
                  <Check size={14} aria-hidden="true" />
                  Use {selected.count} {selected.count === 1 ? 'pack' : 'packs'}
                </b>
              )}
            </div>
            <button
              className="icon-button"
              aria-label={'Edit ' + item.name + ' pack · ' + name + ' at ' + store.name}
              onClick={() => edit({ kind: 'quote', store, item, offer })}
            >
              <Pencil size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      <button className="text-button shop-add-price" onClick={() => edit({ kind: 'quote', store, item })}>
        <Plus size={15} aria-hidden="true" /> Add pack price
        <span className="sr-only">
          {' '}
          for {item.name} at {store.name}
        </span>
      </button>
    </li>
  );
}

export default function StoreQuote({
  quote,
  store,
  expanded,
  toggle,
  edit,
}: {
  quote: Comparison;
  store: Store;
  expanded: boolean;
  toggle: () => void;
  edit: (editor: Editor) => void;
}) {
  const {
    state: { basket },
  } = useWorkspace();
  const lowest = basket.lowestStoreIds.includes(store.id);
  const saved = basket.cart?.storeId === store.id && basket.cart.current;
  const label =
    basket.comparableStoreCount === 1
      ? 'Only complete quote'
      : basket.lowestStoreIds.length > 1
        ? 'Joint lowest total'
        : 'Lowest complete total';
  const fees = quote.feePaise === null ? 'Fees unconfirmed' : money(quote.feePaise) + ' fees';
  const issues = quote.lines.filter((line) => line.issue);
  return (
    <article className={'shop-quote' + (lowest ? ' shop-lowest' : '')}>
      {lowest && <div className="kicker">{label}</div>}
      <div className="shop-split shop-store-name">
        <h3>{store.name}</h3>
        {quote.eligible ? (
          <strong className="shop-total">{money(quote.totalPaise)}</strong>
        ) : (
          <b className="shop-warning">Incomplete</b>
        )}
      </div>
      <p className="shop-subline">
        {store.locality} · {quote.matchedCount} of {quote.lines.length} items
        {quote.eligible ? ' · ' + money(quote.subtotalPaise) + ' + ' + fees : ' · ' + fees}
      </p>
      {quote.eligible ? (
        <p className="shop-budget">
          <BudgetAfter remaining={quote.remainingGroceryPaise} />
        </p>
      ) : (
        <div className="shop-issues">
          {quote.reasons.map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
          {issues.length > 0 && (
            <p>
              {issues[0].name} — {issues[0].issue}
              {issues.length > 1 && ' · ' + (issues.length - 1) + ' more'}
            </p>
          )}
        </div>
      )}
      <div className="shop-actions">
        <button
          className="text-button shop-disclosure"
          aria-expanded={expanded}
          aria-controls={'prices-' + store.id}
          onClick={toggle}
        >
          Packs &amp; prices<span className="sr-only"> at {store.name}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        {saved ? (
          <span className="shop-picked">
            <Check size={16} aria-hidden="true" />
            Cart saved
          </span>
        ) : (
          quote.eligible && (
            <button
              className={'button ' + (lowest ? 'primary' : 'secondary')}
              onClick={() => edit({ kind: 'build', storeId: store.id })}
            >
              <ShoppingBasket size={16} aria-hidden="true" />
              Build cart<span className="sr-only"> at {store.name}</span>
            </button>
          )
        )}
      </div>
      <div id={'prices-' + store.id} hidden={!expanded}>
        {expanded && (
          <div className="shop-detail">
            <div className="shop-split shop-fees">
              <div>
                <strong>{fees}</strong>
                <small>Checked {checkedOn(store.feeObservedOn)}</small>
                {store.merchantHost && <small>{store.merchantHost}</small>}
              </div>
              <button className="button secondary" onClick={() => edit({ kind: 'store', store })}>
                <Pencil size={14} aria-hidden="true" />
                Edit store<span className="sr-only"> {store.name} and fees</span>
              </button>
            </div>
            {basket.items.length > 0 && (
              <p className="shop-note">
                Rema picks the least expensive mix of whole packs that covers each quantity using your
                approved brands and confirmed stock.
              </p>
            )}
            <ul className="journal-list">
              {basket.items.map((item) => (
                <PackPrices key={item.id} item={item} store={store} quote={quote} edit={edit} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </article>
  );
}
