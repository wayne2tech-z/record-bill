import type { Minor } from '../../domain/money';
import type { CategoryShare } from '../../domain/stats';
import type { UUID } from '../../domain/types';

/**
 * Presentation maths for the 统计 charts. Pure, so it is unit-tested. Pixel maths may
 * use floats; money never does (totals and shares come in as integers).
 */

export interface RingSlice {
  /** null for the grouped "其余 n 类" slice. */
  categoryId: UUID | null;
  total: Minor;
  shareBp: number;
  /** 0 = largest. Drives the orange shade. */
  rank: number;
  /** How many categories a grouped slice stands for (1 for a normal slice). */
  members: number;
}

/**
 * The ring shows the top `maxSlices - 1` categories and groups the rest, because
 * shades of one orange stop being distinguishable after five or six. Exact numbers
 * are in the ranking list under the chart.
 */
export function ringSlices(ranking: readonly CategoryShare[], maxSlices = 6): RingSlice[] {
  if (ranking.length <= maxSlices) {
    return ranking.map((r, rank) => ({ categoryId: r.categoryId, total: r.total, shareBp: r.shareBp, rank, members: 1 }));
  }
  const head = ranking.slice(0, maxSlices - 1);
  const tail = ranking.slice(maxSlices - 1);
  return [
    ...head.map((r, rank) => ({ categoryId: r.categoryId, total: r.total, shareBp: r.shareBp, rank, members: 1 })),
    {
      categoryId: null,
      total: tail.reduce((sum, r) => sum + r.total, 0),
      shareBp: tail.reduce((sum, r) => sum + r.shareBp, 0),
      rank: maxSlices - 1,
      members: tail.length,
    },
  ];
}

export interface Arc {
  /** Length of the drawn stroke along the circle. */
  length: number;
  /** Where it starts, measured along the circle from 12 o'clock. */
  offset: number;
}

/**
 * Stroke-dash arcs for ring slices: lengths proportional to the basis points, a
 * small gap between neighbours, never negative, and the whole circle used.
 */
export function ringArcs(sharesBp: readonly number[], circumference: number, gap: number): Arc[] {
  const total = sharesBp.reduce((a, b) => a + b, 0);
  if (total === 0) return [];
  const usedGap = sharesBp.length > 1 ? gap : 0;
  let start = 0;
  return sharesBp.map((bp) => {
    const span = (bp / total) * circumference;
    const arc = { length: Math.max(0, span - usedGap), offset: start + usedGap / 2 };
    start += span;
    return arc;
  });
}

/**
 * Orange strength per rank, as a percentage for CSS color-mix(): 100% for the
 * largest slice, fading evenly to 38% for the last orange one.
 */
export function shadePercent(rank: number, slices: number): number {
  if (slices <= 1) return 100;
  return Math.round(100 - (62 * rank) / (slices - 1));
}

/** Bar heights in px for the trend chart, against the month with the most money. */
export function barHeight(value: Minor, max: Minor, fullHeight: number, minVisible = 4): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(minVisible, Math.round((value / max) * fullHeight));
}
