import { IonIcon, IonSearchbar } from '@ionic/react';
import { chevronBack, chevronForward, funnelOutline, receiptOutline, searchOutline } from 'ionicons/icons';
import type { EntryFilter } from '../../domain/filter';
import { formatMinor, sumMinor } from '../../domain/money';
import { EmptyState } from '../../shared/EmptyState';
import { monthLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { DueCard } from '../recurring/DueCard';
import { presetFor } from '../recurring/dueRecurring';
import { BackupReminder, BrowserBanner } from './Banners';
import { EntryList } from './EntryList';
import type { EntriesView } from './useEntriesView';

/* The pieces of the 账单 page that both layouts draw. */

export function EntriesSearchbar({ view }: { view: EntriesView }) {
  const { wide, filter, setFilter, setSearchOpen, accountsOn } = view;
  return (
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
}

export function MonthNav({ view }: { view: EntriesView }) {
  const { wide, searching, shownMonth, month, currentMonth, changeMonth } = view;
  const monthNo = Number(shownMonth.slice(5, 7));
  return searching ? (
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
}

export function FilterButton({ view }: { view: EntriesView }) {
  const { filter, setFilterOpen } = view;
  const filterCount = activeFilterCount(filter);
  return (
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
}

function activeFilterCount(filter: EntryFilter): number {
  return (
    (filter.categoryIds?.length ? 1 : 0) +
    (filter.accountIds?.length ? 1 : 0) +
    ((filter.minAmount ?? null) !== null || (filter.maxAmount ?? null) !== null ? 1 : 0)
  );
}

export function SearchSummary({ view }: { view: EntriesView }) {
  const { shown, currency, setFilter, setSearchOpen } = view;
  const spent = sumMinor(shown.filter((e) => e.type === 'expense').map((e) => e.amountMinor));
  return (
    <div className="entries-results" data-testid="search-summary">
      <span className="entries-results-n">{t.entries.results(shown.length)}</span>
      {spent > 0 && (
        <span className="entries-lab">
          {t.entries.resultsSpent} <span className="num">{formatMinor(spent, currency)}</span>
        </span>
      )}
      <button
        type="button"
        className="entries-clear"
        onClick={() => {
          setFilter({});
          setSearchOpen(false);
        }}
      >
        {t.entries.clearFilters}
      </button>
    </div>
  );
}

export function DueSection({ view }: { view: EntriesView }) {
  const { searching, due, today, currency, categoryById, actions } = view;
  if (searching) return null;
  return (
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
}

export function Banners({ view }: { view: EntriesView }) {
  if (view.searching) return null;
  return (
    <>
      <BrowserBanner />
      <BackupReminder hasEntries={view.hasEntries} />
    </>
  );
}

export function EntriesList({ view }: { view: EntriesView }) {
  const {
    listDays,
    today,
    currency,
    accountById,
    categoryById,
    freshId,
    accountsOn,
    actions,
    ready,
    searching,
    day,
    shownMonth,
    currentMonth,
  } = view;
  const monthNo = Number(shownMonth.slice(5, 7));
  if (listDays.length > 0) {
    return (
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
    );
  }
  if (!ready) return null;
  if (searching) return <EmptyState icon={searchOutline} title={t.entries.noResultsTitle} message={t.entries.noResultsMessage} />;
  if (day) return <EmptyState icon={receiptOutline} title={t.entries.emptyDay} message={t.entries.emptyDayMessage} />;
  if (shownMonth === currentMonth) {
    return <EmptyState icon={receiptOutline} title={t.entries.emptyTitle} message={t.entries.emptyMessage} />;
  }
  return <EmptyState icon={receiptOutline} title={t.entries.emptyPastTitle(monthNo)} message={t.entries.emptyPastMessage} />;
}
