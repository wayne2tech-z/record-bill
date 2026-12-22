import { formatMinor, formatMinorParts, type Minor } from '../../domain/money';
import { fitFigure } from '../../shared/fit';
import { ringArcs, shadePercent, type RingSlice } from './chartMath';

const SIZE = 200;
const STROKE = 26;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;
const GAP = 3;

/** CSS colour for a ring slice: one orange, lighter by rank; the grouped rest is neutral. */
export function sliceColor(slice: Pick<RingSlice, 'rank' | 'categoryId'>, slices: number): string {
  if (slice.categoryId === null) return 'var(--app-rail)';
  return `color-mix(in srgb, var(--app-orange) ${String(shadePercent(slice.rank, slices))}%, var(--app-surface))`;
}

interface RingProps {
  slices: RingSlice[];
  total: Minor;
  currency: string;
  centerLabel: string;
  /** Spoken summary; the ranking list below carries the exact numbers. */
  ariaLabel: string;
}

/** The thick spending ring of direction 3, with the month's total in the middle. */
export function Ring({ slices, total, currency, centerLabel, ariaLabel }: RingProps) {
  const arcs = ringArcs(
    slices.map((s) => s.shareBp),
    C,
    GAP,
  );
  const big = formatMinorParts(total, currency);
  return (
    <figure className="ring" role="img" aria-label={`${ariaLabel}，合计 ${formatMinor(total, currency)}`}>
      <svg viewBox={`0 0 ${String(SIZE)} ${String(SIZE)}`} aria-hidden="true">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--app-track)" strokeWidth={STROKE} />
        <g transform={`rotate(-90 ${String(SIZE / 2)} ${String(SIZE / 2)})`}>
          {slices.map((slice, i) => {
            const arc = arcs[i];
            if (!arc || arc.length <= 0) return null;
            return (
              <circle
                key={slice.categoryId ?? 'rest'}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                fill="none"
                strokeWidth={STROKE}
                strokeDasharray={`${String(arc.length)} ${String(C)}`}
                strokeDashoffset={-arc.offset}
                style={{ stroke: sliceColor(slice, slices.length) }}
              />
            );
          })}
        </g>
      </svg>
      <figcaption className="ring-mid" aria-hidden="true">
        <span className="ring-label">{centerLabel}</span>
        <span className="ring-value num" style={fitFigure(big.number, 'min(calc(26 * var(--u)), 30px)', 'min(48vw, 188px) * 0.6')}>
          {big.number}
        </span>
        <span className="ring-rm">{big.symbol}</span>
      </figcaption>
    </figure>
  );
}
