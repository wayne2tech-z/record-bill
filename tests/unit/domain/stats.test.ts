import { describe, expect, it } from 'vitest';
import {
  categoriesByRecentUse,
  categoryRanking,
  cumulativeSpend,
  groupByDay,
  monthlyTrend,
  monthTotals,
} from '../../../src/domain/stats';
import { CATEGORIES, categoryId, DECEMBER, entry, TZ } from './fixtures';

describe('month totals', () => {
  it('matches the spec: spent RM 3,412.65, earned RM 6,800.00', () => {
    expect(monthTotals(DECEMBER, '2026-12', TZ)).toEqual({ income: 680000, expense: 341265, net: 338735 });
  });

  it('leaves transfers out of income and expense', () => {
    const withoutTransfers = DECEMBER.filter((e) => e.type !== 'transfer');
    expect(monthTotals(withoutTransfers, '2026-12', TZ)).toEqual(monthTotals(DECEMBER, '2026-12', TZ));
  });

  it('is zero for an empty month', () => {
    expect(monthTotals(DECEMBER, '2026-11', TZ)).toEqual({ income: 0, expense: 0, net: 0 });
  });

  it('puts a just-after-midnight entry in the new month (local time)', () => {
    const newYear = entry('expense', 500, '2027-01-01 00:10', { category: 'dining' });
    expect(monthTotals([newYear], '2027-01', TZ).expense).toBe(500);
    expect(monthTotals([newYear], '2026-12', TZ).expense).toBe(0);
  });
});

describe('cumulativeSpend', () => {
  it('adds spending up day by day and ends on the month total', () => {
    const line = cumulativeSpend(DECEMBER, '2026-12', 31, TZ);
    expect(line).toHaveLength(31);
    expect(line[0]).toBe(150000); // rent on the 1st
    expect(line[1]).toBe(150000); // nothing on the 2nd: the line stays flat
    expect(line.at(-1)).toBe(monthTotals(DECEMBER, '2026-12', TZ).expense);
  });

  it('stops at the day asked for, and ignores income, transfers and deleted entries', () => {
    const list = [
      entry('expense', 500, '2026-12-01 10:00', { category: 'dining' }),
      entry('income', 9900, '2026-12-01 11:00', { category: 'salary' }),
      entry('expense', 700, '2026-12-03 23:59', { category: 'dining' }),
      entry('expense', 800, '2026-12-04 00:01', { category: 'dining' }),
      { ...entry('expense', 100, '2026-12-02 10:00', { category: 'dining' }), deletedAt: '2026-12-02T05:00:00.000Z' },
    ];
    expect(cumulativeSpend(list, '2026-12', 3, TZ)).toEqual([500, 500, 1200]);
  });

  it('is all zeros for an empty month', () => {
    expect(cumulativeSpend([], '2026-02', 3, TZ)).toEqual([0, 0, 0]);
  });
});

describe('groupByDay', () => {
  const days = groupByDay(DECEMBER, TZ);

  it('lists days newest first with the spec subtotals', () => {
    const recent = days.slice(0, 4).map((d) => [d.date, d.expense]);
    expect(recent).toEqual([
      ['2026-12-21', 2750],
      ['2026-12-20', 16890],
      ['2026-12-19', 10080],
      ['2026-12-18', 14190],
    ]);
  });

  it('orders entries within a day newest first and drops deleted ones', () => {
    const today = days[0];
    expect(today?.entries.map((e) => e.note)).toEqual(['午餐 椰浆饭', 'Grab 上班']);
  });

  it('keeps transfers in the list but out of the day totals', () => {
    const tenth = days.find((d) => d.date === '2026-12-10');
    expect(tenth?.entries.map((e) => e.type).sort()).toEqual(['expense', 'transfer']);
    expect(tenth?.expense).toBe(62540);
    expect(tenth?.income).toBe(0);
  });
});

describe('categoryRanking', () => {
  const ranking = categoryRanking(DECEMBER, 'expense');

  it('ranks December spending exactly as the spec', () => {
    const rows = ranking.map((r) => [CATEGORIES.find((c) => c.id === r.categoryId)?.name, r.total]);
    expect(rows).toEqual([
      ['住房', 150000],
      ['餐饮', 74230],
      ['买菜', 48620],
      ['交通', 16800],
      ['水电燃气', 14235],
      ['娱乐', 13600],
      ['通讯', 12900],
      ['购物', 10880],
    ]);
  });

  it('gives integer shares that add up to exactly 100%', () => {
    expect(ranking.reduce((sum, r) => sum + r.shareBp, 0)).toBe(10000);
    expect(ranking[0]?.shareBp).toBe(4395); // 1,500 / 3,412.65 = 43.95%
  });

  it('counts entries per category', () => {
    expect(ranking.find((r) => r.categoryId === categoryId('dining'))?.count).toBe(5);
  });

  it('ranks income separately', () => {
    expect(categoryRanking(DECEMBER, 'income').map((r) => [r.categoryId, r.total])).toEqual([
      [categoryId('salary'), 650000],
      [categoryId('investment'), 30000],
    ]);
  });

  it('handles equal thirds without losing a basis point', () => {
    const thirds = ['dining', 'transport', 'shopping'].map((c) =>
      entry('expense', 100, '2026-12-21 12:00', { category: c }),
    );
    const shares = categoryRanking(thirds, 'expense').map((r) => r.shareBp);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(shares.sort()).toEqual([3333, 3333, 3334]);
  });

  it('returns nothing when there is nothing', () => {
    expect(categoryRanking([], 'expense')).toEqual([]);
  });
});

describe('monthlyTrend', () => {
  it('returns six months oldest first with zero months filled in', () => {
    const november = entry('expense', 389520, '2026-11-15 12:00', { category: 'housing' });
    const trend = monthlyTrend([...DECEMBER, november], '2026-12', 6, TZ);
    expect(trend.map((m) => m.month)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(trend.map((m) => m.expense)).toEqual([0, 0, 0, 0, 389520, 341265]);
    expect(trend.at(-1)?.income).toBe(680000);
  });
});

describe('categoriesByRecentUse', () => {
  it('puts recently used categories first, then the rest in user order, without hidden ones', () => {
    const hiddenEducation = CATEGORIES.map((c) => (c.presetKey === 'education' ? { ...c, isHidden: true } : c));
    const order = categoriesByRecentUse(hiddenEducation, DECEMBER, 'expense').map((c) => c.name);
    // Most recent: dining (12:15 today), transport (08:40 today), entertainment, groceries...
    expect(order.slice(0, 4)).toEqual(['餐饮', '交通', '娱乐', '买菜']);
    expect(order).not.toContain('教育');
    // Never used: medical, then other, in sort order at the end.
    expect(order.slice(-2)).toEqual(['医疗', '其他']);
    expect(order).toHaveLength(10);
  });

  it('only returns the requested kind', () => {
    const income = categoriesByRecentUse(CATEGORIES, DECEMBER, 'income').map((c) => c.name);
    expect(income).toEqual(['理财', '工资', '奖金', '其他']);
  });
});
