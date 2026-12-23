import { beforeEach, describe, expect, it } from 'vitest';
import { PRESET_CATEGORIES, SEED_CASH_ACCOUNT_ID, SEED_PERSONAL_LEDGER_ID } from '../../../src/domain/seed';
import { monthStartIso } from '../../../src/domain/time';
import type { Account } from '../../../src/domain/types';
import { addAccount, setAccountArchived, updateAccount } from '../../../src/persistence/accountRepository';
import { RepoError } from '../../../src/persistence/context';
import {
  addEntry,
  firstLiveEntryAt,
  listAllLiveEntries,
  listLiveEntries,
  purgeDeletedEntries,
  restoreEntry,
  softDeleteEntry,
  updateEntry,
  type NewEntryInput,
} from '../../../src/persistence/entryRepository';
import { ensurePersonalSeed } from '../../../src/persistence/seeder';
import { familyLedger, makeContext, type TestContext } from './helpers';

const presetId = (key: string) => {
  const preset = PRESET_CATEGORIES.find((c) => c.presetKey === key);
  if (!preset) throw new Error(`no preset ${key}`);
  return preset.id;
};
const DINING = presetId('dining');
const SALARY = presetId('salary');

let ctx: TestContext;
let card: Account;

function lunch(overrides: Partial<NewEntryInput> = {}): NewEntryInput {
  return {
    ledgerId: SEED_PERSONAL_LEDGER_ID,
    type: 'expense',
    amountMinor: 950,
    categoryId: DINING,
    accountId: SEED_CASH_ACCOUNT_ID,
    occurredAt: '2026-12-21T04:15:00.000Z',
    note: '午餐 椰浆饭',
    ...overrides,
  };
}

async function expectRepoError(promise: Promise<unknown>, code: string, problem?: string) {
  const error: unknown = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(RepoError);
  const repoError = error as RepoError;
  expect(repoError.code).toBe(code);
  if (problem) expect(repoError.problems).toContain(problem);
}

beforeEach(async () => {
  ctx = makeContext();
  await ensurePersonalSeed(ctx);
  card = await addAccount(ctx, {
    ledgerId: SEED_PERSONAL_LEDGER_ID,
    name: 'Maybank 信用卡',
    type: 'creditCard',
    initialBalanceMinor: 0,
  });
});

describe('addEntry', () => {
  it('stores a complete entry with snapshots and member ids', async () => {
    const entry = await addEntry(ctx, lunch());
    expect(entry).toMatchObject({
      ledgerId: SEED_PERSONAL_LEDGER_ID,
      type: 'expense',
      amountMinor: 950,
      currency: 'MYR',
      categoryId: DINING,
      accountId: SEED_CASH_ACCOUNT_ID,
      accountNameSnapshot: '现金',
      toAccountId: null,
      toAccountNameSnapshot: null,
      payerMemberId: 'self',
      payerNameSnapshot: '我',
      createdByMemberId: 'self',
      note: '午餐 椰浆饭',
      deletedAt: null,
      deletedByMemberId: null,
    });
    expect(await ctx.db.entries.get(entry.id)).toEqual(entry);
  });

  it('turns a blank note into null', async () => {
    expect((await addEntry(ctx, lunch({ note: '   ' }))).note).toBeNull();
  });

  it('rejects invalid drafts with the domain problem code', async () => {
    await expectRepoError(addEntry(ctx, lunch({ amountMinor: 0 })), 'invalid-entry', 'amount-not-positive');
    await expectRepoError(addEntry(ctx, lunch({ categoryId: SALARY })), 'invalid-entry', 'category-wrong-kind');
    await expectRepoError(addEntry(ctx, lunch({ accountId: 'nope' })), 'invalid-entry', 'account-missing');
    expect(await ctx.db.entries.count()).toBe(0);
  });

  it('refuses archived accounts for new entries', async () => {
    await setAccountArchived(ctx, card.id, true);
    await expectRepoError(addEntry(ctx, lunch({ accountId: card.id })), 'invalid-entry', 'account-archived');
  });

  it('stores transfers without a category and with both account snapshots', async () => {
    const transfer = await addEntry(
      ctx,
      lunch({ type: 'transfer', categoryId: DINING, toAccountId: card.id, amountMinor: 50000, note: null }),
    );
    expect(transfer).toMatchObject({
      type: 'transfer',
      categoryId: null,
      accountNameSnapshot: '现金',
      toAccountId: card.id,
      toAccountNameSnapshot: 'Maybank 信用卡',
    });
  });

  it('refuses transfers in a family ledger', async () => {
    await ctx.db.ledgers.add(familyLedger());
    await expectRepoError(
      addEntry(ctx, lunch({ ledgerId: familyLedger().id, type: 'transfer', categoryId: null, toAccountId: card.id })),
      'invalid-entry',
      'transfer-not-in-family-ledger',
    );
  });
});

describe('updateEntry', () => {
  it('changes fields, re-validates and bumps updatedAt', async () => {
    const entry = await addEntry(ctx, lunch());
    const updated = await updateEntry(ctx, entry.id, { amountMinor: 1200, accountId: card.id, note: '' });
    expect(updated).toMatchObject({ amountMinor: 1200, accountId: card.id, accountNameSnapshot: 'Maybank 信用卡', note: null });
    expect(updated.createdAt).toBe(entry.createdAt);
    expect(updated.updatedAt > entry.updatedAt).toBe(true);
    await expectRepoError(updateEntry(ctx, entry.id, { amountMinor: -1 }), 'invalid-entry', 'amount-not-positive');
  });

  it('keeps an archived account the entry already used, but cannot switch to one', async () => {
    const entry = await addEntry(ctx, lunch({ accountId: card.id }));
    await setAccountArchived(ctx, card.id, true);
    await expect(updateEntry(ctx, entry.id, { amountMinor: 1000 })).resolves.toMatchObject({ amountMinor: 1000 });

    const other = await addEntry(ctx, lunch());
    await expectRepoError(updateEntry(ctx, other.id, { accountId: card.id }), 'invalid-entry', 'account-archived');
  });

  it('refreshes the account snapshot after a rename', async () => {
    const entry = await addEntry(ctx, lunch({ accountId: card.id }));
    await updateAccount(ctx, card.id, { name: 'CIMB 信用卡' });
    expect((await updateEntry(ctx, entry.id, { note: '午饭' })).accountNameSnapshot).toBe('CIMB 信用卡');
  });

  it('cannot edit a deleted entry', async () => {
    const entry = await addEntry(ctx, lunch());
    await softDeleteEntry(ctx, entry.id);
    await expectRepoError(updateEntry(ctx, entry.id, { amountMinor: 1 }), 'entry-not-found');
  });
});

describe('soft delete, undo and purge', () => {
  it('hides deleted entries from queries and brings them back on undo', async () => {
    const keep = await addEntry(ctx, lunch());
    const gone = await addEntry(ctx, lunch({ amountMinor: 1800 }));

    await softDeleteEntry(ctx, gone.id);
    const stored = await ctx.db.entries.get(gone.id);
    expect(stored?.deletedAt).not.toBeNull();
    expect(stored?.deletedByMemberId).toBe('self');
    expect((await listLiveEntries(ctx, SEED_PERSONAL_LEDGER_ID)).map((e) => e.id)).toEqual([keep.id]);
    expect((await listAllLiveEntries(ctx)).map((e) => e.id)).toEqual([keep.id]);

    await restoreEntry(ctx, gone.id);
    expect(await ctx.db.entries.get(gone.id)).toMatchObject({ deletedAt: null, deletedByMemberId: null });
    expect(await listLiveEntries(ctx, SEED_PERSONAL_LEDGER_ID)).toHaveLength(2);
  });

  it('treats repeated delete and undo as no-ops', async () => {
    const entry = await addEntry(ctx, lunch());
    await softDeleteEntry(ctx, entry.id);
    const firstDelete = (await ctx.db.entries.get(entry.id))?.deletedAt;
    await softDeleteEntry(ctx, entry.id);
    expect((await ctx.db.entries.get(entry.id))?.deletedAt).toBe(firstDelete);
    await restoreEntry(ctx, entry.id);
    await restoreEntry(ctx, entry.id);
    expect((await ctx.db.entries.get(entry.id))?.deletedAt).toBeNull();
  });

  it('purges only entries deleted before the cutoff and never live ones', async () => {
    const live = await addEntry(ctx, lunch());
    const old = await addEntry(ctx, lunch());
    await softDeleteEntry(ctx, old.id);
    ctx.advance(31 * 24 * 3600 * 1000);
    const recent = await addEntry(ctx, lunch());
    await softDeleteEntry(ctx, recent.id);

    const cutoff = new Date(Date.parse(ctx.now()) - 30 * 24 * 3600 * 1000).toISOString();
    expect(await purgeDeletedEntries(ctx, cutoff)).toBe(1);
    expect(await ctx.db.entries.get(old.id)).toBeUndefined();
    expect(await ctx.db.entries.get(recent.id)).toBeDefined();
    expect(await ctx.db.entries.get(live.id)).toBeDefined();
  });
});

describe('listing', () => {
  it('lists a ledger newest first and keeps ledgers apart', async () => {
    await ctx.db.ledgers.add(familyLedger());
    const familyDining = await ctx.db.categories.add({
      id: 'fam-dining',
      ledgerId: familyLedger().id,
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
    const morning = await addEntry(ctx, lunch({ occurredAt: '2026-12-21T00:40:00.000Z' }));
    const noon = await addEntry(ctx, lunch({ occurredAt: '2026-12-21T04:15:00.000Z' }));
    const yesterday = await addEntry(ctx, lunch({ occurredAt: '2026-12-20T11:30:00.000Z' }));
    const shared = await addEntry(ctx, lunch({ ledgerId: familyLedger().id, categoryId: familyDining }));

    expect((await listLiveEntries(ctx, SEED_PERSONAL_LEDGER_ID)).map((e) => e.id)).toEqual([
      noon.id,
      morning.id,
      yesterday.id,
    ]);
    expect((await listLiveEntries(ctx, familyLedger().id)).map((e) => e.id)).toEqual([shared.id]);
    // Family entry paid from my cash is visible to balance calculations.
    expect((await listAllLiveEntries(ctx)).map((e) => e.id)).toContain(shared.id);
  });

  it('lists only entries from a start time on, at the boundary included', async () => {
    // 2026-12 starts at 2026-11-30T16:00Z in UTC+8.
    const start = monthStartIso('2026-12');
    expect(start).toBe('2026-11-30T16:00:00.000Z');
    const before = await addEntry(ctx, lunch({ occurredAt: '2026-11-30T15:59:59.999Z' }));
    const atStart = await addEntry(ctx, lunch({ occurredAt: start }));
    const later = await addEntry(ctx, lunch({ occurredAt: '2026-12-21T04:15:00.000Z' }));
    // A backup may hold times without milliseconds; the same instant still counts.
    const noMillis = { ...later, id: 'no-ms', occurredAt: '2026-11-30T16:00:00Z' };
    await ctx.db.entries.add(noMillis);

    const ids = (await listLiveEntries(ctx, SEED_PERSONAL_LEDGER_ID, start)).map((e) => e.id);
    expect(ids).toContain(atStart.id);
    expect(ids).toContain('no-ms');
    expect(ids[0]).toBe(later.id);
    expect(ids).not.toContain(before.id);
    expect(await listLiveEntries(ctx, SEED_PERSONAL_LEDGER_ID, null)).toHaveLength(4);
  });

  it('finds the oldest live entry, and none in an empty ledger', async () => {
    expect(await firstLiveEntryAt(ctx, SEED_PERSONAL_LEDGER_ID)).toBeNull();
    await addEntry(ctx, lunch({ occurredAt: '2026-12-10T04:00:00.000Z' }));
    const oldest = await addEntry(ctx, lunch({ occurredAt: '2026-11-02T04:00:00.000Z' }));
    expect(await firstLiveEntryAt(ctx, SEED_PERSONAL_LEDGER_ID)).toBe('2026-11-02T04:00:00.000Z');
    await softDeleteEntry(ctx, oldest.id);
    expect(await firstLiveEntryAt(ctx, SEED_PERSONAL_LEDGER_ID)).toBe('2026-12-10T04:00:00.000Z');
  });
});
