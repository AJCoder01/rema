import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Car,
  ChevronRight,
  CircleDollarSign,
  Plus,
  Receipt,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import MoneyTotal from './components/MoneyTotal';
import RunwayChart from './components/RunwayChart';
import { useAuroraMood } from './components/AuroraCanvas';
import { useWorkspace } from './workspace';
import { categoryLabel, dateLabel, money, ordinalDay, signedMoney } from './utils';
import type { Category, Expense } from './types';

const expenseIcons: Record<Category, LucideIcon> = {
  food: Utensils,
  travel: Car,
  shopping: ShoppingBag,
  bills: Receipt,
  other: CircleDollarSign,
};

const QUICK_PRESETS: { title: string; amountPaise: number; category: Category }[] = [
  { title: 'Chai / Coffee', amountPaise: 6_000, category: 'food' },
  { title: 'Auto / Metro', amountPaise: 12_000, category: 'travel' },
  { title: 'Meal / Swiggy', amountPaise: 25_000, category: 'food' },
  { title: 'Groceries', amountPaise: 45_000, category: 'food' },
];

export function ExpenseRow({ expense, edit }: { expense: Expense; edit?: () => void }) {
  const Icon = expenseIcons[expense.category];
  return (
    <li className="list-row">
      <span className="row-icon">
        <Icon aria-hidden="true" size={18} />
      </span>
      <div className="row-body">
        <strong>{expense.title}</strong>
        <small>
          {categoryLabel[expense.category]} <span aria-hidden="true">·</span> {dateLabel(expense.date)}
        </small>
      </div>
      <span className="row-value">−{money(expense.amountPaise)}</span>
      {edit && (
        <button className="text-button row-action" aria-label={'Edit ' + expense.title} onClick={edit}>
          Edit
        </button>
      )}
    </li>
  );
}

export default function Today({
  onPlan,
  onExpense,
  onScan,
  notify,
}: {
  onPlan: () => void;
  onExpense: () => void;
  onScan: () => void;
  notify: (msg: string) => void;
}) {
  const { state, run } = useWorkspace();
  const { plan, summary } = state;
  const { setMood } = useAuroraMood();
  const [quickBusy, setQuickBusy] = useState<string | null>(null);

  useEffect(() => {
    setMood(summary.shortfallPaise > 0 ? 'over' : summary.safeTodayPaise < 0 ? 'tight' : 'ok');
    return () => setMood('ok');
  }, [summary.shortfallPaise, summary.safeTodayPaise, setMood]);

  const unpaidBills = state.bills.filter((b) => b.paidExpenseId === null);
  const heldDecisions = state.decisions
    .filter((d) => d.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date));
  const recentExpenses = [...state.expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);

  const protectedTotal = summary.protectedBillsPaise + summary.reservePaise;
  const chartTotal = Math.max(0, summary.availablePaise) + protectedTotal + summary.heldPaise;
  const dailyPct =
    summary.dailyAllowancePaise > 0
      ? Math.min(100, Math.round((summary.spentTodayFlexiblePaise / summary.dailyAllowancePaise) * 100))
      : summary.spentTodayFlexiblePaise > 0
        ? 100
        : 0;

  async function quickLog(preset: (typeof QUICK_PRESETS)[number]) {
    if (quickBusy) return;
    setQuickBusy(preset.title);
    try {
      const next = await run('expense.add', {
        title: preset.title,
        amountPaise: preset.amountPaise,
        category: preset.category,
        date: state.today,
      });
      notify(
        `Logged ${preset.title} (${money(preset.amountPaise)}). ` +
          (next.summary.safeTodayPaise >= 0
            ? `${money(next.summary.safeTodayPaise)} safe left today.`
            : `${money(Math.abs(next.summary.safeTodayPaise))} over today’s pace.`),
      );
    } catch (cause) {
      notify((cause as Error).message);
    } finally {
      setQuickBusy(null);
    }
  }

  return (
    <>
      <div className="page-intro">
        <div>
          <span className="kicker">
            {dateLabel(state.today, { weekday: 'short', day: 'numeric', month: 'short' })} · Payday{' '}
            {ordinalDay(plan.payday)}
          </span>
          <h1>Safe to spend today</h1>
        </div>
        <div className="intro-actions">
          <button className="button ghost" onClick={onScan}>
            <ScanLine size={15} aria-hidden="true" />
            Scan UPI / SMS
          </button>
          <button className="button primary" onClick={onExpense}>
            <Plus size={16} aria-hidden="true" />
            Log expense
            <kbd className="keycap" aria-hidden="true">
              N
            </kbd>
          </button>
        </div>
      </div>

      {summary.cycleEnded && (
        <div className="payday-banner" role="status">
          <RefreshCw size={18} aria-hidden="true" />
          <div>
            <strong>Payday cycle ended on {dateLabel(plan.endDate)}.</strong>
            <span>Archive this cycle and roll your recurring bills into the next payday period.</span>
          </div>
          <a className="button primary" href="#/bills?rollover=1">
            Start new cycle <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
      )}

      <section className="today-hero" aria-label="Daily Safe-to-Spend overview">
        <div className={'safe-card' + (summary.shortfallPaise > 0 || summary.safeTodayPaise < 0 ? ' is-over' : '')}>
          <div className="safe-card-top">
            <h2 className="safe-status">
              <i aria-hidden="true" />
              {summary.shortfallPaise > 0
                ? 'Gap to cover'
                : summary.safeTodayPaise < 0
                  ? 'Over today’s pace'
                  : 'Safe left today'}
            </h2>
            <span className="days-pill">
              <CalendarClock size={13} aria-hidden="true" />
              {summary.daysLeft
                ? `${summary.daysLeft}d left`
                : 'Ended'}
            </span>
          </div>

          <MoneyTotal
            paise={summary.shortfallPaise > 0 ? -summary.shortfallPaise : summary.safeTodayPaise}
            tone={summary.shortfallPaise > 0 || summary.safeTodayPaise < 0 ? 'deficit' : 'mint'}
          />

          <div className="daily-meter-wrap">
            <div className="daily-meter" aria-hidden="true">
              <span
                className={summary.safeTodayPaise < 0 || summary.shortfallPaise > 0 ? 'over' : ''}
                style={{ width: `${dailyPct}%` }}
              />
            </div>
            <p className="safe-subline">
              {summary.cycleEnded ? (
                'Cycle ended — roll over to refresh'
              ) : summary.shortfallPaise > 0 ? (
                'Bills and reserve exceed current cash'
              ) : (
                <>
                  <strong>{money(summary.spentTodayFlexiblePaise)}</strong> /{' '}
                  {money(summary.dailyAllowancePaise)} spent today
                </>
              )}
            </p>
          </div>

          <dl className="safe-stats">
            <div>
              <dt>Tomorrow</dt>
              <dd>{summary.daysLeft > 1 ? money(summary.tomorrowPacePaise) + '/d' : 'Last day'}</dd>
            </div>
            <div>
              <dt>Pool</dt>
              <dd className={summary.availablePaise < 0 ? 'deficit' : ''}>
                {signedMoney(summary.availablePaise)}
              </dd>
            </div>
            <div>
              <dt>Locked</dt>
              <dd>{money(protectedTotal)}</dd>
            </div>
          </dl>

          <a className="card-action-pill" href="#/decide">
            Test a purchase or split <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>

        <div className="runway-panel">
          <div className="budget-top">
            <h2>Runway</h2>
            <button className="text-button" onClick={onPlan} aria-label="View or edit plan figures">
              Edit plan <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </div>

          <RunwayChart points={state.runway} today={state.today} />

          <div className="budget-chart" aria-hidden="true">
            {summary.availablePaise > 0 && (
              <span className="flexible" style={{ flexGrow: summary.availablePaise }} />
            )}
            {protectedTotal > 0 && <span className="protected" style={{ flexGrow: protectedTotal }} />}
            {summary.heldPaise > 0 && <span className="planned" style={{ flexGrow: summary.heldPaise }} />}
            {chartTotal === 0 && <span className="empty-bar" />}
          </div>

          <dl className="budget-legend compact">
            <div>
              <dt>
                <i className="dot flexible" /> Flexible cash
              </dt>
              <dd>{money(Math.max(0, summary.availablePaise))}</dd>
            </div>
            <div>
              <dt>
                <i className="dot protected" /> Protected bills &amp; reserve
              </dt>
              <dd>{money(protectedTotal)}</dd>
            </div>
            <div>
              <dt>
                <i className="dot planned" /> Held decisions
              </dt>
              <dd>{money(summary.heldPaise)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="quick-log-strip" aria-label="Quick expense log">
        <div className="quick-log-chips">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.title}
              type="button"
              className="quick-chip"
              aria-busy={quickBusy === preset.title}
              disabled={quickBusy !== null}
              onClick={() => void quickLog(preset)}
            >
              <span>+{money(preset.amountPaise)}</span>
              {preset.title}
            </button>
          ))}
        </div>
      </section>

      <div className="daybook-grid">
        <section className="journal-section">
          <div className="section-heading">
            <h2>Upcoming bills</h2>
            <a href="#/bills" className="small-link">
              All <ArrowRight size={14} aria-hidden="true" />
            </a>
          </div>
          {unpaidBills.length ? (
            <ul className="journal-list">
              {unpaidBills.slice(0, 4).map((bill) => (
                <li key={bill.id}>
                  <a href="#/bills" className="list-row link-row">
                    <span className="date-tile">
                      <small>Due</small>
                      <b>{bill.dueDay}</b>
                    </span>
                    <span className="row-body">
                      <strong>{bill.title}</strong>
                      <small>Every {ordinalDay(bill.dueDay)}</small>
                    </span>
                    <span className="row-value">
                      {money(bill.amountPaise)}
                      <small>Locked</small>
                    </span>
                    <ChevronRight className="row-chevron" size={15} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <div className="home-empty">
              <p>{state.bills.length ? 'All bills paid this cycle.' : 'No bills added yet.'}</p>
              <a href="#/bills">
                {state.bills.length ? 'View bills' : 'Add bill'} <ArrowRight size={14} aria-hidden="true" />
              </a>
            </div>
          )}
        </section>

        <section className="journal-section">
          <div className="section-heading">
            <h2>Recent spending</h2>
            <a href="#/activity" className="small-link">
              All <ArrowRight size={14} aria-hidden="true" />
            </a>
          </div>
          {recentExpenses.length ? (
            <ul className="journal-list">
              {recentExpenses.map((e) => (
                <ExpenseRow key={e.id} expense={e} />
              ))}
            </ul>
          ) : (
            <div className="home-empty">
              <p>No expenses logged yet.</p>
              <button className="text-button" onClick={onExpense}>
                <Plus size={14} aria-hidden="true" /> Add first expense
              </button>
            </div>
          )}
        </section>

        {heldDecisions.length > 0 && (
          <section className="journal-section held-span">
            <div className="section-heading">
              <h2>Held purchases &amp; plans</h2>
              <a href="#/decide" className="small-link">
                Open Decide <ArrowRight size={15} aria-hidden="true" />
              </a>
            </div>
            <ul className="journal-list">
              {heldDecisions.slice(0, 3).map((d) => (
                <li key={d.id}>
                  <a href={'#/decide?item=' + encodeURIComponent(d.id)} className="list-row link-row">
                    <span className="date-tile">
                      <small>{dateLabel(d.date, { month: 'short' })}</small>
                      <b>{dateLabel(d.date, { day: 'numeric' })}</b>
                    </span>
                    <span className="row-body">
                      <strong>{d.title}</strong>
                      <small>
                        {categoryLabel[d.category]}
                        {d.splitCount > 1 ? ` · Split ${d.splitCount} ways` : ''}
                      </small>
                    </span>
                    <span className="row-value">
                      {money(d.yourSharePaise + d.extraPaise)}
                      <small>Held</small>
                    </span>
                    <ChevronRight className="row-chevron" size={15} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
