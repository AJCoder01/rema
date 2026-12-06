import { useEffect, useState } from 'react';
import { Check, Download, Plus, Receipt, Search, X } from 'lucide-react';
import MoneyTotal from './components/MoneyTotal';
import { useWorkspace } from './workspace';
import { categoryLabel, dateLabel, downloadCsv, money } from './utils';
import { ExpenseRow } from './Today';
import type { Category, Expense } from './types';
import ExpenseDialog from './components/ExpenseDialog';

export default function Activity({ onExpense }: { onExpense: () => void }) {
  const { state } = useWorkspace();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Expense>();
  const [notice, setNotice] = useState('');
  const [category, setCategory] = useState<Category | 'all'>('all');

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  const data = state.expenses
    .filter(
      (e) =>
        (category === 'all' || e.category === category) &&
        e.title.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const dates = [...new Set(data.map((e) => e.date))];
  const totalSpent = state.summary.spentPaise;

  function exportCsv() {
    downloadCsv(
      [
        ['Date', 'Title', 'Category', 'Amount (INR)'],
        ...data.map((e) => [e.date, e.title, categoryLabel[e.category], (e.amountPaise / 100).toFixed(2)]),
      ],
      'rema-activity-' + state.today + '.csv',
    );
  }

  return (
    <>
      <div className="page-intro">
        <div>
          <span className="kicker">Spending ledger</span>
          <h1>
            Activity<span className="heading-dot">.</span>
          </h1>
          <p>Every expense logged in this payday cycle. Edit or remove any entry to recalculate your runway.</p>
        </div>
        <div className="intro-actions">
          {state.expenses.length > 0 && (
            <button className="button ghost" onClick={exportCsv}>
              <Download size={15} aria-hidden="true" /> Export CSV
            </button>
          )}
          <button className="button primary" onClick={onExpense}>
            <Plus size={16} aria-hidden="true" /> Log expense
          </button>
        </div>
      </div>

      {notice && (
        <div className="status-banner" role="status">
          <Check size={16} aria-hidden="true" />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {editing && (
        <ExpenseDialog expense={editing} onClose={() => setEditing(undefined)} notify={setNotice} />
      )}

      <div className="activity-layout">
        <section className="panel activity-panel">
          <div className="activity-toolbar">
            <label className="search-field">
              <Search size={17} aria-hidden="true" />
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
              <Receipt aria-hidden="true" />
              <p>
                {query || category !== 'all'
                  ? 'No spending matches these filters.'
                  : 'Your first expense starts this cycle’s ledger.'}
              </p>
              {query || category !== 'all' ? (
                <button
                  className="text-button"
                  onClick={() => {
                    setQuery('');
                    setCategory('all');
                  }}
                >
                  <X size={14} aria-hidden="true" /> Clear filters
                </button>
              ) : (
                <button className="text-button" onClick={onExpense}>
                  <Plus size={14} aria-hidden="true" /> Log expense
                </button>
              )}
            </div>
          )}
        </section>

        <aside className="panel ledger-summary">
          <h2>Spent this cycle</h2>
          <MoneyTotal paise={totalSpent} />
          <div className="category-bars">
            {(Object.entries(categoryLabel) as [Category, string][]).map(([k, label]) => {
              const sum = state.expenses
                .filter((e) => e.category === k)
                .reduce((acc, e) => acc + e.amountPaise, 0);
              const pct = totalSpent > 0 ? Math.round((sum / totalSpent) * 100) : 0;
              return (
                <div className="cat-bar-row" key={k}>
                  <div className="cat-bar-head">
                    <span>{label}</span>
                    <strong>{money(sum)}</strong>
                  </div>
                  <div className="cat-bar-track" aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </>
  );
}
