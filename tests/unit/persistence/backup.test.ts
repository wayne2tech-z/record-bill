import { beforeEach, describe, expect, it } from 'vitest';
import { accountBalances } from '../../../src/domain/balances';
import { buildBackup, parseBackup, serializeBackup } from '../../../src/domain/backup';
import { PRESET_CATEGORIES, SEED_CASH_ACCOUNT_ID, SEED_PERSONAL_LEDGER_ID } from '../../../src/domain/seed';
import { monthTotals } from '../../../src/domain/stats';
import { addAccount } from '../../../src/persistence/accountRepository';
import { exportAll, restoreBackup } from '../../../src/persistence/backupRepository';
import { addCategory } from '../../../src/persistence/categoryRepository';
import { addEntry, softDeleteEntry } from '../../../src/persistence/entryRepository';
import { ensurePersonalSeed } from '../../../src/persistence/seeder';
import { makeContext, otherLedger, type TestContext } from './helpers';

const DINING = PRESET_CATEGORIES[0]?.id ?? '';
const TZ = 'Asia/Kuala_Lumpur';

let ctx: TestContext;

async function fillLedger(c: TestContext) {
  await ensurePersonalSeed(c);
  const card = await addAccount(c, {
    ledgerId: SEED_PERSONAL_LEDGER_ID,
    name: 'Maybank 信用卡',
    type: 'creditCard',
    initialBalanceMinor: -50000,
  });
  const pet = await addCategory(c, { ledgerId: SEED_PERSONAL_LEDGER_ID, kind: 'expense', name: '宠物', icon: 'pets' });
  const base = { ledgerId: SEED_PERSONAL_LEDGER_ID, type: 'expense' as const, accountId: SEED_CASH_ACCOUNT_ID };
  await addEntry(c, { ...base, amountMinor: 950, categoryId: DINING, occurredAt: '2026-12-21T04:15:00.000Z', note: '午餐' });
  await addEntry(c, { ...base, amountMinor: 4200, categoryId: pet.id, accountId: card.id, occurredAt: '2026-12-20T03:00:00.000Z' });
  await addEntry(c, {
    ...base,
    type: 'transfer',
    amountMinor: 10000,
    categoryId: null,
    toAccountId: card.id,
    occurredAt: '2026-12-19T03:00:00.000Z',
  });
  const gone = await addEntry(c, { ...base, amountMinor: 123, categoryId: DINING, occurredAt: '2026-12-18T03:00:00.000Z' });
  await softDeleteEntry(c, gone.id);
}

/** Export, then read the file back the way the app does. */
async function roundTripFile(c: TestContext) {
  return parseBackup(serializeBackup(buildBackup(await exportAll(c), c.now())));
}

async function snapshot(c: TestContext) {
  const data = await exportAll(c);
  const sort = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => a.id.localeCompare(b.id));
  return {
    ledgers: sort(data.ledgers),
    accounts: sort(data.accounts),
    categories: sort(data.categories),
    entries: sort(data.entries),
    budgets: sort(data.budgets),
    balances: Object.fromEntries(accountBalances(data.accounts, data.entries)),
    month: monthTotals(data.entries, '2026-12', TZ),
  };
}

beforeEach(async () => {
  ctx = makeContext();
  await fillLedger(ctx);
});

describe('backup and restore', () => {
  it('export, wipe, import gives back exactly the same data and balances', async () => {
    const before = await snapshot(ctx);
    const file = await roundTripFile(ctx);

    const fresh = makeContext();
    await ensurePersonalSeed(fresh); // a new install has the seed, like the real app
    await restoreBackup(fresh, file);

    expect(await snapshot(fresh)).toEqual(before);
  });

  it('importing the same file twice changes nothing the second time', async () => {
    const file = await roundTripFile(ctx);
    const fresh = makeContext();
    await ensurePersonalSeed(fresh);
    await restoreBackup(fresh, file);
    const once = await snapshot(fresh);
    const second = await restoreBackup(fresh, file);
    expect(second.removed).toBe(0);
    expect(await snapshot(fresh)).toEqual(once);
    expect(await fresh.db.entries.count()).toBe(file.entries.length);
  });

  it('overwrites newer local changes and removes records the backup does not have', async () => {
    const file = await roundTripFile(ctx);
    const before = await snapshot(ctx);
    await addEntry(ctx, {
      ledgerId: SEED_PERSONAL_LEDGER_ID,
      type: 'expense',
      amountMinor: 99999,
      categoryId: DINING,
      accountId: SEED_CASH_ACCOUNT_ID,
      occurredAt: '2026-12-21T09:00:00.000Z',
    });
    await addAccount(ctx, { ledgerId: SEED_PERSONAL_LEDGER_ID, name: '多出来的', type: 'cash', initialBalanceMinor: 0 });

    const summary = await restoreBackup(ctx, file);
    expect(summary.removed).toBe(2);
    expect(await snapshot(ctx)).toEqual(before);
  });

  it('leaves ledgers that are not in the backup alone', async () => {
    const file = await roundTripFile(ctx);
    await ctx.db.ledgers.add(otherLedger());
    await ctx.db.categories.add({
      id: 'other-cat',
      ledgerId: otherLedger().id,
      kind: 'expense',
      presetKey: 'dining',
      name: '餐饮',
      icon: 'dining',
      colorHex: '',
      sortOrder: 0,
      isHidden: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    await restoreBackup(ctx, file);
    expect(await ctx.db.ledgers.get(otherLedger().id)).toBeDefined();
    expect(await ctx.db.categories.get('other-cat')).toBeDefined();
  });

  it('summarises what was restored', async () => {
    const fresh = makeContext();
    const summary = await restoreBackup(fresh, await roundTripFile(ctx));
    expect(summary).toMatchObject({ ledgers: 1, accounts: 2, categories: PRESET_CATEGORIES.length + 1, entries: 3, removed: 0 });
  });
});
