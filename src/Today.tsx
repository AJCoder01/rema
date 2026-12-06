import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  CircleDollarSign,
  CookingPot,
  Footprints,
  MapPin,
  Package,
  Plus,
  Receipt,
  ShoppingBasket,
  Sprout,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import MoneyTotal from './components/MoneyTotal';
import { useWorkspace } from './workspace';
import { categoryLabel, dateLabel, money } from './utils';
import type { Category, Expense } from './types';

const expenseIcons: Record<Category, LucideIcon> = {
  grocery: ShoppingBasket,
  outing: Utensils,
  bills: Receipt,
  other: CircleDollarSign,
};
export function ExpenseRow({ expense, edit }: { expense: Expense; edit?: () => void }) {
  const Icon = expenseIcons[expense.category];
  return (
    <li className="list-row">
      <span className="row-icon">
        <Icon aria-hidden="true" size={19} />
      </span>
      <div className="row-body">
        <strong>{expense.title}</strong>
        <small>
          {categoryLabel[expense.category]} <span aria-hidden="true">·</span> {dateLabel(expense.date)}
        </small>
      </div>
      <span className="row-value">−{money(expense.amountPaise)}</span>
      {edit && (
        <button className="text-button" aria-label={'Edit ' + expense.title} onClick={edit}>
          Edit
        </button>
      )}
    </li>
  );
}
function BudgetOverview({ onPlan }: { onPlan: () => void }) {
  const {
    state: { plan, summary },
  } = useWorkspace();
  const protectedMoney = summary.groceryLeftPaise + summary.billsLeftPaise + summary.reservePaise;
  const flexible = summary.availablePaise;
  const total = protectedMoney + summary.heldPaise + Math.max(0, flexible);
  const lines = [
    { name: 'Flexible', value: Math.max(0, flexible), color: 'flexible' },
    { name: 'Essentials & reserve', value: protectedMoney, color: 'protected' },
    { name: 'Planned outings', value: summary.heldPaise, color: 'planned' },
  ];
  return (
    <section className="budget-overview" aria-label="Cycle budget">
      <div className="balance">
        <h2>{flexible >= 0 ? 'Flexible money left' : 'Gap to cover'}</h2>
        <MoneyTotal paise={flexible} />
        <p>
          {summary.daysLeft === 0 ? (
            'Choose a new end date to continue planning.'
          ) : summary.shortfallPaise > 0 ? (
            'Revisit a planned outing or adjust what you set aside.'
          ) : (
            <>
              About <strong>{money(Math.floor(flexible / summary.daysLeft))} a day</strong> through{' '}
              {dateLabel(plan.endDate)}, after essentials and planned outings.
            </>
          )}
        </p>
        <a className="line-link" href="#/outings?new=1">
          Check an outing <ArrowUpRight aria-hidden="true" />
        </a>
      </div>
      <div className="budget-panel">
        <div className="budget-top">
          <h2>Cycle budget</h2>
          <button className="text-button" onClick={onPlan} aria-label="View or edit plan figures">
            Edit plan <ArrowUpRight size={16} />
          </button>
        </div>
        <div className="budget-chart" aria-hidden="true">
          {lines.map((line) =>
            line.value > 0 ? (
              <span className={line.color} key={line.name} style={{ flexGrow: line.value }} />
            ) : null,
          )}
          {total === 0 && <span className="empty-bar" />}
        </div>
        <dl className="budget-legend">
          {lines.map((line) => (
            <div key={line.name}>
              <dt>
                <i className={'dot ' + line.color} />
                {line.name}
              </dt>
              <dd>{money(line.value)}</dd>
            </div>
          ))}
        </dl>
        <div className="budget-footer">
          <span>
            {summary.daysLeft
              ? summary.daysLeft + (summary.daysLeft === 1 ? ' day remaining' : ' days remaining')
              : 'Cycle ended'}{' '}
            <span aria-hidden="true">·</span> Through {dateLabel(plan.endDate)}
          </span>
        </div>
      </div>
    </section>
  );
}
function SectionHeader({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="section-heading">
      <h2>{title}</h2>
      <a href={href} className="small-link">
        {link} <ArrowRight size={15} />
      </a>
    </div>
  );
}
export default function Today({ onPlan, onExpense }: { onPlan: () => void; onExpense: () => void }) {
  const { state } = useWorkspace();
  const { summary, basket } = state;
  const upcoming = state.outings
    .filter((o) => o.status === 'planned')
    .sort((a, b) => a.date.localeCompare(b.date));
  const costs = [...state.expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const best = basket.comparisons.find((c) => c.storeId === basket.lowestStoreIds[0]);
  const pantry = state.pantry.filter((item) => item.quantityG > 0);
  return (
    <>
      <div className="page-intro">
        <div>
          <div className="kicker date-kicker">
            {dateLabel(state.today, { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          <h1>
            Your <em>daybook</em>
            <span className="heading-dot">.</span>
          </h1>
        </div>
        <button className="button primary" onClick={onExpense}>
          <Plus size={17} />
          Add expense
        </button>
      </div>
      <BudgetOverview onPlan={onPlan} />
      <div className="daybook-grid">
        <section className="journal-section">
          <SectionHeader title="Coming up" href="#/outings" link="All outings" />
          {upcoming.length ? (
            <ul className="journal-list">
              {upcoming.slice(0, 3).map((o) => (
                <li key={o.id}>
                  <a href={'#/outings?outing=' + encodeURIComponent(o.id)} className="list-row link-row">
                    <span className="date-tile">
                      <small>{dateLabel(o.date, { month: 'short' })}</small>
                      <b>{dateLabel(o.date, { day: 'numeric' })}</b>
                    </span>
                    <span className="row-body">
                      <strong>{o.title}</strong>
                      {o.venue && (
                        <small>
                          <MapPin size={12} aria-hidden="true" />
                          {o.venue}
                        </small>
                      )}
                    </span>
                    <span className="row-value">
                      {money(o.foodPaise + o.travelPaise)}
                      <small>Set aside</small>
                    </span>
                    <ChevronRight className="row-chevron" size={15} />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <div className="home-empty">
              <p>No outings planned yet.</p>
              <a href="#/outings?new=1">
                Plan an outing <ArrowRight size={14} />
              </a>
            </div>
          )}
        </section>
        <section className="journal-section">
          <SectionHeader title="In your pantry" href="#/pantry" link="Open pantry" />
          {pantry.length ? (
            <ul className="journal-list">
              {pantry.slice(0, 3).map((item) => {
                const name = item.name.toLowerCase();
                const Icon = /dal|bean|pea|lentil/.test(name)
                  ? Sprout
                  : /curd|yog|milk|paneer/.test(name)
                    ? CookingPot
                    : Package;
                return (
                  <li className="list-row" key={item.id}>
                    <span className="row-icon">
                      <Icon size={18} />
                    </span>
                    <span className="row-body">
                      <strong>{item.name}</strong>
                      <small>{item.quantityG.toLocaleString('en-IN')} g on hand</small>
                    </span>
                    <span className="protein-tag">
                      {item.proteinPer100G === null
                        ? 'Label pending'
                        : Math.round((item.proteinPer100G * item.servingG) / 10) / 10 + ' g protein'}
                      <small>{item.proteinPer100G === null ? '' : 'per serving'}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="home-empty">
              <p>Your pantry is empty. Add a food to track what’s left.</p>
              <a href="#/pantry?new=1">
                Add a pantry item <ArrowRight size={14} />
              </a>
            </div>
          )}
        </section>
        <section className="journal-section">
          <SectionHeader title="Recent spending" href="#/activity" link="View activity" />
          {costs.length ? (
            <ul className="journal-list">
              {costs.map((e) => (
                <ExpenseRow key={e.id} expense={e} />
              ))}
            </ul>
          ) : (
            <div className="home-empty">
              <p>No spending recorded yet.</p>
              <button className="text-button" onClick={onExpense}>
                Add an expense <Plus size={14} />
              </button>
            </div>
          )}
        </section>
        <section className="next-shop">
          <div className="section-heading">
            <h2>Your next shop</h2>
          </div>
          <p>
            {basket.cart
              ? basket.cart.current
                ? 'Your cart at ' + basket.cart.storeName + ' totals ' + money(basket.cart.totalPaise) + '.'
                : 'Your saved cart needs another look. Check quantities and current quotes.'
              : best?.totalPaise != null
                ? 'The lowest complete quote is ' +
                  money(best.totalPaise) +
                  ' for ' +
                  best.lines.length +
                  (best.lines.length === 1 ? ' item.' : ' items.')
                : 'Compare the cost of your list across stores, including pack sizes and fees.'}
          </p>
          <a className="small-link" href="#/basket">
            {basket.cart ? 'Review your cart' : 'Compare baskets'} <ArrowRight size={16} />
          </a>
        </section>
      </div>
      {summary.daysLeft === 0 && (
        <p className="cycle-note">
          <Footprints size={16} /> This plan has reached its end date.{' '}
          <button onClick={onPlan} className="text-button">
            Review your cycle
          </button>
        </p>
      )}
    </>
  );
}
