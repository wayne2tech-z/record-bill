import { IonIcon } from '@ionic/react';
import { pieChartOutline } from 'ionicons/icons';
import type { ReactNode } from 'react';
import { formatMinor, formatMinorParts, type Minor } from '../../domain/money';
import { entryTitle } from '../../domain/names';
import { APP_TIME_ZONE, localDateKey, type DateKey, type MonthKey } from '../../domain/time';
import type { Category, UUID } from '../../domain/types';
import type { YearReview } from '../../domain/year';
import { EmptyState } from '../../shared/EmptyState';
import { fitFigure } from '../../shared/fit';
import { dateLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { categoryIcon, categoryTone } from '../../shared/icons';
import { useWide } from '../../shared/useWide';
import { TrendBars } from './TrendBars';

interface YearViewProps {
  review: YearReview;
  year: number;
  today: DateKey;
  currency: string;
  categories: ReadonlyMap<UUID, Category>;
  /** Whether recurring bills were left out of 「最大的一笔」. */
  hasRecurring: boolean;
  onOpenMonth: (month: MonthKey) => void;
}

/** 统计 › 年: the year's totals, its twelve months, where it went, and four facts (tier1.html ⑥⑦). */
export function YearView({ review, year, today, currency, categories, hasRecurring, onOpenMonth }: YearViewProps) {
  const y = t.stats.year;
  const wide = useWide();
  if (review.daysRecorded === 0) return <EmptyState icon={pieChartOutline} title={y.emptyTitle} message={y.emptyMessage} />;

  const money = (minor: Minor) => formatMinor(minor, currency);
  const big = formatMinorParts(review.expense, currency);
  const average = review.monthlyAverage ?? 0;
  const versus = (expense: Minor) => (expense >= average ? y.more(money(expense - average)) : y.less(money(average - expense)));
  const { highest, lowest, biggest } = review;

  return (
    <div className="year" data-testid="year-review">
      <div className="year-col">
        <section className="year-card" data-testid="year-totals">
          <div className="year-lab">{y.total(year)}</div>
          <div className="year-bigline">
            <span className="year-rm">{big.symbol}</span>
            <span className="year-big num" style={fitFigure(big.number, 'min(calc(40 * var(--u)), 52px)', 'min(100vw, 520px) - 100px')}>
              {big.number}
            </span>
          </div>
          <dl className="year-split">
            <div>
              <dt>{t.stats.income}</dt>
              <dd className="num mint">{formatMinor(review.income, currency, { sign: 'always' })}</dd>
            </div>
            <div>
              <dt>{t.stats.net}</dt>
              <dd className="num">{money(review.net)}</dd>
            </div>
            <div>
              <dt>{y.average}</dt>
              <dd className="num">{money(average)}</dd>
            </div>
          </dl>
        </section>
        <section className="year-card">
          <Heading title={y.months} hint={y.monthsHint} />
          <TrendBars
            months={review.months}
            selected={null}
            currency={currency}
            label={`${y.label(year)} ${y.months}`}
            height={wide ? 170 : 96}
            showIncome={false}
            last={today.slice(0, 7)}
            onSelect={onOpenMonth}
          />
        </section>
      </div>
      <div className="year-col">
        {review.ranking.length > 0 && (
          <section className="year-card">
            <Heading title={y.where} />
            <ul className="year-rank">
              {review.ranking.map((row) => {
                const category = categories.get(row.categoryId);
                const icon = category?.icon ?? 'other';
                return (
                  <li key={row.categoryId} className="year-row" data-testid="year-rank-row">
                    <span className={`year-ic tone-${categoryTone(icon)}`} aria-hidden="true">
                      <IonIcon icon={categoryIcon(icon)} />
                    </span>
                    <span className="year-line">
                      <b>{category?.name ?? '未分类'}</b>
                      <span className="year-pct num">{(row.shareBp / 100).toFixed(1)}%</span>
                      <span className="year-amt num">{money(row.total)}</span>
                    </span>
                    <span className="year-bar" aria-hidden="true">
                      <span style={{ width: `${String(row.shareBp / 100)}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section className="year-card">
          <Heading title={y.facts} />
          <dl className="year-facts" data-testid="year-facts">
            {highest && <Fact name={y.highest} value={monthAmount(highest.month, money(highest.expense))} note={versus(highest.expense)} />}
            {lowest && <Fact name={y.lowest} value={monthAmount(lowest.month, money(lowest.expense))} note={versus(lowest.expense)} />}
            {biggest && (
              <Fact
                name={y.biggest}
                value={money(biggest.amountMinor)}
                note={[
                  `${dateLabel(localDateKey(biggest.occurredAt, APP_TIME_ZONE), `${String(year)}-01-01`)} ${entryTitle(biggest, categories)}`,
                  hasRecurring ? y.noRecurring : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            )}
            <Fact
              name={y.days}
              value={y.daysValue(review.daysRecorded)}
              note={y.daysOf(review.daysElapsed, today.startsWith(String(year)))}
            />
          </dl>
        </section>
      </div>
    </div>
  );
}

function monthAmount(month: MonthKey, amount: string): ReactNode {
  return (
    <>
      {`${String(Number(month.slice(5, 7)))}月 `}
      <span className="year-nowrap">{amount}</span>
    </>
  );
}

function Heading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="year-h">
      <h2>{title}</h2>
      {hint && <span>{hint}</span>}
    </div>
  );
}

function Fact({ name, value, note }: { name: string; value: ReactNode; note: string }) {
  return (
    <div className="year-fact">
      <dt>{name}</dt>
      <dd className="year-factv num">{value}</dd>
      <dd className="year-factn num">{note}</dd>
    </div>
  );
}
