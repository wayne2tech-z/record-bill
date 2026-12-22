import { beforeEach, describe, expect, it } from 'vitest';
import { budgetsForMonth } from '../../../src/domain/budgets';
import { PRESET_CATEGORIES, SEED_PERSONAL_LEDGER_ID } from '../../../src/domain/seed';
import { listBudgets, setBudget } from '../../../src/persistence/budgetRepository';
import { isCategoryInUse } from '../../../src/persistence/categoryRepository';
import { RepoError } from '../../../src/persistence/context';
import { ensurePersonalSeed } from '../../../src/persistence/seeder';
import { makeContext, type TestContext } from './helpers';

let ctx: TestContext;
const LEDGER = SEED_PERSONAL_LEDGER_ID;
const DINING = PRESET_CATEGORIES.find((c) => c.presetKey === 'dining')?.id ?? '';

beforeEach(async () => {
  ctx = makeContext();
  await ensurePersonalSeed(ctx);
});

describe('setBudget', () => {
  it('updates the same month in place, and a later month without touching earlier ones', async () => {
    await setBudget(ctx, LEDGER, '2026-12', null, 400000);
    await setBudget(ctx, LEDGER, '2026-12', null, 450000);
    await setBudget(ctx, LEDGER, '2027-02', null, 380000);
    const budgets = await listBudgets(ctx, LEDGER);
    expect(budgets).toHaveLength(2);
    expect(budgetsForMonth(budgets, LEDGER, '2027-01').total).toBe(450000);
    expect(budgetsForMonth(budgets, LEDGER, '2027-02').total).toBe(380000);
  });

  it('keeps category budgets apart from the total, and marks the category as in use', async () => {
    await setBudget(ctx, LEDGER, '2026-12', null, 400000);
    await setBudget(ctx, LEDGER, '2026-12', DINING, 80000);
    const month = budgetsForMonth(await listBudgets(ctx, LEDGER), LEDGER, '2026-12');
    expect(month.total).toBe(400000);
    expect(month.byCategory.get(DINING)).toBe(80000);
    expect(await isCategoryInUse(ctx, DINING)).toBe(true);
  });

  it('refuses negative or fractional amounts and unknown categories', async () => {
    await expect(setBudget(ctx, LEDGER, '2026-12', null, -1)).rejects.toBeInstanceOf(RepoError);
    await expect(setBudget(ctx, LEDGER, '2026-12', null, 1.5)).rejects.toBeInstanceOf(RepoError);
    await expect(setBudget(ctx, LEDGER, '2026-12', 'no-such-category', 100)).rejects.toBeInstanceOf(RepoError);
    expect(await listBudgets(ctx, LEDGER)).toEqual([]);
  });
});
