import { currencyDigits, formatMinor, formatMinorParts, type Minor } from '../domain/money';
import { addDays, type DateKey, type TimeOfDay } from '../domain/time';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function parts(date: DateKey): { y: number; m: number; d: number } {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return { y, m, d };
}

/** 周一 … 周日 for a calendar date (no time zone: the date is already a UTC+8 day). */
export function weekdayLabel(date: DateKey): string {
  const { y, m, d } = parts(date);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? '';
}

/** "12月21日", with the year only when it differs from `today`'s. */
export function dateLabel(date: DateKey, today: DateKey): string {
  const { y, m, d } = parts(date);
  const sameYear = y === parts(today).y;
  return sameYear ? `${String(m)}月${String(d)}日` : `${String(y)}年${String(m)}月${String(d)}日`;
}

/** "今天" / "昨天" / "12月19日". */
export function relativeDayLabel(date: DateKey, today: DateKey): string {
  if (date === today) return '今天';
  if (date === addDays(today, -1)) return '昨天';
  return dateLabel(date, today);
}

/** "今天 12:40" for the composer's time chip. */
export function whenLabel(date: DateKey, time: TimeOfDay, today: DateKey): string {
  return `${relativeDayLabel(date, today)} ${time}`;
}

/** "2026年12月" */
export function monthLabel(month: string): string {
  const [y = '', m = ''] = month.split('-');
  return `${y}年${String(Number(m))}月`;
}

/** 「约 RM 58」: a per-day guide reads better in whole units; under one unit it stays exact. */
export function formatRoughly(minor: Minor, currency: string): string {
  const scale = 10 ** currencyDigits(currency);
  if (minor < scale) return formatMinor(minor, currency);
  const { symbol } = formatMinorParts(minor, currency);
  return `${symbol}\u00a0${String(Math.floor(minor / scale)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}
