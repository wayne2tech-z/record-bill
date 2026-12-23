import { beforeEach, describe, expect, it } from 'vitest';
import { PRESET_CATEGORIES, SEED_CASH_ACCOUNT_ID, SEED_PERSONAL_LEDGER_ID } from '../../../src/domain/seed';
import { addAccount, setAccountArchived } from '../../../src/persistence/accountRepository';
import { isCategoryInUse } from '../../../src/persistence/categoryRepository';
import { RepoError } from '../../../src/persistence/context';
import { listLiveEntries } from '../../../src/persistence/entryRepository';
import {
  addRecurring,
  listRecurring,
  markHandled,
  recordDue,
  runAutoRecurring,
  type RecurringInput,
} from '../../../src/persistence/recurringRepository';
import { ensurePersonalSeed } from '../../../src/persistence/seeder';
import { makeContext, type TestContext } from './helpers';

let ctx: TestContext;
const LEDGER = SEED_PERSONAL_LEDGER_ID;
const id = (key: string) => PRESET_CATEGORIES.find((c) => c.presetKey === key)?.id ?? '';

function rent(extra: Partial<RecurringInput> = {}): RecurringInput {
  return {
    ledgerId: LEDGER,
    type: 'expense',
    amountMinor: 150000,
    categoryId: id('housing'),
    accountId: SEED_CASH_ACCOUNT_ID,
    name: ' 房租 ',
    frequency: 'monthly',
    startDate: '2026-12-01',
    endDate: null,
    mode: 'auto',
    ...extra,
  };
}

beforeEach(async () => {
  ctx = makeContext();
  await ensurePersonalSeed(ctx);
});

describe('addRecurring', () => {
  it('does not catch up the days before it was made, but today counts', async () => {
    const past = await addRecurring(ctx, rent({ startDate: '2026-01-22' }), '2026-12-22');
    expect(past.handledThrough).toBe('2026-11-22');
    expect(past.name).toBe('房租');
    const future = await addRecurring(ctx, rent({ startDate: '2027-01-01' }), '2026-12-22');
    expect(future.handledThrough).toBeNull();
  });

  it('refuses a category of the other kind, a bad amount, or an end before the start', async () => {
    const bad = addRecurring(ctx, rent({ categoryId: id('salary'), amountMinor: 0, endDate: '2026-11-01' }), '2026-12-22');
    await expect(bad).rejects.toMatchObject({ problems: ['amount', 'end-date', 'category-missing'] });
  });

  it('marks its category as in use', async () => {
    await addRecurring(ctx, rent(), '2026-12-22');
    expect(await isCategoryInUse(ctx, id('housing'))).toBe(true);
  });
});

describe('recording', () => {
  it('records every missed day once, dated 09:00 on the day, even when run twice at once', async () => {
    const rule = await addRecurring(ctx, rent({ startDate: '2026-10-01' }), '2026-10-01');
    await Promise.all([runAutoRecurring(ctx, LEDGER, '2026-12-22'), runAutoRecurring(ctx, LEDGER, '2026-12-22')]);
    const entries = await listLiveEntries(ctx, LEDGER);
    expect(entries.map((e) => e.occurredAt).sort()).toEqual([
      '2026-10-01T01:00:00.000Z',
      '2026-11-01T01:00:00.000Z',
      '2026-12-01T01:00:00.000Z',
    ]);
    expect(entries.every((e) => e.note === '房租' && e.amountMinor === 150000)).toBe(true);
    expect((await listRecurring(ctx, LEDGER)).find((r) => r.id === rule.id)?.handledThrough).toBe('2026-12-01');
  });

  it('leaves 「提醒我」 bills alone', async () => {
    await addRecurring(ctx, rent({ mode: 'confirm' }), '2026-12-01');
    expect(await runAutoRecurring(ctx, LEDGER, '2026-12-22')).toBe(0);
    expect(await listLiveEntries(ctx, LEDGER)).toEqual([]);
  });

  it('stops at a day it cannot record (archived account) and keeps it waiting', async () => {
    const card = await addAccount(ctx, { ledgerId: LEDGER, name: 'Maybank', type: 'debitCard', initialBalanceMinor: 0 });
    const rule = await addRecurring(ctx, rent({ accountId: card.id }), '2026-12-01');
    await setAccountArchived(ctx, card.id, true);
    expect(await recordDue(ctx, rule.id, '2026-12-22')).toBe(0);
    expect((await listRecurring(ctx, LEDGER))[0]?.handledThrough).toBeNull();
  });

  it('skipping moves past a day without recording it, and never moves back', async () => {
    const rule = await addRecurring(ctx, rent({ mode: 'confirm' }), '2026-12-01');
    await markHandled(ctx, rule.id, '2026-12-01');
    await markHandled(ctx, rule.id, '2026-11-01');
    expect((await listRecurring(ctx, LEDGER))[0]?.handledThrough).toBe('2026-12-01');
    expect(await listLiveEntries(ctx, LEDGER)).toEqual([]);
  });
});

describe('errors', () => {
  it('are RepoErrors', async () => {
    await expect(addRecurring(ctx, rent({ accountId: 'nope' }), '2026-12-22')).rejects.toBeInstanceOf(RepoError);
  });
});
