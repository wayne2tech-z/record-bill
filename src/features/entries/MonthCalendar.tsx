import { monthCells } from '../../domain/calendar';
import { currencyDigits } from '../../domain/money';
import type { DayGroup } from '../../domain/stats';
import type { DateKey, MonthKey } from '../../domain/time';
import { t } from '../../shared/i18n';
import { compactAmount, dayCellLabel, WEEK } from './calendarText';

interface MonthCalendarProps {
  month: MonthKey;
  today: DateKey;
  /** The month's entries grouped by day (any order). */
  days: readonly DayGroup[];
  currency: string;
  selected: DateKey | null;
  onSelect: (date: DateKey | null) => void;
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

  return (
    <section className="monthcal" aria-label={t.entries.calTitle(monthNo)}>
      <header className="monthcal-h">
        <h2>{t.entries.calTitle(monthNo)}</h2>
        <span>{t.entries.calHint}</span>
      </header>
      <div className="monthcal-wk" aria-hidden="true">
        {WEEK.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="monthcal-grid">
        {monthCells(month).map((date) => {
          const dayNo = Number(date.slice(8, 10));
          if (!date.startsWith(month)) {
            return (
              <span key={date} className="monthcal-d other" aria-hidden="true">
                <span className="monthcal-dn">{dayNo}</span>
              </span>
            );
          }
          if (date > today) {
            return (
              <span key={date} className="monthcal-d future" aria-hidden="true">
                <span className="monthcal-dn">{dayNo}</span>
              </span>
            );
          }
          const day = byDate.get(date);
          const spent = day?.expense ?? 0;
          const earned = day?.income ?? 0;
          const ratio = spent > 0 && scale > 0 ? Math.log10(1 + spent / 10 ** digits) / scale : 0;
          const on = selected === date;
          return (
            <button
              key={date}
              type="button"
              className={`monthcal-d${on ? ' sel' : ''}${date === today ? ' today' : ''}`}
              aria-pressed={on}
              aria-label={dayCellLabel(date, today, day, currency)}
              data-testid="cal-day"
              onClick={() => {
                onSelect(on ? null : date);
              }}
            >
              <span className="monthcal-dn">{date === today ? t.entries.today : dayNo}</span>
              {spent > 0 && <span className="monthcal-out num">{`−${compactAmount(spent, currency)}`}</span>}
              {earned > 0 && <span className="monthcal-in num">{`+${compactAmount(earned, currency)}`}</span>}
              {ratio > 0 && <span className="monthcal-bar" style={{ width: `calc((100% - 16px) * ${ratio.toFixed(3)})` }} />}
            </button>
          );
        })}
      </div>
      <footer className="monthcal-legend">
        <span>
          <i aria-hidden="true" />
          {t.entries.calLegend}
        </span>
        <span className="num">{t.entries.calDays(isCurrent ? null : monthNo, spentDays)}</span>
      </footer>
    </section>
  );
}
