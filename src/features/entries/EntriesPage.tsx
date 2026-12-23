import { IonContent, IonIcon, IonPage, IonSearchbar, useIonRouter } from '@ionic/react';
import { add, chevronBack, chevronForward, closeOutline, funnelOutline, receiptOutline, searchOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { useShownMonth, useToday } from '../../app/today';
import { budgetPace, budgetsForMonth } from '../../domain/budgets';
import { calendarFacts } from '../../domain/calendar';
import { filterEntries, isFilterEmpty, type EntryFilter } from '../../domain/filter';
import { currencyDigits, formatMinor, formatMinorParts, sumMinor, type Minor } from '../../domain/money';
import { indexById } from '../../domain/names';
import { entriesInMonth, groupByDay, monthTotals, type DayGroup } from '../../domain/stats';
import {
  APP_TIME_ZONE,
  daysInMonth,
  localDateKey,
  localMonthKey,
  monthStartIso,
  shiftMonth,
  type DateKey,
  type MonthKey,
} from '../../domain/time';
import type { Category, Entry, UUID } from '../../domain/types';
import { useAccounts, useBudgets, useCategories, useFirstEntryAt, useLedgerEntriesSince } from '../../shared/data';
import { EmptyState } from '../../shared/EmptyState';
import { dateLabel, formatRoughly, monthLabel, weekdayLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { fitFigure } from '../../shared/fit';
import { useWide } from '../../shared/useWide';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { BudgetBar } from '../budgets/BudgetBar';
import { BudgetRing } from '../budgets/BudgetRing';
import '../budgets/budgets.css';
import { DueCard } from '../recurring/DueCard';
import { presetFor, useDueRecurring } from '../recurring/dueRecurring';
import { BackupReminder, BrowserBanner } from './Banners';
import { FilterSheet } from './FilterSheet';
import { EntryList } from './EntryList';
import { MonthCalendar } from './MonthCalendar';
import { useNewEntry } from './NewEntry';
import { useEntryActions } from './useEntryActions';
import './entries.css';

function activeFilterCount(filter: EntryFilter): number {
  return (
    (filter.categoryIds?.length ? 1 : 0) +
    (filter.accountIds?.length ? 1 : 0) +
    ((filter.minAmount ?? null) !== null || (filter.maxAmount ?? null) !== null ? 1 : 0)
  );
}

export function EntriesPage() {
  const { ctx, ledger } = useServices();
  const categories = useCategories(ctx, ledger.id);
  const accounts = useAccounts(ctx, ledger.id);
  const accountsOn = useAccountsEnabled();
  const budgets = useBudgets(ctx, ledger.id);
  const router = useIonRouter();
  const wide = useWide();
  // State, not a ref: the card modal needs the page element as a render-time prop.
  const [page, setPage] = useState<HTMLElement | null>(null);

  const today = useToday();
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useShownMonth(today);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState<EntryFilter>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);
  // Wide screens: a day picked in the month calendar narrows the list to that day.
  const [pickedDay, setPickedDay] = useState<DateKey | null>(null);

  const currency = ledger.baseCurrency;
  const digits = currencyDigits(currency);
  const searching = searchOpen || !isFilterEmpty(filter);

  // Startup reads only this month and last (the summary compares the two). Older months and
  // search need everything; once asked for, keep everything loaded rather than re-reading.
  const needAll = searching || month < currentMonth;
  const [wantAll, setWantAll] = useState(false);
  if (needAll && !wantAll) setWantAll(true);
  const loaded = useLedgerEntriesSince(ctx, ledger.id, wantAll ? null : monthStartIso(shiftMonth(currentMonth, -1)));
  const ready = loaded !== undefined && (loaded.since === null || !needAll);
  // Until the older entries arrive, keep showing the month that is already loaded, so the
  // screen does not flash 「没有记账」 on the way to an earlier month.
  const [shownMonth, setShownMonth] = useState(month);
  if (ready && shownMonth !== month) setShownMonth(month);
  const all = loaded?.entries ?? [];
  const firstEntryAt = useFirstEntryAt(ctx, ledger.id) ?? null;
  const hasEntries = firstEntryAt !== null;
  const shown = searching ? (ready ? filterEntries(all, filter) : []) : entriesInMonth(all, shownMonth, APP_TIME_ZONE);
  const days = groupByDay(shown, APP_TIME_ZONE);
  const day = wide && !searching && pickedDay?.startsWith(shownMonth) ? pickedDay : null;
  const listDays = day ? days.filter((d) => d.date === day) : days;
  const categoryById = indexById(categories ?? []);
  const accountById = indexById(accounts ?? []);
  const filterCount = activeFilterCount(filter);
  const monthNo = Number(shownMonth.slice(5, 7));
  const budget = budgetsForMonth(budgets ?? [], ledger.id, shownMonth).total;
  const due = useDueRecurring();
  const openBudget = () => {
    router.push(`/entries/budget/${shownMonth}`);
  };

  const changeMonth = (delta: number) => {
    setMonth((m) => shiftMonth(m, delta));
    setPickedDay(null);
  };

  const showSaved = (saved: Entry, isNew: boolean) => {
    // 「刚记下」 marks new entries only; an edit is not a new record.
    if (isNew) setFreshId(saved.id);
    // Show the month the entry landed in, e.g. after back-dating to last month.
    if (!searching) setMonth(localMonthKey(saved.occurredAt, APP_TIME_ZONE));
  };
  const actions = useEntryActions({
    page,
    onSaved: showSaved,
  });
  // Added with the plus in the tab bar, here or on another tab.
  const { lastAdded } = useNewEntry();
  const [seenAdded, setSeenAdded] = useState<typeof lastAdded>(null);
  if (lastAdded && lastAdded !== seenAdded) {
    setSeenAdded(lastAdded);
    showSaved(lastAdded.entry, true);
  }

  const searchbar = (
    <IonSearchbar
      className="entries-search"
      placeholder={accountsOn ? t.entries.searchPlaceholder : t.entries.searchPlaceholderNoAccounts}
      value={filter.query ?? ''}
      // No debounce: filtering is instant, and a delayed input event would re-apply
      // the query after 取消 cleared it.
      debounce={0}
      // On a wide screen the field is always there, so there is nothing to cancel.
      showCancelButton={wide ? 'never' : 'always'}
      cancelButtonText={t.common.cancel}
      autocapitalize="off"
      onIonInput={(e) => {
        const query = e.detail.value ?? '';
        setFilter((f) => ({ ...f, query }));
      }}
      onIonCancel={() => {
        setSearchOpen(false);
        setFilter((f) => ({ ...f, query: '' }));
      }}
    />
  );

  const monthNav = searching ? (
    // Search and filters look through every month, so the month switcher would mislead.
    <h1 className="entries-month entries-month-all" data-testid="month-label">
      {t.entries.allMonths}
    </h1>
  ) : (
    <div className="entries-monthnav">
      {/* The phone names the month first: a leading 「‹」 reads as a back button. */}
      {!wide && (
        <h1 className="entries-month" data-testid="month-label">
          {t.entries.monthName(monthNo)}
          <small className="num">{shownMonth.slice(0, 4)}</small>
        </h1>
      )}
      <button
        type="button"
        className="entries-iconbtn"
        aria-label={t.entries.prevMonth}
        onClick={() => {
          changeMonth(-1);
        }}
      >
        <IonIcon icon={chevronBack} aria-hidden="true" />
      </button>
      {wide && (
        <h1 className="entries-month" data-testid="month-label">
          {monthLabel(shownMonth)}
        </h1>
      )}
      <button
        type="button"
        className="entries-iconbtn"
        aria-label={t.entries.nextMonth}
        disabled={month >= currentMonth}
        onClick={() => {
          changeMonth(1);
        }}
      >
        <IonIcon icon={chevronForward} aria-hidden="true" />
      </button>
    </div>
  );

  const filterButton = (
    <button
      type="button"
      className={`entries-iconbtn${filterCount ? ' on' : ''}`}
      aria-label={filterCount ? t.entries.filterOn(filterCount) : t.entries.filter}
      onClick={() => {
        setFilterOpen(true);
      }}
    >
      <IonIcon icon={funnelOutline} aria-hidden="true" />
      {filterCount > 0 && <span className="entries-badge num">{filterCount}</span>}
    </button>
  );

  const searchSummary = (
    <SearchSummary
      shown={shown}
      currency={currency}
      onClear={() => {
        setFilter({});
        setSearchOpen(false);
      }}
    />
  );

  const dueCard = !searching && (
    <DueCard
      due={due}
      today={today}
      currency={currency}
      categories={categoryById}
      onRecord={(item) => {
        actions.openNew(presetFor(item));
      }}
    />
  );

  const banners = !searching && (
    <>
      <BrowserBanner />
      <BackupReminder hasEntries={hasEntries} />
    </>
  );

  const list =
    listDays.length > 0 ? (
      <EntryList
        days={listDays}
        today={today}
        currency={currency}
        accounts={accountById}
        categories={categoryById}
        freshId={freshId}
        showAccounts={accountsOn}
        onEdit={actions.openEdit}
        onDelete={actions.remove}
      />
    ) : (
      ready &&
      (searching ? (
        <EmptyState icon={searchOutline} title={t.entries.noResultsTitle} message={t.entries.noResultsMessage} />
      ) : day ? (
        <EmptyState icon={receiptOutline} title={t.entries.emptyDay} message={t.entries.emptyDayMessage} />
      ) : shownMonth === currentMonth ? (
        <EmptyState icon={receiptOutline} title={t.entries.emptyTitle} message={t.entries.emptyMessage} />
      ) : (
        <EmptyState icon={receiptOutline} title={t.entries.emptyPastTitle(monthNo)} message={t.entries.emptyPastMessage} />
      ))
    );

  return (
    <IonPage ref={setPage}>
      <IonContent fullscreen className={wide ? 'desk-content' : 'list-page'}>
        {wide ? (
          <div className="desk">
            <header className="desk-top">
              <div className="desk-brand">
                <span className="desk-mark" aria-hidden="true" />
                {t.appName}
              </div>
              {monthNav}
              <div className="desk-tools">
                {searchbar}
                {filterButton}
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
            {banners}
            {searching ? (
              <div className="desk-results">{searchSummary}</div>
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
                {dueCard}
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
                  {list}
                </section>
              </div>
              {!searching && (
                <MonthCalendar month={shownMonth} today={today} days={days} currency={currency} selected={day} onSelect={setPickedDay} />
              )}
            </div>
          </div>
        ) : (
          <>
            <header className="entries-top">
              <div className="entries-topbar">
                {searchOpen ? searchbar : monthNav}
                <div className="entries-tools">
                  {!searchOpen && (
                    <button
                      type="button"
                      className="entries-iconbtn"
                      aria-label={t.entries.search}
                      onClick={() => {
                        setSearchOpen(true);
                      }}
                    >
                      <IonIcon icon={searchOutline} aria-hidden="true" />
                    </button>
                  )}
                  {filterButton}
                </div>
              </div>

              {searching ? (
                searchSummary
              ) : (
                <MonthSummary
                  entries={all}
                  month={shownMonth}
                  today={today}
                  currency={currency}
                  budget={budget}
                  // Worked out as on the 日历 page, so both show the same average.
                  spentPerDay={
                    calendarFacts(days, shownMonth, today, firstEntryAt === null ? null : localDateKey(firstEntryAt, APP_TIME_ZONE))
                      .spentPerDay ?? 0
                  }
                  onBudget={openBudget}
                />
              )}
            </header>
            {dueCard}
            {banners}
            {list}
          </>
        )}
      </IonContent>

      {actions.elements}

      <FilterSheet
        isOpen={filterOpen}
        filter={filter}
        categories={categories ?? []}
        accounts={accountsOn ? (accounts ?? []) : []}
        digits={digits}
        onApply={setFilter}
        onClose={() => {
          setFilterOpen(false);
        }}
      />
    </IonPage>
  );
}

function DaySummary({ day, currency }: { day: DayGroup | undefined; currency: string }) {
  return (
    <span className="desk-lright num">{t.entries.daySummary(day?.entries.length ?? 0, formatMinor(day?.expense ?? 0, currency))}</span>
  );
}

/** Spending against the budget, or last month without one: shared by the phone summary and the wide-screen card. */
function spendingFacts(entries: Entry[], month: MonthKey, today: string, budget: Minor | null) {
  const lastMonth = shiftMonth(month, -1);
  const totals = monthTotals(entries, month, APP_TIME_ZONE);
  const lastTotals = monthTotals(entries, lastMonth, APP_TIME_ZONE);
  const isCurrent = today.startsWith(month);
  const monthDays = daysInMonth(month);
  const dayOfMonth = isCurrent ? Number(today.slice(8, 10)) : monthDays;
  const hasReference = budget !== null || lastTotals.expense > 0;
  return {
    budget,
    pace: budget !== null ? budgetPace(totals.expense, budget, month, today) : null,
    totals,
    lastTotals,
    isCurrent,
    monthDays,
    dayOfMonth,
    lastMonthNumber: Number(lastMonth.slice(5, 7)),
    hasReference,
    spentPercent:
      budget !== null
        ? Math.round((totals.expense * 100) / budget)
        : hasReference
          ? Math.round((totals.expense * 100) / lastTotals.expense)
          : 0,
  };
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

/** The phone's summary: what was spent with the budget ring beside it, then three figures in a row. */
function MonthSummary({
  entries,
  month,
  today,
  currency,
  budget,
  spentPerDay,
  onBudget,
}: {
  entries: Entry[];
  month: MonthKey;
  today: string;
  currency: string;
  budget: Minor | null;
  spentPerDay: Minor;
  onBudget: () => void;
}) {
  const { totals, lastTotals, pace, isCurrent, lastMonthNumber } = spendingFacts(entries, month, today, budget);
  const big = formatMinorParts(totals.expense, currency);
  const over = pace !== null && pace.left < 0;
  const under = pace
    ? over
      ? t.budget.overBy(formatMinor(-pace.left, currency))
      : pace.left === 0
        ? t.budget.exact
        : isCurrent
          ? t.budget.canSpend(formatMinor(pace.left, currency))
          : t.budget.leftAtEnd(formatMinor(pace.left, currency))
    : lastTotals.expense > 0
      ? `${t.entries.lastMonthTotal(lastMonthNumber)} ${formatMinor(lastTotals.expense, currency)}`
      : t.entries.noLastMonth;

  return (
    <div className="entries-card">
      <div className="entries-cardtop">
        <div className="entries-cardmain">
          <div className="entries-biglabel">{isCurrent ? t.entries.spentThisMonth : `${String(Number(month.slice(5, 7)))} 月花了`}</div>
          <div
            className="entries-bigline"
            data-testid="month-spent"
            aria-label={`${t.entries.spentThisMonth} ${formatMinor(totals.expense, currency)}`}
          >
            <span className="entries-bigrm">{big.symbol}</span>
            {/* Beside the ring: the page and card edges, the ring, the gap and 「RM」 take about 200px. */}
            <span className="entries-big num" style={fitFigure(big.number, 'min(calc(46 * var(--u)), 56px)', '100vw - 200px')}>
              {big.number}
            </span>
          </div>
          <div className={`entries-under num${over ? ' budget-over' : ''}`} data-testid={pace ? 'budget-line' : undefined}>
            {under}
          </div>
        </div>
        {pace ? (
          <button type="button" className="entries-ringbtn" aria-label={t.budget.open(pace.percent)} onClick={onBudget}>
            <BudgetRing percent={pace.percent} tick={null} />
          </button>
        ) : (
          <button type="button" className="entries-setbudget" onClick={onBudget}>
            {t.budget.linkNone}
          </button>
        )}
      </div>
      <div className="entries-facts">
        <Fact label={t.entries.income} value={formatMinor(totals.income, currency, { sign: 'always' })} tone="mint" />
        <Fact label={t.entries.net} value={formatMinor(totals.net, currency)} />
        {pace && pace.spendablePerDay !== null ? (
          <Fact label={t.budget.spendablePerDayLabel} value={t.entries.roughly(formatRoughly(pace.spendablePerDay, currency))} />
        ) : budget !== null ? (
          <Fact label={t.budget.of} value={formatMinor(budget, currency)} />
        ) : (
          <Fact
            label={t.entries.spentPerDay}
            value={spentPerDay > 0 ? t.entries.roughly(formatRoughly(spentPerDay, currency)) : formatMinor(0, currency)}
          />
        )}
      </div>
    </div>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <span className="entries-lab">{label}</span>
      <span className={`entries-v num${tone ? ` ${tone}` : ''}`}>{value}</span>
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

function SearchSummary({ shown, currency, onClear }: { shown: Entry[]; currency: string; onClear: () => void }) {
  const spent = sumMinor(shown.filter((e) => e.type === 'expense').map((e) => e.amountMinor));
  return (
    <div className="entries-results" data-testid="search-summary">
      <span className="entries-results-n">{t.entries.results(shown.length)}</span>
      {spent > 0 && (
        <span className="entries-lab">
          {t.entries.resultsSpent} <span className="num">{formatMinor(spent, currency)}</span>
        </span>
      )}
      <button type="button" className="entries-clear" onClick={onClear}>
        {t.entries.clearFilters}
      </button>
    </div>
  );
}
