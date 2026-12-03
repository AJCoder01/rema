import { useState } from 'react';
import { Plus, Receipt, Search, X } from 'lucide-react';
import { useWorkspace } from './workspace';
import { categoryLabel, dateLabel, money } from './utils';
import { ExpenseRow } from './Today';
import type { Category, Expense } from './types';
import ExpenseDialog from './components/ExpenseDialog';

export default function Activity({ onExpense }: { onExpense: () => void }) {
  const { state } = useWorkspace();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Expense>();
  const [notice, setNotice] = useState('');
  const [category, setCategory] = useState<Category | 'all'>('all');
  const data = state.expenses
    .filter(
      (e) =>
        (category === 'all' || e.category === category) &&
        e.title.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const dates = [...new Set(data.map((e) => e.date))];
  return (
    <>
      <div className="page-intro">
        <div>
          <span className="kicker">
            <Receipt size={15} /> Spending record
          </span>
          <h1>
            Activity<span className="heading-dot">.</span>
          </h1>
          <p>Everything you’ve recorded in this plan.</p>
        </div>
        <button className="button primary" onClick={onExpense}>
          <Plus size={16} /> Add expense
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {editing && (
        <ExpenseDialog expense={editing} onClose={() => setEditing(undefined)} notify={setNotice} />
      )}
      <div className="activity-layout">
        <section className="panel activity-panel">
          <div className="activity-toolbar">
            <label className="search-field">
              <Search size={17} />
              <input
                aria-label="Search spending"
                type="search"
                placeholder="Search spending"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label className="activity-select">
              <span className="sr-only">Filter by category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value as Category | 'all')}>
                <option value="all">All categories</option>
                {Object.entries(categoryLabel).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {dates.map((date) => (
            <section className="activity-day" key={date}>
              <h2>{dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              <ul className="journal-list">
                {data
                  .filter((e) => e.date === date)
                  .map((e) => (
                    <ExpenseRow key={e.id} expense={e} edit={() => setEditing(e)} />
                  ))}
              </ul>
            </section>
          ))}
          {!data.length && (
            <div className="home-empty">
              <Receipt />
              <p>
                {query || category !== 'all'
                  ? 'No spending matches these filters.'
                  : 'Your first expense starts this record.'}
              </p>
              {query || category !== 'all' ? (
                <button
                  className="text-button"
                  onClick={() => {
                    setQuery('');
                    setCategory('all');
                  }}
                >
                  <X size={14} />
                  Clear filters
                </button>
              ) : (
                <button className="text-button" onClick={onExpense}>
                  <Plus size={14} />
                  Add expense
                </button>
              )}
            </div>
          )}
        </section>
        <aside className="panel ledger-summary">
          <h2>Spending to date</h2>
          <div className="budget-number">{money(state.summary.spentPaise)}</div>
          <dl className="budget-legend">
            {Object.entries(categoryLabel).map(([k, v]) => (
              <div key={k}>
                <dt>{v}</dt>
                <dd>
                  {money(
                    state.expenses.filter((e) => e.category === k).reduce((sum, e) => sum + e.amountPaise, 0),
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </>
  );
}
