import { describe, expect, it } from 'vitest';
import { dueOccurrences, MAX_DUE, monthlyCost, nextOccurrence, occurrence } from '../../../src/domain/recurring';
import type { RecurringFrequency } from '../../../src/domain/types';

function rule(frequency: RecurringFrequency, startDate: string, extra: { endDate?: string | null; handledThrough?: string | null } = {}) {
  return { frequency, startDate, endDate: extra.endDate ?? null, handledThrough: extra.handledThrough ?? null };
}

describe('occurrence', () => {
  it('keeps the day of month, moving to the last day in shorter months and back again', () => {
    const r = rule('monthly', '2027-01-31');
    expect([0, 1, 2, 3, 4].map((n) => occurrence(r, n))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  });

  it('crosses years for monthly rules', () => {
    expect(occurrence(rule('monthly', '2026-11-18'), 2)).toBe('2027-01-18');
  });

  it('steps a week at a time, and a year at a time with 29 February', () => {
    expect(occurrence(rule('weekly', '2026-12-28'), 1)).toBe('2027-01-04');
    const leap = rule('yearly', '2028-02-29');
    expect([0, 1, 4].map((n) => occurrence(leap, n))).toEqual(['2028-02-29', '2029-02-28', '2032-02-29']);
  });
});

describe('dueOccurrences', () => {
  it('lists every missed day after what was handled, up to today', () => {
    const r = rule('monthly', '2026-10-18', { handledThrough: '2026-10-18' });
    expect(dueOccurrences(r, '2026-12-22')).toEqual(['2026-11-18', '2026-12-18']);
  });

  it('counts today, but not tomorrow', () => {
    expect(dueOccurrences(rule('monthly', '2026-12-22'), '2026-12-22')).toEqual(['2026-12-22']);
    expect(dueOccurrences(rule('monthly', '2026-12-23'), '2026-12-22')).toEqual([]);
  });

  it('stops at the end date', () => {
    const r = rule('weekly', '2026-12-01', { endDate: '2026-12-10' });
    expect(dueOccurrences(r, '2026-12-22')).toEqual(['2026-12-01', '2026-12-08']);
  });

  it('caps a long-forgotten weekly rule', () => {
    expect(dueOccurrences(rule('weekly', '2020-01-01'), '2026-12-22')).toHaveLength(MAX_DUE);
  });
});

describe('nextOccurrence', () => {
  it('is the first due day after today, or null once ended', () => {
    expect(nextOccurrence(rule('monthly', '2026-01-25'), '2026-12-22')).toBe('2026-12-25');
    expect(nextOccurrence(rule('monthly', '2026-01-25'), '2026-12-25')).toBe('2027-01-25');
    expect(nextOccurrence(rule('monthly', '2026-01-25', { endDate: '2026-12-01' }), '2026-12-22')).toBeNull();
  });
});

describe('monthlyCost', () => {
  it('turns weekly and yearly expenses into a month, ignoring income', () => {
    expect(
      monthlyCost([
        { type: 'expense', amountMinor: 150000, frequency: 'monthly' },
        { type: 'expense', amountMinor: 1200, frequency: 'weekly' },
        { type: 'expense', amountMinor: 120000, frequency: 'yearly' },
        { type: 'income', amountMinor: 650000, frequency: 'monthly' },
      ]),
    ).toBe(150000 + 5200 + 10000);
  });
});
