import { describe, expect, it } from 'vitest';
import { accountBalances } from '../../../src/domain/balances';
import { buildSampleData } from '../../../src/domain/sampleData';
import { buildPersonalSeed, SEED_CASH_ACCOUNT_ID, SEED_PERSONAL_LEDGER_ID } from '../../../src/domain/seed';
import { APP_TIME_ZONE, localDateKey } from '../../../src/domain/time';
import { validateEntryDraft } from '../../../src/domain/validation';
import { backupReminderDays } from '../../../src/features/settings/backupReminder';
import { addAccount } from '../../../src/persistence/accountRepository';
import { deleteCategory } from '../../../src/persistence/categoryRepository';
import { addEntry, listLiveEntries } from '../../../src/persistence/entryRepository';
import { clearSampleData, loadSampleData } from '../../../src/persistence/sampleRepository';
import { ensurePersonalSeed } from '../../../src/persistence/seeder';
import { makeContext } from '../persistence/helpers';

const NOW = '2026-12-21T08:40:00.000Z'; // 16:40 UTC+8
const seed = buildPersonalSeed('2026-11-01T00:00:00.000Z');
function firstAccount() {
  const account = seed.accounts[0];
  if (!account) throw new Error('seed has no cash');
  return account;
}
const cash = firstAccount();

function build(categories = seed.categories) {
  let n = 0;
  return buildSampleData({
    ledgerId: seed.ledger.id,
    currency: 'MYR',
    categories,
    cashAccount: cash,
    now: NOW,
    timeZone: APP_TIME_ZONE,
    newId: () => `s-${String(++n)}`,
  });
}

describe('sample data', () => {
  const sample = build();

  it('is deterministic', () => {
    expect(build()).toEqual(sample);
  });

  it('covers about six weeks, never the future, with valid entries', () => {
    const days = new Set(sample.entries.map((e) => localDateKey(e.occurredAt, APP_TIME_ZONE)));
    expect(days.size).toBeGreaterThan(35);
    expect(sample.entries.every((e) => e.occurredAt <= NOW)).toBe(true);
    const accounts = new Map([cash, ...sample.accounts].map((a) => [a.id, a]));
    const categories = new Map(seed.categories.map((c) => [c.id, c]));
    for (const e of sample.entries) {
      const problems = validateEntryDraft(e, {
        ledger: seed.ledger,
        account: accounts.get(e.accountId),
        toAccount: e.toAccountId ? accounts.get(e.toAccountId) : undefined,
        category: e.categoryId ? categories.get(e.categoryId) : undefined,
        allowArchivedAccounts: false,
      });
      expect(problems, `${e.note ?? ''} ${e.occurredAt}`).toEqual([]);
    }
  });

  it('labels its accounts as samples and has salary, rent and a transfer', () => {
    expect(sample.accounts.every((a) => a.name.startsWith('（示例）'))).toBe(true);
    const notes = sample.entries.map((e) => e.note);
    expect(notes).toContain('工资');
    expect(notes).toContain('房租');
    expect(sample.entries.some((e) => e.type === 'transfer')).toBe(true);
  });

  it('skips categories the user deleted', () => {
    const withoutGroceries = seed.categories.filter((c) => c.presetKey !== 'groceries');
    const groceriesId = seed.categories.find((c) => c.presetKey === 'groceries')?.id;
    expect(build(withoutGroceries).entries.some((e) => e.categoryId === groceriesId)).toBe(false);
  });
});

describe('loading and clearing sample data', () => {
  it('clears exactly what it loaded and leaves real data and balances as before', async () => {
    const ctx = makeContext(NOW);
    await ensurePersonalSeed(ctx);
    const real = await addEntry(ctx, {
      ledgerId: SEED_PERSONAL_LEDGER_ID,
      type: 'expense',
      amountMinor: 950,
      categoryId: seed.categories[0]?.id ?? null,
      accountId: SEED_CASH_ACCOUNT_ID,
      occurredAt: NOW,
    });
    const before = accountBalances(await ctx.db.accounts.toArray(), await listLiveEntries(ctx, SEED_PERSONAL_LEDGER_ID));

    const { ids } = await loadSampleData(ctx, SEED_PERSONAL_LEDGER_ID);
    expect(await ctx.db.entries.count()).toBeGreaterThan(50);
    expect(await ctx.db.accounts.count()).toBe(4);

    const summary = await clearSampleData(ctx, ids);
    expect(summary.keptAccounts).toEqual([]);
    expect(summary.accounts).toBe(3);
    expect((await ctx.db.entries.toArray()).map((e) => e.id)).toEqual([real.id]);
    expect(accountBalances(await ctx.db.accounts.toArray(), await listLiveEntries(ctx, SEED_PERSONAL_LEDGER_ID))).toEqual(before);
  });

  it('keeps a sample account that a real entry uses', async () => {
    const ctx = makeContext(NOW);
    await ensurePersonalSeed(ctx);
    const { ids } = await loadSampleData(ctx, SEED_PERSONAL_LEDGER_ID);
    const sampleAccounts = (await ctx.db.accounts.toArray()).filter((a) => ids.includes(a.id));
    const used = sampleAccounts[0];
    if (!used) throw new Error('no sample account');
    await addEntry(ctx, {
      ledgerId: SEED_PERSONAL_LEDGER_ID,
      type: 'expense',
      amountMinor: 500,
      categoryId: seed.categories[0]?.id ?? null,
      accountId: used.id,
      occurredAt: NOW,
    });
    const summary = await clearSampleData(ctx, ids);
    expect(summary.keptAccounts).toEqual([used.id]);
    expect(await ctx.db.accounts.get(used.id)).toBeDefined();
  });

  it('works without the cash account and without some presets', async () => {
    const ctx = makeContext(NOW);
    await ensurePersonalSeed(ctx);
    await addAccount(ctx, { ledgerId: SEED_PERSONAL_LEDGER_ID, name: '钱包', type: 'cash', initialBalanceMinor: 0 });
    await ctx.db.accounts.update(SEED_CASH_ACCOUNT_ID, { isArchived: true });
    const education = seed.categories.find((c) => c.presetKey === 'education');
    if (education) await deleteCategory(ctx, education.id);
    expect((await loadSampleData(ctx, SEED_PERSONAL_LEDGER_ID)).ids.length).toBeGreaterThan(0);
  });
});

describe('backup reminder', () => {
  const day = 86_400_000;
  const ago = (days: number) => new Date(Date.parse(NOW) - days * day).toISOString();
  const prefs = (lastBackupAt: string | null, firstLaunchAt: string | null, dismissed: string | null = null) => ({
    lastBackupAt,
    firstLaunchAt,
    backupReminderDismissedAt: dismissed,
  });

  it('stays quiet before 30 days or with nothing to lose', () => {
    expect(backupReminderDays(prefs(ago(29), ago(100)), NOW, true)).toBeNull();
    expect(backupReminderDays(prefs(null, ago(40)), NOW, false)).toBeNull();
  });

  it('counts from the last backup, or from first launch if never backed up', () => {
    expect(backupReminderDays(prefs(ago(31), ago(100)), NOW, true)).toBe(31);
    expect(backupReminderDays(prefs(null, ago(45)), NOW, true)).toBe(45);
  });

  it('closing it hides it for 30 days, then it returns if still no backup', () => {
    expect(backupReminderDays(prefs(ago(40), ago(100), ago(5)), NOW, true)).toBeNull();
    expect(backupReminderDays(prefs(ago(70), ago(100), ago(31)), NOW, true)).toBe(70);
  });
});
