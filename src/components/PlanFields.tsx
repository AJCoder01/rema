import type { Plan } from '../types';
import { toPaise } from '../utils';

export function planValues(form: HTMLFormElement): Plan {
  const data = new FormData(form);
  const protein = String(data.get('protein')).trim();
  return {
    name: String(data.get('name')).trim() || 'My plan',
    locality: String(data.get('locality')).trim(),
    endDate: String(data.get('endDate')),
    openingPaise: toPaise(data.get('opening')),
    groceryPaise: toPaise(data.get('grocery')),
    billsPaise: toPaise(data.get('bills')),
    reservePaise: toPaise(data.get('reserve')),
    proteinGoalG: protein ? Number(protein) : null,
  };
}

function Amount({ label, name, value }: { label: string; name: string; value?: number }) {
  return (
    <label className="field">
      {label}
      <span className="input-affix">
        <span aria-hidden="true">₹</span>
        <input
          name={name}
          type="number"
          inputMode="decimal"
          min="0"
          max="100000000"
          step="0.01"
          defaultValue={value === undefined ? undefined : value / 100}
          placeholder={name === 'opening' ? '0.00' : '0'}
          required={name === 'opening'}
        />
      </span>
    </label>
  );
}

export default function PlanFields({ today, plan }: { today: string; plan?: Plan }) {
  const preferences = (
    <div className="plan-preferences">
      <label className="field">
        Plan name
        <input name="name" maxLength={120} defaultValue={plan?.name} placeholder="My plan" />
      </label>
      <label className="field">
        Grocery locality
        <input
          name="locality"
          maxLength={120}
          defaultValue={plan?.locality}
          placeholder="City or neighbourhood"
        />
      </label>
      <label className="field">
        Daily protein goal (g)
        <input
          name="protein"
          onInvalid={(event) => event.currentTarget.closest('details')?.setAttribute('open', '')}
          type="number"
          min="1"
          max="500"
          step="0.1"
          inputMode="decimal"
          defaultValue={plan?.proteinGoalG ?? undefined}
          placeholder="Optional"
        />
      </label>
    </div>
  );
  return (
    <>
      <div className="form-grid plan-basics">
        <Amount
          label={plan ? 'Opening balance' : 'Money available now'}
          name="opening"
          value={plan?.openingPaise}
        />
        <label className="field">
          Plan through
          <input
            type="date"
            name="endDate"
            min={today}
            max="9999-12-31"
            required
            defaultValue={plan?.endDate}
          />
        </label>
      </div>
      <fieldset className="plan-allocations">
        <legend>
          Set money aside <span>Optional</span>
        </legend>
        <div>
          <Amount label="Groceries" name="grocery" value={plan?.groceryPaise} />
          <Amount label="Bills" name="bills" value={plan?.billsPaise} />
          <Amount label="Reserve" name="reserve" value={plan?.reservePaise} />
        </div>
      </fieldset>
      {plan ? (
        preferences
      ) : (
        <details className="setup-preferences">
          <summary>Plan name, locality and protein goal</summary>
          {preferences}
        </details>
      )}
    </>
  );
}
