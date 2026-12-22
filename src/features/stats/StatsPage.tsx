import { IonContent, IonIcon, IonItem, IonPage } from '@ionic/react';
import { chevronBack, chevronForward, pieChartOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { formatMinor } from '../../domain/money';
import { indexById } from '../../domain/names';
import { categoryRanking, entriesInMonth, monthlyTrend, monthTotals } from '../../domain/stats';
import { APP_TIME_ZONE, localDateKey, shiftMonth, type MonthKey } from '../../domain/time';
import { firstYear, yearReview } from '../../domain/year';
import { useCategories, useLedgerEntries, useRecurring } from '../../shared/data';
import { EmptyState } from '../../shared/EmptyState';
import { monthLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { categoryIcon } from '../../shared/icons';
import { ringSlices } from './chartMath';
import { Ring, sliceColor } from './Ring';
import { useWide } from '../../shared/useWide';
import { TrendBars } from './TrendBars';
import { YearView } from './YearView';
import './stats.css';

export function StatsPage() {
  const { ctx, personalLedger: ledger } = useServices();
  const entries = useLedgerEntries(ctx, ledger.id);
  const categories = useCategories(ctx, ledger.id);
  const today = localDateKey(ctx.now(), APP_TIME_ZONE);
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState<MonthKey>(currentMonth);
  const recurring = useRecurring(ctx, ledger.id);
  const wide = useWide();
  const [byYear, setByYear] = useState(false);
  const currentYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(currentYear);

  const currency = ledger.baseCurrency;
  const all = entries ?? [];
  const inMonth = entriesInMonth(all, month, APP_TIME_ZONE);
  const totals = monthTotals(all, month, APP_TIME_ZONE);
  const ranking = categoryRanking(inMonth, 'expense');
  const slices = ringSlices(ranking);
  // The six-month window stays put (ending this month) so a tapped bar does not jump away;
  // it only slides back when the arrows go further back than the window.
  const trendEnd = month <= shiftMonth(currentMonth, -6) ? month : currentMonth;
  const trend = monthlyTrend(all, trendEnd, 6, APP_TIME_ZONE);
  const categoryById = indexById(categories ?? []);
  const m = Number(month.slice(5, 7));
  const range = month === currentMonth ? t.stats.rangeSoFar(m, Number(today.slice(8, 10))) : t.stats.rangeFull(m);

  const seg = (
    <div className="st-seg" role="radiogroup" aria-label={t.stats.period}>
      {[false, true].map((value) => (
        <button
          key={String(value)}
          type="button"
          role="radio"
          aria-checked={byYear === value}
          onClick={() => {
            // The year view opens on the year of the month being looked at.
            if (value && !byYear) setYear(Number(month.slice(0, 4)));
            setByYear(value);
          }}
        >
          <span>{value ? t.stats.byYear : t.stats.byMonth}</span>
        </button>
      ))}
    </div>
  );

  if (byYear) {
    return (
      <IonPage>
        {/* desk-content: two columns, so not held to the reading width of the other pages. */}
        <IonContent fullscreen className={wide ? 'desk-content' : ''}>
          <div className="st-wide">
            <header className="st-top">
              <div className="st-topbar with-seg">
                {seg}
                <div className="st-nav">
                    <button
                      type="button"
                      className="st-iconbtn"
                      aria-label={t.stats.year.prev}
                      disabled={year <= (firstYear(all, APP_TIME_ZONE) ?? currentYear)}
                      onClick={() => {
                        setYear((x) => x - 1);
                      }}
                    >
                      <IonIcon icon={chevronBack} aria-hidden="true" />
                    </button>
                    <h1 className="st-month" data-testid="stats-year">
                      {t.stats.year.label(year)}
                    </h1>
                    <button
                      type="button"
                      className="st-iconbtn"
                      aria-label={t.stats.year.next}
                      disabled={year >= currentYear}
                      onClick={() => {
                        setYear((x) => x + 1);
                      }}
                    >
                      <IonIcon icon={chevronForward} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </header>
              {entries && categories && recurring && (
                <YearView
                  review={yearReview(all, recurring, year, today, APP_TIME_ZONE)}
                  year={year}
                  today={today}
                  currency={currency}
                  categories={categoryById}
                  hasRecurring={recurring.length > 0}
                  onOpenMonth={(m) => {
                    setMonth(m);
                    setByYear(false);
                  }}
                />
              )}
            </div>
          </IonContent>
        </IonPage>
      );
    }

    // Shade of each ranked category: the ring's colour for the top five, neutral for the grouped rest.
  // Rows grouped into the ring's 「其余」 get a mid grey: the ring's neutral is too close to the track.
  const rankColor = (rank: number) => {
      const slice = slices[Math.min(rank, slices.length - 1)];
      return slice && slice.categoryId !== null ? sliceColor(slice, slices.length) : 'var(--app-muted)';
    };

    return (
      <IonPage>
        <IonContent fullscreen>
          <header className="st-top">
            <div className="st-topbar with-seg">
              {seg}
              <div className="st-nav">
              <button
                type="button"
                className="st-iconbtn"
                aria-label={t.entries.prevMonth}
                onClick={() => {
                  setMonth((x) => shiftMonth(x, -1));
                }}
              >
                <IonIcon icon={chevronBack} aria-hidden="true" />
              </button>
              <h1 className="st-month" data-testid="stats-month">
                {monthLabel(month)}
              </h1>
              <button
                type="button"
                className="st-iconbtn"
                aria-label={t.entries.nextMonth}
                disabled={month >= currentMonth}
                onClick={() => {
                  setMonth((x) => shiftMonth(x, 1));
                }}
              >
                <IonIcon icon={chevronForward} aria-hidden="true" />
              </button>
            </div>
          </div>
          <p className="st-range">{range}</p>
        </header>

        <section className="st-summary">
          {totals.expense > 0 ? (
            <Ring
              slices={slices}
              total={totals.expense}
              currency={currency}
              centerLabel={`${String(m)}月${t.stats.spent}`}
              ariaLabel={t.stats.ringLabel(m)}
            />
          ) : (
            <div className="st-noring" aria-hidden="true" />
          )}
          <dl className="st-kv" data-testid="stats-totals">
            <div>
              <dt>{t.stats.income}</dt>
              <dd className="num mint">{formatMinor(totals.income, currency, { sign: 'always' })}</dd>
            </div>
            <div>
              <dt>{t.stats.spent}</dt>
              <dd className="num">{formatMinor(totals.expense, currency)}</dd>
            </div>
            <div>
              <dt>{t.stats.net}</dt>
              <dd className="num">{formatMinor(totals.net, currency)}</dd>
            </div>
          </dl>
        </section>

        {entries && totals.expense === 0 && (
          <EmptyState icon={pieChartOutline} title={t.stats.emptyTitle} message={t.stats.emptyMessage} />
        )}

        <section className="st-sec">
          <div className="st-sech">
            <h2 className="st-sect">{t.stats.trend}</h2>
            <span className="st-legend" aria-hidden="true">
              <i className="st-sw spent" />
              {t.stats.legendSpent}
              <i className="st-sw income" />
              {t.stats.legendIncome}
            </span>
          </div>
          <TrendBars months={trend} selected={month} currency={currency} label={t.stats.trendLabel} onSelect={setMonth} />
          <p className="st-hint">{t.stats.trendHint}</p>
        </section>

        {ranking.length > 0 && (
          <section className="st-sec">
            <div className="st-sech">
              <h2 className="st-sect">{t.stats.ranking}</h2>
            </div>
            <div className="st-rank" data-testid="ranking">
              {ranking.map((row, rank) => {
                const category = categoryById.get(row.categoryId);
                const percent = (row.shareBp / 100).toFixed(1);
                return (
                  <IonItem
                    key={row.categoryId}
                    routerLink={`/stats/category/${row.categoryId}/${month}`}
                    detail={false}
                    lines="none"
                    className="st-rank-item"
                    data-testid="ranking-row"
                  >
                    <div className="st-rank-row">
                      <IonIcon icon={categoryIcon(category?.icon ?? 'other')} className="st-rank-icon" aria-hidden="true" />
                      <span className="st-rank-name">{category?.name ?? '未分类'}</span>
                      <span className="st-rank-count">
                        {t.stats.count(row.count)}
                        <span className="st-rank-pct num">{percent}%</span>
                      </span>
                      <span className="st-rank-amt num">{formatMinor(row.total, currency)}</span>
                      <span className="st-rank-bar" aria-hidden="true">
                        <span style={{ width: `${String(row.shareBp / 100)}%`, background: rankColor(rank) }} />
                      </span>
                      <IonIcon icon={chevronForward} className="st-rank-chev" aria-hidden="true" />
                    </div>
                  </IonItem>
                );
              })}
            </div>
          </section>
        )}
      </IonContent>
    </IonPage>
  );
}
