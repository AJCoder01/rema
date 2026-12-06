import { useState } from 'react';
import type { Plan } from '../types';
import { nextPaydayEndDate, ordinalDay, toPaise } from '../utils';

export interface PlanDraftValues {
  name: string;
  payday: number;
  endDate: string;
  openingPaise: number;
  reservePaise: number;
}

export function planValues(form: HTMLFormElement, today: string): PlanDraftValues {
  const data = new FormData(form);
  const payday = Number(data.get('payday') || 1);
  const rawEnd = String(data.get('endDate') || '').trim();
  return {
    name: String(data.get('name') ?? '').trim() || 'Personal',
    payday,
    endDate: rawEnd || nextPaydayEndDate(today, payday),
    openingPaise: toPaise(data.get('opening')),
    reservePaise: toPaise(data.get('reserve')),
  };
}

export default function PlanFields({ today, plan }: { today: string; plan?: Plan }) {
  const [payday, setPayday] = useState(plan?.payday ?? 1);
  const [endDate, setEndDate] = useState(plan?.endDate ?? nextPaydayEndDate(today, plan?.payday ?? 1));
  const [customDate, setCustomDate] = useState(false);

  return (
    <>
      <div className="form-grid plan-basics">
        <label className="field">
          {plan ? 'Opening balance' : 'Money available now'}
          <span className="input-affix">
            <span aria-hidden="true">₹</span>
            <input
              name="opening"
              type="number"
              inputMode="decimal"
              min="0"
              max="100000000"
              step="0.01"
              defaultValue={plan === undefined ? undefined : plan.openingPaise / 100}
              placeholder="e.g. 25000"
              required
            />
          </span>
        </label>
        <label className="field">
          Monthly payday
          <select
            name="payday"
            value={payday}
            onChange={(e) => {
              const next = Number(e.target.value);
              setPayday(next);
              if (!customDate) setEndDate(nextPaydayEndDate(today, next));
            }}
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {ordinalDay(d)} of every month
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="form-grid">
        <label className="field">
          Cycle runs through
          <input
            type="date"
            name="endDate"
            min={today}
            max="9999-12-31"
            value={endDate}
            onChange={(e) => {
              setCustomDate(true);
              setEndDate(e.target.value);
            }}
            required
          />
          <small>Auto-set to the day before your next payday.</small>
        </label>
        <label className="field">
          Savings reserve (optional)
          <span className="input-affix">
            <span aria-hidden="true">₹</span>
            <input
              name="reserve"
              type="number"
              inputMode="decimal"
              min="0"
              max="100000000"
              step="0.01"
              defaultValue={plan === undefined ? undefined : plan.reservePaise / 100}
              placeholder="0"
            />
          </span>
          <small>Kept untouched throughout the cycle.</small>
        </label>
      </div>

      <label className="field">
        Workspace name (optional)
        <input name="name" maxLength={80} defaultValue={plan?.name ?? ''} placeholder="e.g. Personal" />
      </label>
    </>
  );
}
