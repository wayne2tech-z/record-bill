import { IonContent, IonIcon, IonPage, IonSearchbar } from '@ionic/react';
import { add, chevronBack, chevronForward, funnelOutline, receiptOutline, searchOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { filterEntries, isFilterEmpty, type EntryFilter } from '../../domain/filter';
import { currencyDigits, formatMinor, formatMinorParts, sumMinor } from '../../domain/money';
import { indexById } from '../../domain/names';
import { entriesInMonth, groupByDay, monthTotals } from '../../domain/stats';
import { APP_TIME_ZONE, daysInMonth, localDateKey, localMonthKey, monthStartIso, shiftMonth, type MonthKey } from '../../domain/time';
import type { Entry } from '../../domain/types';
import { useAccounts, useCategories, useHasLiveEntries, useLedgerEntriesSince } from '../../shared/data';
import { EmptyState } from '../../shared/EmptyState';
import { monthLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { fitFigure } from '../../shared/fit';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { BackupReminder, BrowserBanner } from './Banners';
import { FilterSheet } from './FilterSheet';
import { Timeline } from './Timeline';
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
  const { ctx, personalLedger: ledger } = useServices();
  const categories = useCategories(ctx, ledger.id);
  const accounts = useAccounts(ctx, ledger.id);
  const accountsOn = useAccountsEnabled();
  // State, not a ref: the card modal needs the page element as a render-time prop.
  const [page, setPage] = useState<HTMLElement | null>(null);

  const today = localDateKey(ctx.now(), APP_TIME_ZONE);
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState<MonthKey>(currentMonth);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState<EntryFilter>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);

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
  const hasEntries = useHasLiveEntries(ctx, ledger.id) ?? false;
  const shown = searching
    ? ready ? filterEntries(all, filter) : []
    : entriesInMonth(all, shownMonth, APP_TIME_ZONE);
  const days = groupByDay(shown, APP_TIME_ZONE);
  const categoryById = indexById(categories ?? []);
  const accountById = indexById(accounts ?? []);
  const filterCount = activeFilterCount(filter);

  const actions = useEntryActions({
    page,
    toastAnchor: 'bill-add',
    onSaved: (saved, isNew) => {
      // 「刚记下」 marks new entries only; an edit is not a new record.
      if (isNew) setFreshId(saved.id);
      // Show the month the entry landed in, e.g. after back-dating to last month.
      if (!searching) setMonth(localMonthKey(saved.occurredAt, APP_TIME_ZONE));
    },
  });
  return (
    <IonPage ref={setPage}>
      <IonContent fullscreen>
        <header className="bill-top">
          <div className="bill-topbar">
            {searchOpen ? (
              <IonSearchbar
                className="bill-search"
                placeholder={accountsOn ? t.entries.searchPlaceholder : t.entries.searchPlaceholderNoAccounts}
                value={filter.query ?? ''}
                // No debounce: filtering is instant, and a delayed input event would re-apply
                // the query after 取消 cleared it.
                debounce={0}
                showCancelButton="always"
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
            ) : searching ? (
              // Search and filters look through every month, so the month switcher would mislead.
              <h1 className="bill-month bill-month-all" data-testid="month-label">
                {t.entries.allMonths}
              </h1>
            ) : (
              <div className="bill-monthnav">
                <button
                  type="button"
                  className="bill-iconbtn"
                  aria-label={t.entries.prevMonth}
                  onClick={() => {
                    setMonth((m) => shiftMonth(m, -1));
                  }}
                >
                  <IonIcon icon={chevronBack} aria-hidden="true" />
                </button>
                <h1 className="bill-month" data-testid="month-label">
                  {monthLabel(shownMonth)}
                </h1>
                <button
                  type="button"
                  className="bill-iconbtn"
                  aria-label={t.entries.nextMonth}
                  disabled={month >= currentMonth}
                  onClick={() => {
                    setMonth((m) => shiftMonth(m, 1));
                  }}
                >
                  <IonIcon icon={chevronForward} aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="bill-tools">
              {!searchOpen && (
                <button
                  type="button"
                  className="bill-iconbtn"
                  aria-label={t.entries.search}
                  onClick={() => {
                    setSearchOpen(true);
                  }}
                >
                  <IonIcon icon={searchOutline} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className={`bill-iconbtn${filterCount ? ' on' : ''}`}
                aria-label={filterCount ? t.entries.filterOn(filterCount) : t.entries.filter}
                onClick={() => {
                  setFilterOpen(true);
                }}
              >
                <IonIcon icon={funnelOutline} aria-hidden="true" />
                {filterCount > 0 && <span className="bill-badge num">{filterCount}</span>}
              </button>
            </div>
          </div>

          {searching ? (
            <SearchSummary shown={shown} currency={currency} onClear={() => {
              setFilter({});
              setSearchOpen(false);
            }} />
          ) : (
            <MonthSummary entries={all} month={shownMonth} today={today} currency={currency} />
          )}
        </header>

        {!searching && (
          <>
            <BrowserBanner />
            <BackupReminder hasEntries={hasEntries} />
          </>
        )}

        {days.length > 0 && (
          <Timeline
            days={days}
            today={today}
            currency={currency}
            accounts={accountById}
            categories={categoryById}
            freshId={freshId}
            showAccounts={accountsOn}
            onEdit={actions.openEdit}
            onDelete={actions.remove}
          />
        )}
        {ready && days.length === 0 && (
          searching ? (
            <EmptyState icon={searchOutline} title={t.entries.noResultsTitle} message={t.entries.noResultsMessage} />
          ) : shownMonth === currentMonth ? (
            <EmptyState icon={receiptOutline} title={t.entries.emptyTitle} message={t.entries.emptyMessage} />
          ) : (
            <EmptyState
              icon={receiptOutline}
              title={t.entries.emptyPastTitle(Number(shownMonth.slice(5, 7)))}
              message={t.entries.emptyPastMessage}
            />
          )
        )}

        <button
          type="button"
          slot="fixed"
          id="bill-add"
          className="bill-add"
          onClick={() => {
            actions.openNew();
          }}
        >
          <IonIcon icon={add} aria-hidden="true" />
          {t.entries.add}
        </button>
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

function MonthSummary({ entries, month, today, currency }: { entries: Entry[]; month: MonthKey; today: string; currency: string }) {
  const lastMonth = shiftMonth(month, -1);
  const totals = monthTotals(entries, month, APP_TIME_ZONE);
  const lastTotals = monthTotals(entries, lastMonth, APP_TIME_ZONE);
  const big = formatMinorParts(totals.expense, currency);
  const isCurrent = today.startsWith(month);
  const monthDays = daysInMonth(month);
  const dayOfMonth = isCurrent ? Number(today.slice(8, 10)) : monthDays;
  const lastMonthNumber = Number(lastMonth.slice(5, 7));
  const hasReference = lastTotals.expense > 0;
  const spentPercent = hasReference ? Math.round((totals.expense * 100) / lastTotals.expense) : 0;

  return (
    <>
      <div className="bill-biglabel">{isCurrent ? t.entries.spentThisMonth : `${String(Number(month.slice(5, 7)))} 月花了`}</div>
      <div className="bill-bigline" data-testid="month-spent" aria-label={`${t.entries.spentThisMonth} ${formatMinor(totals.expense, currency)}`}>
        <span className="bill-bigrm">{big.symbol}</span>
        <span className="bill-big num" style={fitFigure(big.number, 'min(calc(56 * var(--u)), 68px)', '100vw - 110px')}>
          {big.number}
        </span>
        <span className="bill-ref">
          {hasReference ? (
            <>
              <span>/ {t.entries.lastMonthTotal(lastMonthNumber)}</span>
              <span className="num">{formatMinor(lastTotals.expense, currency)}</span>
            </>
          ) : (
            <span>{t.entries.noLastMonth}</span>
          )}
        </span>
      </div>
      <div className="bill-prog" aria-hidden="true">
        {hasReference && <div className="bill-prog-fill" style={{ width: `${String(Math.min(100, spentPercent))}%` }} />}
        {isCurrent && <div className="bill-prog-tick" style={{ left: `${String((dayOfMonth / monthDays) * 100)}%` }} />}
      </div>
      <div className="bill-proglab">
        <span>{hasReference ? t.entries.spentShare(spentPercent, lastMonthNumber) : ''}</span>
        {isCurrent && (
          <span>
            <i className="bill-tickglyph" aria-hidden="true" />
            {t.entries.daysElapsed(dayOfMonth, monthDays)}
          </span>
        )}
      </div>
      <div className="bill-inout">
        <div>
          <span className="bill-lab">{t.entries.income}</span>
          <span className="bill-v num mint">{formatMinor(totals.income, currency, { sign: 'always' })}</span>
        </div>
        <div>
          <span className="bill-lab">{t.entries.net}</span>
          <span className="bill-v num">{formatMinor(totals.net, currency)}</span>
        </div>
      </div>
    </>
  );
}

function SearchSummary({ shown, currency, onClear }: { shown: Entry[]; currency: string; onClear: () => void }) {
  const spent = sumMinor(shown.filter((e) => e.type === 'expense').map((e) => e.amountMinor));
  return (
    <div className="bill-results" data-testid="search-summary">
      <span className="bill-results-n">{t.entries.results(shown.length)}</span>
      {spent > 0 && (
        <span className="bill-lab">
          {t.entries.resultsSpent} <span className="num">{formatMinor(spent, currency)}</span>
        </span>
      )}
      <button type="button" className="bill-clear" onClick={onClear}>
        {t.entries.clearFilters}
      </button>
    </div>
  );
}
