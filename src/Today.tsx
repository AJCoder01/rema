import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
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
  Sun,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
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
      <span className={'row-icon category-' + expense.category}>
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
export function BudgetCard({ onPlan }: { onPlan: () => void }) {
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
    <section className="budget-panel panel" aria-label="Cycle budget">
      <div className="budget-top">
        <div className="inline-title">
          <Wallet size={18} />
          <h2>Cycle budget</h2>
        </div>
        <button className="icon-button quiet" onClick={onPlan} aria-label="View or edit plan figures">
          <ArrowUpRight size={18} />
        </button>
      </div>
      <div className="budget-label">{flexible >= 0 ? 'Flexible money left' : 'Gap to cover'}</div>
      <div className={'budget-number' + (flexible < 0 ? ' deficit' : '')}>{money(Math.abs(flexible))}</div>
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
        <CalendarDays size={14} />
        <span>
          {summary.daysLeft
            ? summary.daysLeft + (summary.daysLeft === 1 ? ' day remaining' : ' days remaining')
            : 'Cycle ended'}{' '}
          <span aria-hidden="true">·</span> Through {dateLabel(plan.endDate)}
        </span>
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
  const local = state.plan.locality;
  const pantry = state.pantry.filter((item) => item.quantityG > 0);
  return (
    <>
      <div className="page-intro">
        <div>
          <div className="kicker date-kicker">
            <Sun size={16} />
            {dateLabel(state.today, { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          <h1>
            Your daybook<span className="heading-dot">.</span>
          </h1>
          <p>
            {summary.daysLeft === 0
              ? 'Choose a new end date to continue planning.'
              : summary.shortfallPaise > 0
                ? 'Your plans need ' +
                  money(summary.shortfallPaise) +
                  ' more. You can revisit an outing or adjust what you set aside.'
                : 'After essentials and planned outings, you have about ' +
                  money(Math.floor(summary.availablePaise / summary.daysLeft)) +
                  ' a day through ' +
                  dateLabel(state.plan.endDate) +
                  '.'}
          </p>
        </div>
        <button className="button primary" onClick={onExpense}>
          <Plus size={17} />
          Add expense
        </button>
      </div>
      <div className="overview-grid">
        <section className="outing-hero">
          <img
            className="hero-photo"
            src="/images/bengaluru-dosa.webp"
            alt="Masala dosa, chutney and filter coffee at a Bengaluru café"
            width="1120"
            height="747"
            fetchPriority="high"
          />
          <div className="hero-text">
            <span className="hero-kicker">
              <Utensils size={15} /> Outing planner
            </span>
            <h2>
              Room for
              <br /> dinner out?
            </h2>
            <p>Check a place against your budget and see what’s left for the days ahead.</p>
            <a className="hero-button" href="#/outings?new=1">
              Check an outing <ArrowRight size={17} />
            </a>
          </div>
        </section>
        <BudgetCard onPlan={onPlan} />
      </div>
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
                      <small>
                        <MapPin size={12} />
                        {o.venue || local}
                      </small>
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
              <CalendarDays />
              <p>Your next outing can start with a spending check.</p>
              <a href="#/outings?new=1">
                Check an outing <ArrowRight size={14} />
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
                    <span
                      className={
                        'row-icon ' +
                        (Icon === Sprout ? 'pulse-icon' : Icon === CookingPot ? 'dairy-icon' : 'grain-icon')
                      }
                    >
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
              <CookingPot />
              <p>Add what you bought and Rema can work with it.</p>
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
              <Receipt />
              <p>Your recorded spending will appear here.</p>
              <button className="text-button" onClick={onExpense}>
                Add an expense <Plus size={14} />
              </button>
            </div>
          )}
        </section>
        <section className="next-shop">
          <ShoppingBasket size={24} />
          <h2>Your next shop</h2>
          <p>
            {basket.cart
              ? basket.cart.current
                ? 'Your cart at ' + basket.cart.storeName + ' totals ' + money(basket.cart.totalPaise) + '.'
                : 'Your saved cart needs another look. Check quantities and current quotes.'
              : best?.totalPaise != null
                ? 'The lowest complete ' +
                  (state.mode === 'demo' ? 'sample ' : '') +
                  'quote is ' +
                  money(best.totalPaise) +
                  ' for ' +
                  best.lines.length +
                  (best.lines.length === 1 ? ' item.' : ' items.')
                : 'Compare one whole shop, with pack sizes, stock and fees included.'}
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
