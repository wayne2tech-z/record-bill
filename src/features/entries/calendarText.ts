import { currencyDigits, formatMinor, type Minor } from '../../domain/money';
import type { DayGroup } from '../../domain/stats';
import type { DateKey } from '../../domain/time';
import { dateLabel, weekdayLabel } from '../../shared/format';
import { t } from '../../shared/i18n';

/** Column heads, Monday first. */
export const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

/** "1,500" in a day cell: whole units, so five figures still fit; the cell's label has the exact sum. */
export function compactAmount(minor: Minor, currency: string): string {
  const whole = Math.max(1, Math.round(minor / 10 ** currencyDigits(currency)));
  return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** What VoiceOver reads for a day: 「12月20日 周日，支出 RM 168.90」. */
export function dayCellLabel(date: DateKey, today: DateKey, day: DayGroup | undefined, currency: string): string {
  const spent = day?.expense ?? 0;
  const earned = day?.income ?? 0;
  return [
    `${dateLabel(date, today)} ${weekdayLabel(date)}${date === today ? ` ${t.entries.today}` : ''}`,
    spent > 0 ? `${t.entries.daySpent} ${formatMinor(spent, currency)}` : '',
    earned > 0 ? `${t.entries.dayIncome} ${formatMinor(earned, currency)}` : '',
  ]
    .filter(Boolean)
    .join('，');
}
