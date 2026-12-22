import { currencyDigits, formatMinor, type Minor } from '../../domain/money';
import type { DayGroup } from '../../domain/stats';
import { addDays, daysInMonth, type DateKey, type MonthKey } from '../../domain/time';
import { dateLabel, weekdayLabel } from '../../shared/format';
import { t } from '../../shared/i18n';

interface MonthCalendarProps {
  month: MonthKey;
  today: DateKey;
  /** The month's entries grouped by day (any order). */
  days: readonly DayGroup[];
  currency: string;
  selected: DateKey | null;
  onSelect: (date: DateKey | null) => void;
}

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

/** "−1,500" in a day cell: whole units, so five figures still fit; the cell's label has the exact sum. */
function compact(minor: Minor, digits: number, sign: '−' | '+'): string {
  const whole = Math.max(1, Math.round(minor / 10 ** digits));
  return `${sign}${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

/**
 * Wide screens only: the month as a calendar (Monday first), each day with what was spent
 * and earned and an orange bar on a log scale, so a RM 1,500 rent day does not flatten
 * every coffee day. Tapping a day narrows the list beside it to that day.
 */
export function MonthCalendar({ month, today, days, currency, selected, onSelect }: MonthCalendarProps) {
  const digits = currencyDigits(currency);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const maxSpent = Math.max(0, ...days.map((d) => d.expense));
  const scale = Math.log10(1 + maxSpent / 10 ** digits);
  const monthNo = Number(month.slice(5, 7));
  const isCurrent = today.startsWith(month);
  const spentDays = days.filter((d) => d.expense > 0).length;

  const first: DateKey = `${month}-01`;
  const [y = 0, m = 1] = month.split('-').map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const count = daysInMonth(month);
  const cells = Math.ceil((lead + count) / 7) * 7;

  return (
    <section className="cal" aria-label={t.entries.calTitle(monthNo)}>
      <header className="cal-h">
        <h2>{t.entries.calTitle(monthNo)}</h2>
        <span>{t.entries.calHint}</span>
      </header>
      <div className="cal-wk" aria-hidden="true">
        {WEEK.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="cal-grid">
        {Array.from({ length: cells }, (_, i) => {
          const date = addDays(first, i - lead);
          const dayNo = Number(date.slice(8, 10));
          if (!date.startsWith(month)) {
            return (
              <span key={date} className="cal-d other" aria-hidden="true">
                <span className="cal-dn">{dayNo}</span>
              </span>
            );
          }
          if (date > today) {
            return (
              <span key={date} className="cal-d future" aria-hidden="true">
                <span className="cal-dn">{dayNo}</span>
              </span>
            );
          }
          const day = byDate.get(date);
          const spent = day?.expense ?? 0;
          const earned = day?.income ?? 0;
          const ratio = spent > 0 && scale > 0 ? Math.log10(1 + spent / 10 ** digits) / scale : 0;
          const on = selected === date;
          const label = [
            `${dateLabel(date, today)} ${weekdayLabel(date)}`,
            spent > 0 ? `${t.entries.daySpent} ${formatMinor(spent, currency)}` : '',
            earned > 0 ? `${t.entries.dayIncome} ${formatMinor(earned, currency)}` : '',
          ]
            .filter(Boolean)
            .join('，');
          return (
            <button
              key={date}
              type="button"
              className={`cal-d${on ? ' sel' : ''}${date === today ? ' today' : ''}`}
              aria-pressed={on}
              aria-label={label}
              data-testid="cal-day"
              onClick={() => {
                onSelect(on ? null : date);
              }}
            >
              <span className="cal-dn">{date === today ? t.entries.today : dayNo}</span>
              {spent > 0 && <span className="cal-out num">{compact(spent, digits, '−')}</span>}
              {earned > 0 && <span className="cal-in num">{compact(earned, digits, '+')}</span>}
              {ratio > 0 && <span className="cal-bar" style={{ width: `calc((100% - 16px) * ${ratio.toFixed(3)})` }} />}
            </button>
          );
        })}
      </div>
      <footer className="cal-legend">
        <span>
          <i aria-hidden="true" />
          {t.entries.calLegend}
        </span>
        <span className="num">{t.entries.calDays(isCurrent ? null : monthNo, spentDays)}</span>
      </footer>
    </section>
  );
}
