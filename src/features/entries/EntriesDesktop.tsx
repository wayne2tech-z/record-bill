import { IonIcon } from '@ionic/react';
import { add, chevronForward, closeOutline } from 'ionicons/icons';
import { formatMinor, formatMinorParts, type Minor } from '../../domain/money';
import { entriesInMonth, type DayGroup } from '../../domain/stats';
import { APP_TIME_ZONE, type MonthKey } from '../../domain/time';
import type { Category, Entry, UUID } from '../../domain/types';
import { dateLabel, formatRoughly, weekdayLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { BudgetBar } from '../budgets/BudgetBar';
import { Banners, DueSection, EntriesList, EntriesSearchbar, FilterButton, MonthNav, SearchSummary } from './EntriesParts';
import { MonthCalendar } from './MonthCalendar';
import { spendingFacts } from './spendingFacts';
import type { EntriesView } from './useEntriesView';

/** A computer or landscape iPad: cards across the top, then the list beside the month calendar. */
export function EntriesDesktop({ view }: { view: EntriesView }) {
  const {
    searching,
    all,
    shownMonth,
    today,
    currency,
    categoryById,
    budget,
    openBudget,
    actions,
    day,
    setPickedDay,
    listDays,
    days,
    currentMonth,
  } = view;
  const monthNo = Number(shownMonth.slice(5, 7));
  return (
    <div className="desk">
      <header className="desk-top">
        <div className="desk-brand">
          <span className="desk-mark" aria-hidden="true" />
          {t.appName}
        </div>
        <MonthNav view={view} />
        <div className="desk-tools">
          <EntriesSearchbar view={view} />
          <FilterButton view={view} />
          <button
            type="button"
            className="desk-add"
            onClick={() => {
              actions.openNew();
            }}
          >
            <IonIcon icon={add} aria-hidden="true" />
            {t.entries.add}
          </button>
        </div>
      </header>
      <Banners view={view} />
      {searching ? (
        <div className="desk-results">
          <SearchSummary view={view} />
        </div>
      ) : (
        <MonthCards
          entries={all}
          month={shownMonth}
          today={today}
          currency={currency}
          categories={categoryById}
          budget={budget}
          onBudget={openBudget}
        />
      )}
      <div className={`desk-grid${searching ? ' solo' : ''}`}>
        {/* The due bills sit above the list, at its reading width. */}
        <div className="desk-left">
          <DueSection view={view} />
          <section className="desk-list">
            <div className="desk-lhead">
              {day ? (
                <>
                  <button
                    type="button"
                    className="desk-daychip"
                    aria-label={`${dateLabel(day, today)} ${weekdayLabel(day)}，${t.entries.backToMonth}`}
                    onClick={() => {
                      setPickedDay(null);
                    }}
                  >
                    {`${dateLabel(day, today)} ${weekdayLabel(day)}`}
                    <IonIcon icon={closeOutline} aria-hidden="true" />
                  </button>
                  <DaySummary day={listDays[0]} currency={currency} />
                </>
              ) : (
                <>
                  <h2>{searching ? t.entries.allMonths : t.entries.monthBills(shownMonth === currentMonth ? null : monthNo)}</h2>
                  <span className="desk-lright">{t.entries.newestFirst}</span>
                </>
              )}
            </div>
            <EntriesList view={view} />
          </section>
        </div>
        {!searching && (
          <MonthCalendar month={shownMonth} today={today} days={days} currency={currency} selected={day} onSelect={setPickedDay} />
        )}
      </div>
    </div>
  );
}

/** Wide screens: the same facts as MonthSummary, as three cards in a row. */
function MonthCards({
  entries,
  month,
  today,
  currency,
  categories,
  budget,
  onBudget,
}: {
  entries: Entry[];
  month: MonthKey;
  today: string;
  currency: string;
  categories: ReadonlyMap<UUID, Category>;
  budget: Minor | null;
  onBudget: () => void;
}) {
  const facts = spendingFacts(entries, month, today, budget);
  const { totals, lastTotals, isCurrent, hasReference, lastMonthNumber } = facts;
  const spent = formatMinorParts(totals.expense, currency);
  const earned = formatMinorParts(totals.income, currency, { sign: 'always' });
  const net = formatMinorParts(totals.net, currency);

  // 「工资、利息 2 笔」: the income categories by size, at most two names.
  const income = entriesInMonth(entries, month, APP_TIME_ZONE).filter((e) => e.type === 'income');
  const byCategory = new Map<string, number>();
  for (const e of income) {
    const name = (e.categoryId ? categories.get(e.categoryId)?.name : undefined) ?? '';
    if (name) byCategory.set(name, (byCategory.get(name) ?? 0) + e.amountMinor);
  }
  const names = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([name]) => name);

  return (
    <div className="desk-cards">
      <div className="desk-card wide">
        <div className="entries-labelrow">
          <div className="entries-lab">{isCurrent ? t.entries.spentThisMonth : `${String(Number(month.slice(5, 7)))} 月花了`}</div>
          <BudgetLink has={budget !== null} onClick={onBudget} />
        </div>
        <div
          className="desk-v"
          data-testid="month-spent"
          aria-label={`${t.entries.spentThisMonth} ${formatMinor(totals.expense, currency)}`}
        >
          <span className="desk-rm">{spent.symbol}</span>
          <span className="desk-n num">{spent.number}</span>
          {budget !== null && <span className="desk-of num">{`/ ${t.budget.of} ${formatMinor(budget, currency)}`}</span>}
        </div>
        <Progress facts={facts} />
        <div className="entries-proglab">
          <span className="num">
            {budget !== null
              ? t.budget.used(facts.spentPercent)
              : hasReference
                ? t.entries.spentShareOf(lastMonthNumber, formatMinor(lastTotals.expense, currency), facts.spentPercent)
                : t.entries.noLastMonth}
          </span>
          {isCurrent && <span>{t.entries.daysElapsed(facts.dayOfMonth, facts.monthDays)}</span>}
        </div>
        <BudgetLine facts={facts} currency={currency} />
      </div>
      <div className="desk-card">
        <div className="entries-lab">{t.entries.income}</div>
        <div className="desk-v mint">
          <span className="desk-rm">{`${earned.sign}${earned.symbol}`}</span>
          <span className="desk-n num">{earned.number}</span>
        </div>
        <div className="desk-sub">{income.length > 0 ? t.entries.incomeSub(names, income.length) : t.entries.noIncome}</div>
      </div>
      <div className="desk-card">
        <div className="entries-lab">{t.entries.net}</div>
        <div className="desk-v">
          <span className="desk-rm">{`${net.sign}${net.symbol}`}</span>
          <span className="desk-n num">{net.number}</span>
        </div>
        <div className="desk-sub">{t.entries.netSub}</div>
      </div>
    </div>
  );
}

function Progress({ facts }: { facts: ReturnType<typeof spendingFacts> }) {
  if (facts.budget !== null) {
    return <BudgetBar percent={facts.spentPercent} tick={facts.isCurrent ? facts.dayOfMonth / facts.monthDays : null} />;
  }
  return (
    <div className="entries-prog" aria-hidden="true">
      {facts.hasReference && <div className="entries-prog-fill" style={{ width: `${String(Math.min(100, facts.spentPercent))}%` }} />}
      {facts.isCurrent && <div className="entries-prog-tick" style={{ left: `${String((facts.dayOfMonth / facts.monthDays) * 100)}%` }} />}
    </div>
  );
}

/** 「还能花 RM 587.35，剩 10 天，每天约 RM 58」, or how far over. Null without a budget. */
function BudgetLine({ facts, currency }: { facts: ReturnType<typeof spendingFacts>; currency: string }) {
  const { pace } = facts;
  if (!pace) return null;
  const over = pace.left < 0;
  const text = over
    ? t.budget.over(formatMinor(-pace.left, currency))
    : pace.left === 0
      ? t.budget.exact
      : pace.spendablePerDay !== null
        ? t.budget.left(formatMinor(pace.left, currency), pace.daysLeft, formatRoughly(pace.spendablePerDay, currency))
        : t.budget.leftAtEnd(formatMinor(pace.left, currency));
  return (
    <div className={`entries-budgetline num${over ? ' budget-over' : ''}`} data-testid="budget-line">
      {text}
    </div>
  );
}

/** 「预算 ›」 beside the 本月已花 label: opens the budget page. */
function BudgetLink({ has, onClick }: { has: boolean; onClick: () => void }) {
  return (
    <button type="button" className="entries-budgetlink" onClick={onClick}>
      {has ? t.budget.link : t.budget.linkNone}
      <IonIcon icon={chevronForward} aria-hidden="true" />
    </button>
  );
}

function DaySummary({ day, currency }: { day: DayGroup | undefined; currency: string }) {
  return (
    <span className="desk-lright num">{t.entries.daySummary(day?.entries.length ?? 0, formatMinor(day?.expense ?? 0, currency))}</span>
  );
}
