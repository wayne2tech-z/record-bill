import { describe, expect, it } from 'vitest';
import { calendarFacts, monthCells, spendLevels } from '../../../src/domain/calendar';
import { groupByDay } from '../../../src/domain/stats';
import { DECEMBER, entry, TZ } from './fixtures';

const days = groupByDay(DECEMBER, TZ);

describe('monthCells', () => {
  it('fills whole weeks, Monday first', () => {
    const december = monthCells('2026-12'); // the 1st is a Tuesday
    expect(december).toHaveLength(35);
    expect(december[0]).toBe('2026-11-30');
    expect(december.at(-1)).toBe('2027-01-03');
  });

  it('adds no extra week when the month fits exactly', () => {
    expect(monthCells('2027-02')).toHaveLength(28); // Monday the 1st to Sunday the 28th
    expect(monthCells('2026-08')).toHaveLength(42); // Saturday the 1st needs six weeks
  });
});

describe('spendLevels', () => {
  it('shades against the usual day, so one rent day does not flatten the rest', () => {
    const levels = spendLevels(days);
    expect(levels.get('2026-12-01')).toBe(3);
    expect(levels.get('2026-12-10')).toBe(3);
    expect(levels.get('2026-12-21')).toBe(1);
  });

  it('is 0 for a day with only income, and 1 when every day is alike', () => {
    expect(spendLevels(days).get('2026-12-12')).toBe(0);
    const alike = groupByDay(
      [
        entry('expense', 500, '2026-12-01 09:00', { category: 'dining' }),
        entry('expense', 500, '2026-12-02 09:00', { category: 'dining' }),
      ],
      TZ,
    );
    expect([...spendLevels(alike).values()]).toEqual([1, 1]);
  });
});

describe('calendarFacts', () => {
  it('averages over the days so far and names the heaviest one', () => {
    expect(calendarFacts(days, '2026-12', '2026-12-21', '2026-12-01')).toEqual({ spentPerDay: 16251, topDay: '2026-12-01', emptyDays: 9 });
  });

  it('does not count today as forgotten while it is still empty', () => {
    expect(calendarFacts(days, '2026-12', '2026-12-22', '2026-12-01').emptyDays).toBe(9);
    expect(calendarFacts(days, '2026-12', '2026-12-23', '2026-12-01').emptyDays).toBe(10);
  });

  it('starts counting at the first entry ever', () => {
    const late = groupByDay([entry('expense', 1000, '2026-12-19 09:00', { category: 'dining' })], TZ);
    expect(calendarFacts(late, '2026-12', '2026-12-20', '2026-12-19')).toEqual({ spentPerDay: 500, topDay: '2026-12-19', emptyDays: 0 });
  });

  it('has nothing to say before any entry exists, or for a month before the first', () => {
    const none = { spentPerDay: null, topDay: null, emptyDays: 0 };
    expect(calendarFacts([], '2026-12', '2026-12-21', null)).toEqual(none);
    expect(calendarFacts([], '2026-11', '2026-12-21', '2026-12-01')).toEqual(none);
  });
});
