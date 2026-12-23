import type { Minor } from '../../domain/money';
import { t } from '../../shared/i18n';

/** Points on a 0–100 grid; the SVG stretches to the space it gets. */
function path(values: readonly Minor[], axisDays: number, top: Minor): string {
  return values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (axisDays - 1)) * 100).toFixed(2)} ${(100 - (v / top) * 100).toFixed(2)}`)
    .join('');
}

/**
 * Spending adding up through the month (orange) against the month before (grey) and the
 * budget (dashed). Starts at zero, so the heights compare honestly. The words beside it
 * say the same things, so it is hidden from VoiceOver.
 */
export function SpendLine({
  spent,
  last,
  monthDays,
  isCurrent,
  budget,
  budgetText,
}: {
  /** One value per day so far. */
  spent: readonly Minor[];
  /** The whole month before; empty when nothing was spent. */
  last: readonly Minor[];
  monthDays: number;
  isCurrent: boolean;
  budget: Minor | null;
  budgetText: string;
}) {
  const axisDays = Math.max(monthDays, last.length);
  const now = spent.at(-1) ?? 0;
  const top = Math.max(now, last.at(-1) ?? 0, budget ?? 0);
  if (top === 0) return null;

  const x = (day: number) => `${String(((day - 1) / (axisDays - 1)) * 100)}%`;
  const y = (value: Minor) => `${String(100 - (value / top) * 100)}%`;
  const line = path(spent, axisDays, top);
  // The budget's name sits above its line on the left, unless spending already got there
  // in the first third of the month; then it moves to the right, under the line.
  const third = Math.ceil(axisDays / 3);
  const early = Math.max(spent[Math.min(third, spent.length) - 1] ?? 0, last[third - 1] ?? 0);
  const crowded = budget !== null && early > budget;
  const today = spent.length;

  return (
    <div className={`spl${budget !== null && !crowded ? ' named' : ''}`} aria-hidden="true" data-testid="spend-line">
      <div className="spl-plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {budget !== null && <line className="spl-cap" x1="0" x2="100" y1={100 - (budget / top) * 100} y2={100 - (budget / top) * 100} />}
          {last.length > 0 && <path className="spl-last" d={path(last, axisDays, top)} />}
          <path className="spl-area" d={`${line}V100H0Z`} />
          <path className="spl-now" d={line} />
        </svg>
        {budget !== null && (
          <span className={`spl-capname num${crowded ? ' under' : ''}`} style={{ top: y(budget) }}>
            {budgetText}
          </span>
        )}
        <i className="spl-dot" style={{ left: x(today), top: y(now) }} />
      </div>
      <div className="spl-days num">
        {(!isCurrent || today > 5) && <span className="first">{t.entries.dayOfMonth(1)}</span>}
        {isCurrent && (
          <span className={`today${today <= 2 ? ' first' : today >= axisDays - 1 ? ' last' : ''}`} style={{ left: x(today) }}>
            {t.entries.today}
          </span>
        )}
        {(!isCurrent || today < monthDays - 5) && <span className="last" style={{ left: x(monthDays) }}>{t.entries.dayOfMonth(monthDays)}</span>}
      </div>
    </div>
  );
}
