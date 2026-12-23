/**
 * Spending against a budget: the fill is the share spent (red past 100%), the tick is
 * today's place in the month (null for another month). Thin bars are per category:
 * pale until 90%, then full orange, so the ones close to their limit stand out.
 */
export function BudgetBar({ percent, tick, thin = false }: { percent: number; tick: number | null; thin?: boolean }) {
  const state = percent > 100 ? ' over' : thin && percent >= 90 ? ' near' : '';
  return (
    <span className={`budget-bar${thin ? ' thin' : ''}`} aria-hidden="true">
      <i className={`budget-fill${state}`} style={{ width: `${String(Math.min(100, percent))}%` }} />
      {tick !== null && <b className="budget-tick" style={{ left: `${String(tick * 100)}%` }} />}
    </span>
  );
}
