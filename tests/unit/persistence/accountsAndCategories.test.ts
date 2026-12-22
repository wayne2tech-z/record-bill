import { beforeEach, describe, expect, it } from 'vitest';
import { PRESET_CATEGORIES, SEED_CASH_ACCOUNT_ID, SEED_PERSONAL_LEDGER_ID } from '../../../src/domain/seed';
import {
  addAccount,
  listAccounts,
  reorderAccounts,
  setAccountArchived,
  updateAccount,
} from '../../../src/persistence/accountRepository';
import {
  addCategory,
  deleteCategory,
  isCategoryInUse,
  listCategories,
  reorderCategories,
  setCategoryHidden,
} from '../../../src/persistence/categoryRepository';
import { RepoError } from '../../../src/persistence/context';
import { addEntry, softDeleteEntry } from '../../../src/persistence/entryRepository';
import { listLedgers } from '../../../src/persistence/ledgerRepository';
import { ensurePersonalSeed } from '../../../src/persistence/seeder';
import { familyLedger, makeContext, type TestContext } from './helpers';

let ctx: TestContext;

beforeEach(async () => {
  ctx = makeContext();
  await ensurePersonalSeed(ctx);
});

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  return promise.then(
    () => undefined,
    (e: unknown) => (e instanceof RepoError ? e.code : String(e)),
  );
}

describe('accounts', () => {
  it('adds accounts at the end, in the ledger currency, with a trimmed name', async () => {
    const card = await addAccount(ctx, {
      ledgerId: SEED_PERSONAL_LEDGER_ID,
      name: '  Maybank 信用卡 ',
      type: 'creditCard',
      initialBalanceMinor: -124530,
    });
    expect(card).toMatchObject({ name: 'Maybank 信用卡', currency: 'MYR', sortOrder: 1, initialBalanceMinor: -124530 });
    expect((await listAccounts(ctx, SEED_PERSONAL_LEDGER_ID)).map((a) => a.name)).toEqual(['现金', 'Maybank 信用卡']);
  });

  it('rejects empty names, float balances and family-ledger accounts', async () => {
    const base = { ledgerId: SEED_PERSONAL_LEDGER_ID, type: 'cash' as const, initialBalanceMinor: 0 };
    expect(await codeOf(addAccount(ctx, { ...base, name: ' ' }))).toBe('account-name-empty');
    expect(await codeOf(addAccount(ctx, { ...base, name: 'x', initialBalanceMinor: 1.5 }))).toMatch(/MoneyError/);
    await ctx.db.ledgers.add(familyLedger());
    expect(await codeOf(addAccount(ctx, { ...base, name: 'x', ledgerId: familyLedger().id }))).toBe(
      'accounts-only-in-personal-ledger',
    );
  });

  it('edits, archives and reorders but never deletes', async () => {
    const tng = await addAccount(ctx, {
      ledgerId: SEED_PERSONAL_LEDGER_ID,
      name: "Touch 'n Go",
      type: 'eWallet',
      initialBalanceMinor: 5680,
    });
    await updateAccount(ctx, tng.id, { name: 'TNG 电子钱包' });
    await setAccountArchived(ctx, SEED_CASH_ACCOUNT_ID, true);
    await reorderAccounts(ctx, [tng.id, SEED_CASH_ACCOUNT_ID]);

    const accounts = await listAccounts(ctx, SEED_PERSONAL_LEDGER_ID);
    expect(accounts.map((a) => [a.name, a.isArchived])).toEqual([
      ['TNG 电子钱包', false],
      ['现金', true],
    ]);
    expect(await codeOf(setAccountArchived(ctx, 'missing', true))).toBe('account-not-found');
  });
});

describe('categories', () => {
  const dining = PRESET_CATEGORIES[0]?.id ?? '';

  it('adds user categories without a presetKey at the end', async () => {
    const pet = await addCategory(ctx, { ledgerId: SEED_PERSONAL_LEDGER_ID, kind: 'expense', name: '宠物', icon: 'other' });
    expect(pet).toMatchObject({ presetKey: null, sortOrder: PRESET_CATEGORIES.length, isHidden: false });
  });

  it('deletes unused categories but only hides used ones', async () => {
    const pet = await addCategory(ctx, { ledgerId: SEED_PERSONAL_LEDGER_ID, kind: 'expense', name: '宠物', icon: 'other' });
    await deleteCategory(ctx, pet.id);
    expect(await ctx.db.categories.get(pet.id)).toBeUndefined();

    const entry = await addEntry(ctx, {
      ledgerId: SEED_PERSONAL_LEDGER_ID,
      type: 'expense',
      amountMinor: 950,
      categoryId: dining,
      accountId: SEED_CASH_ACCOUNT_ID,
      occurredAt: '2026-12-21T04:15:00.000Z',
    });
    expect(await codeOf(deleteCategory(ctx, dining))).toBe('category-in-use');

    // A soft-deleted entry can still be undone, so its category stays "in use".
    await softDeleteEntry(ctx, entry.id);
    expect(await isCategoryInUse(ctx, dining)).toBe(true);

    await setCategoryHidden(ctx, dining, true);
    expect((await ctx.db.categories.get(dining))?.isHidden).toBe(true);
  });

  it('reorders by the given id list', async () => {
    const ids = (await listCategories(ctx, SEED_PERSONAL_LEDGER_ID)).map((c) => c.id);
    const reversed = [...ids].reverse();
    await reorderCategories(ctx, reversed);
    expect((await listCategories(ctx, SEED_PERSONAL_LEDGER_ID)).map((c) => c.id)).toEqual(reversed);
  });
});

describe('ledgers', () => {
  it('lists the personal ledger first', async () => {
    await ctx.db.ledgers.add(familyLedger());
    expect((await listLedgers(ctx)).map((l) => l.kind)).toEqual(['personal', 'family']);
  });
});
