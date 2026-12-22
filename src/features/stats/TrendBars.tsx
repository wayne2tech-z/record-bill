import { formatMinor } from '../../domain/money';
import type { MonthTotals } from '../../domain/stats';
import type { MonthKey } from '../../domain/time';
import { t } from '../../shared/i18n';
import { barHeight } from './chartMath';

const CHART_HEIGHT = 120;

interface TrendBarsProps {
  months: MonthTotals[];
  selected: MonthKey;
  currency: string;
  onSelect: (month: MonthKey) => void;
}

function monthNumber(month: MonthKey): number {
  return Number(month.slice(5, 7));
}

/** Compact "3,980" under each bar; the full amount is in the hidden table and the aria labels. */
function shortAmount(minor: number): string {
  // Whole ringgit, rounded half up, computed exactly (no float division of money).
  const whole = (BigInt(minor) + 50n) / 100n;
  return new Intl.NumberFormat('en-US').format(whole);
}

/**
 * Six months of spending as orange capsules. Income is a thin mint tick at its
 * height, not a second capsule: spending is the subject, income the reference line.
 */
export function TrendBars({ months, selected, currency, onSelect }: TrendBarsProps) {
  const max = Math.max(0, ...months.flatMap((m) => [m.expense, m.income]));
  return (
    <div className="trend">
      <div className="trend-cols" aria-label={t.stats.trendLabel} role="group">
        {months.map((m) => {
          const on = m.month === selected;
          const spentHeight = barHeight(m.expense, max, CHART_HEIGHT);
          const incomeHeight = barHeight(m.income, max, CHART_HEIGHT);
          return (
            <button
              key={m.month}
              type="button"
              className={`trend-col${on ? ' on' : ''}`}
              aria-pressed={on}
              aria-label={`${String(monthNumber(m.month))}月 支出 ${formatMinor(m.expense, currency)}，收入 ${formatMinor(m.income, currency)}`}
              onClick={() => {
                onSelect(m.month);
              }}
            >
              <span className="trend-plot" style={{ height: CHART_HEIGHT }}>
                {incomeHeight > 0 && <span className="trend-income" style={{ bottom: incomeHeight }} />}
                <span className="trend-bar" style={{ height: spentHeight }} />
              </span>
              <span className="trend-month">{monthNumber(m.month)}月</span>
              <span className="trend-value num">{m.expense > 0 ? shortAmount(m.expense) : ''}</span>
            </button>
          );
        })}
      </div>
      <table className="sr-only">
        <caption>{t.stats.trendLabel}</caption>
        <thead>
          <tr>
            <th scope="col">月份</th>
            <th scope="col">{t.stats.legendSpent}</th>
            <th scope="col">{t.stats.legendIncome}</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}>
              <th scope="row">{monthNumber(m.month)}月</th>
              <td>{formatMinor(m.expense, currency)}</td>
              <td>{formatMinor(m.income, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
