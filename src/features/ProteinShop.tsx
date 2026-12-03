import { useState, type FormEvent } from 'react';
import { ArrowRight, ShoppingBasket } from 'lucide-react';
import { api, useWorkspace } from '../workspace';
import { money } from '../utils';
import { gramLabel } from './meal-choices';
import './protein-shop.css';

interface Option {
  storeId: string;
  storeName: string;
  totalPaise: number;
  quantity: number;
  purchasedG: number;
  proteinG: number;
}
interface Comparison {
  version: number;
  budgetPaise: number;
  goal: Option | null;
  within: Option | null;
}

export default function ProteinShop() {
  const { state, run, refresh } = useWorkspace();
  const { basket } = state;
  const choices = basket.items
    .filter((item) => item.unit === 'g')
    .flatMap((item) => {
      const brands = new Map<string, string>();
      for (const store of basket.stores)
        for (const offer of store.offers) {
          const brand = offer.brand.trim().toLowerCase();
          if (offer.itemId !== item.id || !brand) continue;
          if (item.allowedBrands.length && !item.allowedBrands.some((name) => name.toLowerCase() === brand))
            continue;
          brands.set(brand, offer.brand);
        }
      return [...brands.values()].map((brand) => ({ item, brand, key: item.id + '/' + brand.toLowerCase() }));
    });
  const [selected, setSelected] = useState(choices[0]?.key);
  const [result, setResult] = useState<Comparison>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [density, setDensity] = useState('');
  const left = Math.max(0, (state.plan.proteinGoalG ?? 0) - state.nutritionToday.knownProteinG);
  const [customTarget, setTarget] = useState<string>();
  const target = customTarget ?? (left ? String(Math.round(left * 1000) / 1000) : '');
  const choice = choices.find((entry) => entry.key === selected) ?? choices[0];
  async function compare(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const next = await api<Comparison>('/api/preview/protein', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: choice.item.id,
          brand: choice.brand,
          proteinMgPer100G: Math.round(Number(density) * 1000),
          targetMg: Math.round(Number(target) * 1000),
        }),
      });
      if (next.version !== state.version) await refresh();
      else setResult(next);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function apply(option: Option) {
    setBusy(true);
    setError('');
    try {
      const { id, name, unit, pantryItemId } = choice.item;
      await run('basket.item.save', {
        id,
        name,
        unit,
        pantryItemId,
        quantity: option.quantity,
        allowedBrands: [choice.brand],
      });
      window.location.hash = '/basket';
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const optionPanel = (title: string, option: Option | null, empty: string) => (
    <section>
      <h3>{title}</h3>
      {!option ? (
        <p>{empty}</p>
      ) : (
        <>
          <strong>{money(option.totalPaise)}</strong>
          <span>Whole basket at {option.storeName}</span>
          <p>
            {gramLabel(option.purchasedG)} of {choice.item.name} supplies an estimated{' '}
            {gramLabel(option.proteinG)} of protein.
            {option.proteinG < Number(target)
              ? ' That leaves ' + gramLabel(Number(target) - option.proteinG) + ' of your target.'
              : ''}
            {result && option.totalPaise > result.budgetPaise
              ? ' This needs ' + money(option.totalPaise - result.budgetPaise) + ' beyond the grocery limit.'
              : ''}
          </p>
          <button className="button secondary" disabled={busy} onClick={() => void apply(option)}>
            Use this list <ArrowRight size={15} />
          </button>
        </>
      )}
    </section>
  );
  return (
    <section className="protein-shop panel">
      <span className="kicker">
        <ShoppingBasket size={16} /> Next shop
      </span>
      <h2>Price a protein goal</h2>
      <p>
        See what it costs to cover a protein gap with one labelled food, alongside the rest of your basket.
      </p>
      {!choices.length ? (
        <a className="small-link" href="#/basket">
          Add a named brand and a pack price in grams <ArrowRight size={15} />
        </a>
      ) : (
        <>
          <form
            onSubmit={compare}
            onChange={() => {
              setResult(undefined);
              setError('');
            }}
          >
            <label className="field">
              Product and brand
              <select
                value={choice.key}
                disabled={busy}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setDensity('');
                }}
              >
                {choices.map(({ item, brand, key }) => (
                  <option key={key} value={key}>
                    {item.name} · {brand}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Label protein per 100 g
              <input
                type="number"
                inputMode="decimal"
                min=".001"
                max="100"
                step=".001"
                value={density}
                onChange={(e) => setDensity(e.target.value)}
                placeholder="Grams on the pack"
                required
                disabled={busy}
              />
            </label>
            <label className="field">
              Protein to buy (g)
              <input
                type="number"
                inputMode="decimal"
                min=".001"
                max="1000"
                step=".001"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                required
                disabled={busy}
              />
            </label>
            <button className="button primary" disabled={busy}>
              {busy ? 'Working…' : 'Compare options'}
            </button>
          </form>
          <small>
            Use a label that matches the quoted packs. The target can cover any number of days.{' '}
            {state.mode === 'demo'
              ? 'Prices and brands in this sample are illustrative.'
              : 'Prices come from your store quotes.'}
          </small>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          {result && result.version !== state.version && (
            <p role="status">Your plan changed. Compare again for fresh totals.</p>
          )}
          {result && result.version === state.version && choice && (
            <div aria-live="polite">
              <p>
                Groceries have {money(result.budgetPaise)} available after other commitments. Both options
                keep the rest of your list and include store fees.
              </p>
              <div className="protein-options">
                {optionPanel(
                  'Stay within budget',
                  result.within,
                  'No complete quote fits with this product. You can keep your current list or adjust another item.',
                )}
                {optionPanel(
                  'Cover the protein target',
                  result.goal,
                  'Current stock and complete local quotes cannot cover this target. Try another brand or refresh your prices.',
                )}
              </div>
              <small>
                Choosing an option updates the quantity and limits this item to {choice.brand}. Review the
                store and build the cart in Basket.
              </small>
            </div>
          )}
        </>
      )}
    </section>
  );
}
