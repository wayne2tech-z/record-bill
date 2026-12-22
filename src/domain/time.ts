import type { IsoDateTime } from './types';

/**
 * Calendar helpers. Entries store UTC instants; "which day / month" is decided in
 * the app's fixed time zone, UTC+8, NOT the phone's current zone. Product decision:
 * the ledger always follows Malaysia time, even when the phone is set elsewhere
 * (travel). 2026-12-20T16:30Z is 00:30 on the 21st.
 *
 * Functions still take the zone as a parameter so tests stay explicit; callers pass
 * APP_TIME_ZONE. Never use Date's local getters (getHours, getDate, ...) in src:
 * they follow the device zone. ESLint enforces this.
 */

/** UTC+8 all year (Malaysia has no daylight saving time). */
export const APP_TIME_ZONE = 'Asia/Kuala_Lumpur';
const APP_UTC_OFFSET = '+08:00';

/** "2026-12-21" */
export type DateKey = string;
/** "2026-12" */
export type MonthKey = string;
/** "12:15" (24-hour) */
export type TimeOfDay = string;

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

function dayFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = dayFormatters.get(timeZone);
  if (!formatter) {
    // en-CA formats as YYYY-MM-DD.
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    dayFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * Zones whose UTC offset has not changed since `since`: from then on, local time is plain
 * arithmetic, many times faster than Intl. That matters because every list, total and
 * chart asks for the day of every entry, so with years of entries Intl dominated startup.
 * Malaysia moved from UTC+7:30 to UTC+8 around the start of 1982 and has not changed since;
 * the fast path starts a year later to stay clear of the switch. Earlier instants, and any
 * other zone, still go through Intl.
 */
const FIXED_OFFSET_ZONES: Record<string, { offsetMs: number; since: number } | undefined> = {
  [APP_TIME_ZONE]: { offsetMs: 8 * 3600 * 1000, since: Date.parse('1983-01-01T00:00:00Z') },
};

/** The instant shifted so its UTC fields read as local time in `timeZone`, when that is exact. */
function shiftedToLocal(iso: IsoDateTime, timeZone: string): string | null {
  const zone = FIXED_OFFSET_ZONES[timeZone];
  if (!zone) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms) || ms < zone.since) return null;
  return new Date(ms + zone.offsetMs).toISOString(); // "YYYY-MM-DDTHH:mm:ss.sssZ", read as local time
}

export function localDateKey(iso: IsoDateTime, timeZone: string): DateKey {
  const shifted = shiftedToLocal(iso, timeZone);
  if (shifted !== null) return shifted.slice(0, 10);
  const parts = dayFormatter(timeZone).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function localMonthKey(iso: IsoDateTime, timeZone: string): MonthKey {
  return localDateKey(iso, timeZone).slice(0, 7);
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();

/** "12:15" in the given zone, 24-hour. */
export function localTimeOfDay(iso: IsoDateTime, timeZone: string): TimeOfDay {
  const shifted = shiftedToLocal(iso, timeZone);
  if (shifted !== null) return shifted.slice(11, 16);
  let formatter = timeFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    timeFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('hour')}:${get('minute')}`;
}

/**
 * The UTC instant for a wall-clock date and time in the app zone (UTC+8), e.g. what
 * the composer saves when the user picks "12月21日 12:15".
 */
export function appLocalToIso(date: DateKey, time: TimeOfDay): IsoDateTime {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    throw new RangeError(`bad local date/time ${date} ${time}`);
  }
  const instant = new Date(`${date}T${time}:00${APP_UTC_OFFSET}`);
  if (Number.isNaN(instant.getTime())) throw new RangeError(`bad local date/time ${date} ${time}`);
  return instant.toISOString();
}

/** addDays("2026-12-31", 1) -> "2027-01-01". Pure calendar arithmetic, no time zone involved. */
export function addDays(date: DateKey, days: number): DateKey {
  const [y, m, d] = date.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) throw new RangeError(`bad date key ${date}`);
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return shifted.toISOString().slice(0, 10);
}

export function monthOfDate(date: DateKey): MonthKey {
  return date.slice(0, 7);
}

/** shiftMonth("2026-12", 1) -> "2027-01"; works for any whole number of months. */
export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  const [y, m] = month.split('-').map(Number);
  if (y === undefined || m === undefined || !Number.isInteger(y) || !Number.isInteger(m)) {
    throw new RangeError(`bad month key ${month}`);
  }
  const index = y * 12 + (m - 1) + delta;
  const year = Math.floor(index / 12);
  const monthNumber = index - year * 12 + 1;
  return `${String(year).padStart(4, '0')}-${String(monthNumber).padStart(2, '0')}`;
}

/** The `count` months ending with `last`, oldest first. */
export function monthsEndingAt(last: MonthKey, count: number): MonthKey[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(last, i - count + 1));
}

export function daysInMonth(month: MonthKey): number {
  const [y, m] = month.split('-').map(Number);
  if (y === undefined || m === undefined) throw new RangeError(`bad month key ${month}`);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** The instant the month begins in the app zone: "2026-12" -> "2026-11-30T16:00:00.000Z". */
export function monthStartIso(month: MonthKey): IsoDateTime {
  return appLocalToIso(`${month}-01`, '00:00');
}
