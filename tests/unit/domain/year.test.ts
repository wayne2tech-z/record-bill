import { describe, expect, it } from 'vitest';
import { firstYear, yearReview } from '../../../src/domain/year';
import { categoryId, DECEMBER, entry, TZ } from './fixtures';

const TODAY = '2026-12-22';
const RENT = { name: '房租', categoryId: categoryId('housing') };
const october = entry('expense', 200000, '2026-10-05 10:00', { category: 'housing' });
const november = entry('expense', 100000, '2026-11-05 10:00', { category: 'dining' });
const lastYear = entry('expense', 999999, '2025-12-31 23:30', { category: 'dining' });
const ALL = [...DECEMBER, october, november, lastYear];

describe('yearReview', () => {
  const review = yearReview(ALL, [RENT], 2026, TODAY, TZ);

  it('adds up the year in UTC+8, without transfers, deleted entries or other years', () => {
    expect(review.expense).toBe(341265 + 300000);
    expect(review.income).toBe(680000);
    expect(review.net).toBe(680000 - 641265);
    expect(review.months).toHaveLength(12);
    expect(review.months[11]).toMatchObject({ month: '2026-12', expense: 341265 });
  });

  it('averages from the first recorded month, not from January', () => {
    expect(review.monthlyAverage).toBe(Math.round(641265 / 3));
  });

  it('never calls the unfinished month the cheapest', () => {
    expect(review.highest?.month).toBe('2026-12');
    expect(review.lowest?.month).toBe('2026-11');
    const quiet = [october, november, entry('expense', 100, '2026-12-02 10:00', { category: 'dining' })];
    expect(yearReview(quiet, [], 2026, TODAY, TZ).lowest?.month).toBe('2026-11');
  });

  it('leaves recurring bills out of the biggest expense', () => {
    // October's RM 2,000 is not named 房租, so it is not the recurring bill.
    expect(review.biggest?.id).toBe(october.id);
    expect(yearReview(DECEMBER, [], 2026, TODAY, TZ).biggest?.note).toBe('房租');
    expect(yearReview(DECEMBER, [RENT], 2026, TODAY, TZ).biggest?.amountMinor).toBe(62540);
  });

  it('counts days with a record against the days so far', () => {
    expect(review.daysElapsed).toBe(356);
    expect(yearReview(ALL, [], 2025, TODAY, TZ)).toMatchObject({ daysRecorded: 1, daysElapsed: 365 });
  });

  it('has nothing to compare with one month, and no average with none', () => {
    expect(yearReview(DECEMBER, [], 2026, TODAY, TZ)).toMatchObject({ highest: null, lowest: null });
    expect(yearReview([], [], 2026, TODAY, TZ)).toMatchObject({ monthlyAverage: null, biggest: null, expense: 0, daysRecorded: 0 });
  });
});

describe('firstYear', () => {
  it('finds the earliest year with an entry', () => {
    expect(firstYear(ALL, TZ)).toBe(2025);
    expect(firstYear([], TZ)).toBeNull();
  });
});
