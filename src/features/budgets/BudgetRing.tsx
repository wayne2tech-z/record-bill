import { t } from '../../shared/i18n';

const SIZE = 120;
const STROKE = 13;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/** Share of the budget used, as a ring (red past 100%); the tick is today's place in the month. Null = no budget yet. */
export function BudgetRing({ percent, tick }: { percent: number | null; tick: number | null }) {
  const mid = SIZE / 2;
  const used = Math.min(100, percent ?? 0) / 100;
  return (
    <span className="budget-ring">
      <svg viewBox={`0 0 ${String(SIZE)} ${String(SIZE)}`} aria-hidden="true">
        <g transform={`rotate(-90 ${String(mid)} ${String(mid)})`}>
          <circle cx={mid} cy={mid} r={R} fill="none" stroke="var(--app-track)" strokeWidth={STROKE} />
          {used > 0 && (
            <circle
              cx={mid}
              cy={mid}
              r={R}
              fill="none"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${String(C * used)} ${String(C)}`}
              stroke={(percent ?? 0) > 100 ? 'var(--app-red)' : 'var(--app-orange)'}
            />
          )}
          {tick !== null && (
            <line
              x1={mid + R - STROKE / 2 - 3}
              x2={mid + R + STROKE / 2}
              y1={mid}
              y2={mid}
              transform={`rotate(${String(tick * 360)} ${String(mid)} ${String(mid)})`}
              stroke="var(--app-text)"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          )}
        </g>
      </svg>
      <span className="budget-ringmid">
        {percent === null ? (
          <span className="budget-sub">{t.budget.ringEmpty}</span>
        ) : (
          <>
            <span className="budget-sub">{t.budget.ringUsed}</span>
            <b className={`num${percent > 100 ? ' budget-over' : ''}`}>{percent}%</b>
          </>
        )}
      </span>
    </span>
  );
}
