import { IonIcon } from '@ionic/react';
import { chevronForward, searchOutline } from 'ionicons/icons';
import { calendarFacts } from '../../domain/calendar';
import { formatMinor, formatMinorParts, type Minor } from '../../domain/money';
import { APP_TIME_ZONE, localDateKey, type MonthKey } from '../../domain/time';
import type { Entry } from '../../domain/types';
import { fitFigure } from '../../shared/fit';
import { t } from '../../shared/i18n';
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

/** The phone's summary: what was spent, then three figures on one line (wrapping when long). */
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
  const { totals, pace, isCurrent } = spendingFacts(entries, month, today, budget);
  const big = formatMinorParts(totals.expense, currency);
  const over = pace !== null && pace.left < 0;

  return (
    <div className="entries-hero">
      <div className="entries-herotop">
        <span>{isCurrent ? t.entries.spentThisMonth : `${String(Number(month.slice(5, 7)))} 月花了`}</span>
        <button type="button" className="entries-herolink" aria-label={pace ? t.budget.open(pace.percent) : undefined} onClick={onBudget}>
          {pace ? t.budget.link : t.budget.linkNone}
          <IonIcon icon={chevronForward} aria-hidden="true" />
        </button>
      </div>
      <div
        className="entries-bigline"
        data-testid="month-spent"
        aria-label={`${t.entries.spentThisMonth} ${formatMinor(totals.expense, currency)}`}
      >
        <span className="entries-bigrm">{big.symbol}</span>
        {/* The page and card edges and 「RM」 take about 100px. */}
        <span className="entries-big num" style={fitFigure(big.number, 'min(calc(36 * var(--u)), 46px)', '100vw - 100px')}>
          {big.number}
        </span>
      </div>
      <div className="entries-facts">
        <Fact label={t.entries.income} value={plain(totals.income, currency)} />
        <Fact label={t.entries.net} value={plain(totals.net, currency)} />
        {pace ? (
          <Fact
            label={over ? t.budget.overLabel : t.budget.leftLabel}
            value={plain(Math.abs(pace.left), currency)}
            tone={over ? 'budget-over' : undefined}
            testId="budget-line"
          />
        ) : (
          <Fact label={t.entries.spentPerDay} value={wholeUnits(spentPerDay, currency)} />
        )}
      </div>
    </div>
  );
}

/** A figure without the currency symbol, which the big number above already names. */
function plain(minor: Minor, currency: string): string {
  const { sign, number } = formatMinorParts(minor, currency);
  return `${sign}${number}`;
}

/** An average is rough anyway: whole units only. */
function wholeUnits(minor: Minor, currency: string): string {
  return plain(minor, currency).replace(/\.\d+$/, '');
}

function Fact({ label, value, tone, testId }: { label: string; value: string; tone?: string; testId?: string }) {
  return (
    <div className={tone} data-testid={testId}>
      <span className="entries-lab">{label}</span>
      <span className="entries-v num">{value}</span>
    </div>
  );
}
