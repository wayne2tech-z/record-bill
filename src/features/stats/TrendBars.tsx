import { formatMinor } from '../../domain/money';
import type { MonthTotals } from '../../domain/stats';
import type { MonthKey } from '../../domain/time';
import { t } from '../../shared/i18n';
import { barHeight } from './chartMath';


interface TrendBarsProps {
  months: MonthTotals[];
  /** Null when no month is picked (the year view). */
  selected: MonthKey | null;
  currency: string;
  label: string;
  /** Height of one bar area; the year view on a phone stacks two rows of six. */
  height?: number;
  /** False: spending only, so the bars use the whole height. */
  showIncome?: boolean;
  /** Months after this one have not come yet and cannot be opened. */
  last?: MonthKey;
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
 * Months of spending as orange bars, six to a row (twelve on a wide screen). Income is a thin mint tick at its
 * height, not a second capsule: spending is the subject, income the reference line.
 */
export function TrendBars({ months, selected, currency, label, height = 120, showIncome = true, last, onSelect }: TrendBarsProps) {
  const max = Math.max(0, ...months.flatMap((m) => (showIncome ? [m.expense, m.income] : [m.expense])));
  return (
    <div className="trend">
      <div className="trend-cols" aria-label={label} role="group">
        {months.map((m) => {
          const on = m.month === selected;
          const spentHeight = barHeight(m.expense, max, height);
          const incomeHeight = showIncome ? barHeight(m.income, max, height) : 0;
          return (
            <button
              key={m.month}
              type="button"
              className={`trend-col${on ? ' on' : ''}`}
              aria-pressed={selected === null ? undefined : on}
              disabled={last !== undefined && m.month > last}
              aria-label={`${String(monthNumber(m.month))}月 支出 ${formatMinor(m.expense, currency)}，收入 ${formatMinor(m.income, currency)}`}
              onClick={() => {
                onSelect(m.month);
              }}
            >
              <span className="trend-plot" style={{ height }}>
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
        <caption>{label}</caption>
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
