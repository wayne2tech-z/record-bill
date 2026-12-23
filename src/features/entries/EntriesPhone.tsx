import { IonIcon } from '@ionic/react';
import { searchOutline } from 'ionicons/icons';
import { calendarFacts } from '../../domain/calendar';
import { formatMinor, formatMinorParts, type Minor } from '../../domain/money';
import { APP_TIME_ZONE, localDateKey, type MonthKey } from '../../domain/time';
import type { Entry } from '../../domain/types';
import { fitFigure } from '../../shared/fit';
import { formatRoughly } from '../../shared/format';
import { t } from '../../shared/i18n';
import { BudgetRing } from '../budgets/BudgetRing';
import { Banners, DueSection, EntriesList, EntriesSearchbar, FilterButton, MonthNav, SearchSummary } from './EntriesParts';
import { spendingFacts } from './spendingFacts';
import type { EntriesView } from './useEntriesView';

/** The iPhone: the month's summary, then the list. */
export function EntriesPhone({ view }: { view: EntriesView }) {
  const { searching, searchOpen, setSearchOpen, all, shownMonth, today, currency, budget, days, firstEntryAt, openBudget } = view;
  return (
    <>
      <header className="entries-top">
        <div className="entries-topbar">
          {searchOpen ? <EntriesSearchbar view={view} /> : <MonthNav view={view} />}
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
            <FilterButton view={view} />
          </div>
        </div>

        {searching ? (
          <SearchSummary view={view} />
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
      <DueSection view={view} />
      <Banners view={view} />
      <EntriesList view={view} />
    </>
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
