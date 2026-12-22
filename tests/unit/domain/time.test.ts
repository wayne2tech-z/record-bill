import { afterEach, describe, expect, it } from 'vitest';
import { groupByDay, monthTotals } from '../../../src/domain/stats';
import {
  APP_TIME_ZONE,
  appLocalToIso,
  daysInMonth,
  localDateKey,
  localMonthKey,
  localTimeOfDay,
  monthsEndingAt,
  shiftMonth,
} from '../../../src/domain/time';
import { DECEMBER } from './fixtures';

describe('app time zone (UTC+8)', () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it('is a zone that is UTC+8 all year', () => {
    for (const iso of ['2026-01-15T00:00:00.000Z', '2026-07-15T00:00:00.000Z']) {
      expect(localTimeOfDay(iso, APP_TIME_ZONE)).toBe('08:00');
    }
  });

  it('converts a UTC+8 wall-clock time to the stored instant and back', () => {
    expect(appLocalToIso('2026-12-21', '12:15')).toBe('2026-12-21T04:15:00.000Z');
    expect(appLocalToIso('2026-12-21', '00:30')).toBe('2026-12-20T16:30:00.000Z');
    const iso = appLocalToIso('2027-01-01', '07:05');
    expect(localDateKey(iso, APP_TIME_ZONE)).toBe('2027-01-01');
    expect(localTimeOfDay(iso, APP_TIME_ZONE)).toBe('07:05');
    expect(() => appLocalToIso('2026-12-21', '7:05')).toThrow(RangeError);
    expect(() => appLocalToIso('21/12/2026', '07:05')).toThrow(RangeError);
  });

  it('gives the same days and totals whatever zone the phone is set to', () => {
    const results = ['Asia/Kuala_Lumpur', 'America/Los_Angeles', 'Europe/London', 'Pacific/Kiritimati'].map((tz) => {
      process.env.TZ = tz;
      return {
        days: groupByDay(DECEMBER, APP_TIME_ZONE).map((d) => [d.date, d.expense]),
        totals: monthTotals(DECEMBER, '2026-12', APP_TIME_ZONE),
        lunch: appLocalToIso('2026-12-21', '12:15'),
      };
    });
    for (const result of results.slice(1)) expect(result).toEqual(results[0]);
  });
});

describe('calendar helpers', () => {
  it('assigns days in the given time zone, not UTC', () => {
    // 00:30 on the 21st in Malaysia is still the 20th in UTC.
    expect(localDateKey('2026-12-20T16:30:00.000Z', 'Asia/Kuala_Lumpur')).toBe('2026-12-21');
    expect(localDateKey('2026-12-20T16:30:00.000Z', 'UTC')).toBe('2026-12-20');
    expect(localMonthKey('2026-11-30T16:00:00.000Z', 'Asia/Kuala_Lumpur')).toBe('2026-12');
  });

  it('shifts months across years both ways', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-12', -12)).toBe('2025-12');
    expect(shiftMonth('2026-03', -27)).toBe('2023-12');
    expect(() => shiftMonth('nope', 1)).toThrow(RangeError);
  });

  it('lists the last N months oldest first', () => {
    expect(monthsEndingAt('2026-12', 6)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(monthsEndingAt('2027-02', 3)).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  it('knows month lengths, including leap February', () => {
    expect(daysInMonth('2026-12')).toBe(31);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2028-02')).toBe(29);
  });
});

describe('fixed-offset fast path', () => {
  // The app zone skips Intl from 1982 on; it must agree with Intl to the minute.
  const viaIntlDay = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
  const viaIntlTime = new Intl.DateTimeFormat('en-GB', { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  it('agrees with Intl across decades, around local midnight and month ends', () => {
    const instants: string[] = [];
    for (let year = 1983; year <= 2060; year += 3) {
      for (const day of ['01-01', '02-28', '02-29', '06-30', '12-31']) {
        for (const hhmm of ['15:59', '16:00', '16:01', '23:59', '00:00', '07:30']) {
          const iso = `${String(year)}-${day}T${hhmm}:00.000Z`;
          if (!Number.isNaN(Date.parse(iso))) instants.push(new Date(iso).toISOString());
        }
      }
    }
    // Some pseudo-random instants too.
    for (let i = 0; i < 500; i++) instants.push(new Date(Date.UTC(1990, 0, 1) + i * 7_654_321_987).toISOString());
    for (const iso of instants) {
      expect(localDateKey(iso, APP_TIME_ZONE), iso).toBe(viaIntlDay.format(new Date(iso)));
      expect(localTimeOfDay(iso, APP_TIME_ZONE), iso).toBe(viaIntlTime.format(new Date(iso)));
    }
  });

  it('leaves instants before 1983 to Intl (Malaysia was UTC+7:30 until 1982)', () => {
    for (const iso of ['1981-12-31T16:15:00.000Z', '1981-12-31T16:45:00.000Z', '1982-06-30T23:59:00.000Z', '1975-03-01T00:00:00.000Z']) {
      expect(localDateKey(iso, APP_TIME_ZONE), iso).toBe(viaIntlDay.format(new Date(iso)));
      expect(localTimeOfDay(iso, APP_TIME_ZONE), iso).toBe(viaIntlTime.format(new Date(iso)));
    }
  });
});
