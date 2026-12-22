import { describe, expect, it } from 'vitest';
import { categoryRanking } from '../../../src/domain/stats';
import { barHeight, ringArcs, ringSlices, shadePercent } from '../../../src/features/stats/chartMath';
import { categoryId, DECEMBER } from '../domain/fixtures';

const ranking = categoryRanking(DECEMBER, 'expense');

describe('ringSlices', () => {
  it('keeps the top five and groups the rest so shades stay distinguishable', () => {
    const slices = ringSlices(ranking);
    expect(ranking).toHaveLength(8);
    expect(slices).toHaveLength(6);
    expect(slices.slice(0, 5).map((s) => s.categoryId)).toEqual(ranking.slice(0, 5).map((r) => r.categoryId));
    const rest = slices[5];
    expect(rest).toMatchObject({ categoryId: null, members: 3, rank: 5 });
    // 娱乐 136.00 + 通讯 129.00 + 购物 108.80
    expect(rest?.total).toBe(37380);
    expect(slices.reduce((sum, s) => sum + s.shareBp, 0)).toBe(10000);
    expect(slices.reduce((sum, s) => sum + s.total, 0)).toBe(341265);
  });

  it('does not group when there are few categories', () => {
    const few = ringSlices(ranking.slice(0, 3));
    expect(few.map((s) => s.members)).toEqual([1, 1, 1]);
    expect(few[0]?.categoryId).toBe(categoryId('housing'));
  });
});

describe('ringArcs', () => {
  const C = 100;

  it('splits the circle in proportion, leaving gaps, starting at the top', () => {
    const arcs = ringArcs([5000, 3000, 2000], C, 2);
    expect(arcs.map((a) => a.length)).toEqual([48, 28, 18]);
    expect(arcs.map((a) => a.offset)).toEqual([1, 51, 81]);
  });

  it('draws a single slice as the full circle with no gap', () => {
    expect(ringArcs([10000], C, 2)).toEqual([{ length: 100, offset: 0 }]);
  });

  it('never produces a negative length for a tiny slice', () => {
    const arcs = ringArcs([9990, 10], C, 2);
    expect(arcs[1]?.length).toBe(0);
  });

  it('draws nothing when there is nothing', () => {
    expect(ringArcs([], C, 2)).toEqual([]);
    expect(ringArcs([0, 0], C, 2)).toEqual([]);
  });
});

describe('shades and bars', () => {
  it('fades the orange evenly from the largest slice', () => {
    expect([0, 1, 2, 3, 4, 5].map((r) => shadePercent(r, 6))).toEqual([100, 88, 75, 63, 50, 38]);
    expect(shadePercent(0, 1)).toBe(100);
  });

  it('scales bars to the biggest month and keeps tiny months visible', () => {
    expect(barHeight(440275, 440275, 120)).toBe(120);
    expect(barHeight(341265, 440275, 120)).toBe(93);
    expect(barHeight(1, 440275, 120)).toBe(4);
    expect(barHeight(0, 440275, 120)).toBe(0);
    expect(barHeight(5, 0, 120)).toBe(0);
  });
});
