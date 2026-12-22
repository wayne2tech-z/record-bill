import { describe, expect, it } from 'vitest';
import { PRESET_CATEGORIES, SEED_CASH_ACCOUNT_ID, SEED_PERSONAL_LEDGER_ID } from '../../../src/domain/seed';
import { setAccountArchived } from '../../../src/persistence/accountRepository';
import { deleteCategory, renameCategory } from '../../../src/persistence/categoryRepository';
import { getPersonalLedger } from '../../../src/persistence/ledgerRepository';
import { ensurePersonalSeed } from '../../../src/persistence/seeder';
import { makeContext } from './helpers';

describe('ensurePersonalSeed', () => {
  it('creates the personal ledger, presets and cash on first launch', async () => {
    const ctx = makeContext();
    const result = await ensurePersonalSeed(ctx);
    expect(result).toEqual({ createdLedger: true, createdCategories: PRESET_CATEGORIES.length, createdAccounts: 1 });
    expect((await getPersonalLedger(ctx)).id).toBe(SEED_PERSONAL_LEDGER_ID);
    expect(await ctx.db.categories.count()).toBe(PRESET_CATEGORIES.length);
    expect(await ctx.db.accounts.get(SEED_CASH_ACCOUNT_ID)).toMatchObject({ name: '现金' });
  });

  it('is a no-op on later launches', async () => {
    const ctx = makeContext();
    await ensurePersonalSeed(ctx);
    expect(await ensurePersonalSeed(ctx)).toEqual({ createdLedger: false, createdCategories: 0, createdAccounts: 0 });
    expect(await ctx.db.ledgers.count()).toBe(1);
    expect(await ctx.db.categories.count()).toBe(PRESET_CATEGORIES.length);
    expect(await ctx.db.accounts.count()).toBe(1);
  });

  it('never undoes what the user changed', async () => {
    const ctx = makeContext();
    await ensurePersonalSeed(ctx);
    const dining = PRESET_CATEGORIES[0];
    const education = PRESET_CATEGORIES.find((c) => c.presetKey === 'education');
    if (!dining || !education) throw new Error('presets missing');

    await renameCategory(ctx, dining.id, '吃饭');
    await deleteCategory(ctx, education.id);
    await setAccountArchived(ctx, SEED_CASH_ACCOUNT_ID, true);
    await ensurePersonalSeed(ctx);

    expect((await ctx.db.categories.get(dining.id))?.name).toBe('吃饭');
    expect(await ctx.db.categories.get(education.id)).toBeUndefined();
    expect((await ctx.db.accounts.get(SEED_CASH_ACCOUNT_ID))?.isArchived).toBe(true);
    expect(await ctx.db.accounts.count()).toBe(1);
  });
});
