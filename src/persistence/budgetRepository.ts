import { isMinor, type Minor } from '../domain/money';
import type { MonthKey } from '../domain/time';
import type { Budget, UUID } from '../domain/types';
import { RepoError, type RepoContext } from './context';

export async function listBudgets(ctx: RepoContext, ledgerId: UUID): Promise<Budget[]> {
  return ctx.db.budgets.where('ledgerId').equals(ledgerId).toArray();
}

/**
 * Sets the budget for `month` and on (see budgetsForMonth): the whole ledger when
 * `categoryId` is null, else one category. 0 removes it from this month on.
 * Months before keep whatever they had.
 */
export async function setBudget(
  ctx: RepoContext,
  ledgerId: UUID,
  month: MonthKey,
  categoryId: UUID | null,
  amountMinor: Minor,
): Promise<void> {
  const { db } = ctx;
  if (!/^\d{4}-\d{2}$/.test(month)) throw new RepoError('invalid-budget', ['month']);
  if (!isMinor(amountMinor) || amountMinor < 0) throw new RepoError('invalid-budget', ['amount']);
  await db.transaction('rw', [db.budgets, db.categories], async () => {
    if (categoryId !== null) {
      const category = await db.categories.get(categoryId);
      if (!category || category.ledgerId !== ledgerId) throw new RepoError('invalid-budget', ['category-missing']);
    }
    const same = (await db.budgets.where('[ledgerId+month]').equals([ledgerId, month]).toArray()).find(
      (b) => b.categoryId === categoryId,
    );
    const now = ctx.now();
    if (same) {
      await db.budgets.update(same.id, { amountMinor, updatedAt: now });
    } else {
      await db.budgets.add({ id: ctx.newId(), ledgerId, month, categoryId, amountMinor, createdAt: now, updatedAt: now });
    }
  });
}
