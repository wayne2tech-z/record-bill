import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT_VERSION,
  BackupError,
  buildBackup,
  entriesToCsv,
  parseBackup,
  serializeBackup,
  type BackupData,
} from '../../../src/domain/backup';
import type { Budget, Recurring } from '../../../src/domain/types';
import { ACCOUNTS, CASH, CATEGORIES, categoryId, DECEMBER, entry, LEDGER, TZ } from './fixtures';

const STAMP = '2026-12-01T00:00:00.000Z';
const BUDGETS: Budget[] = [
  { id: 'budget-1', ledgerId: LEDGER.id, month: '2026-11', categoryId: null, amountMinor: 400000, createdAt: STAMP, updatedAt: STAMP },
  // 0: "no budget from December on" must survive a backup too.
  { id: 'budget-2', ledgerId: LEDGER.id, month: '2026-12', categoryId: null, amountMinor: 0, createdAt: STAMP, updatedAt: STAMP },
];
const RECURRINGS: Recurring[] = [
  {
    id: 'rec-1',
    ledgerId: LEDGER.id,
    type: 'expense',
    amountMinor: 12900,
    categoryId: categoryId('telecom'),
    accountId: CASH.id,
    name: 'Unifi 宽带',
    frequency: 'monthly',
    startDate: '2026-11-18',
    endDate: null,
    mode: 'confirm',
    handledThrough: '2026-11-18',
    createdAt: STAMP,
    updatedAt: STAMP,
  },
];
const DATA: BackupData = {
  ledgers: [LEDGER],
  accounts: ACCOUNTS,
  categories: CATEGORIES,
  entries: DECEMBER,
  budgets: BUDGETS,
  recurrings: RECURRINGS,
};
const EXPORTED = '2026-12-21T08:00:00.000Z';

function fileWith(mutate: (json: Record<string, unknown>) => void): string {
  const json = JSON.parse(serializeBackup(buildBackup(DATA, EXPORTED))) as Record<string, unknown>;
  mutate(json);
  return JSON.stringify(json);
}

/** A record inside a parsed backup JSON, for corrupting it in tests. */
function rec(json: Record<string, unknown>, list: string, i: number): Record<string, unknown> {
  const item = (json.data as Record<string, Record<string, unknown>[] | undefined>)[list]?.[i];
  if (!item) throw new Error(`no ${list}[${String(i)}]`);
  return item;
}

function problemOf(text: string): string | undefined {
  try {
    parseBackup(text);
    return undefined;
  } catch (error) {
    if (error instanceof BackupError) return error.problem;
    throw error;
  }
}

describe('backup file', () => {
  it('round-trips every record exactly, deleted entries included', () => {
    const parsed = parseBackup(serializeBackup(buildBackup(DATA, EXPORTED)));
    expect(parsed).toEqual(DATA);
    expect(parsed.entries.some((e) => e.deletedAt !== null)).toBe(true);
  });

  it('reads backups made before recurring bills existed', () => {
    const old = fileWith((json) => {
      delete (json.data as Record<string, unknown>).recurrings;
    });
    expect(parseBackup(old).recurrings).toEqual([]);
  });

  it('refuses a recurring bill with an unknown schedule', () => {
    const bad = fileWith((json) => {
      rec(json, 'recurrings', 0).frequency = 'daily';
    });
    expect(problemOf(bad)).toBe('bad-record');
  });

  it('tolerates a byte-order mark', () => {
    expect(parseBackup(`\uFEFF${serializeBackup(buildBackup(DATA, EXPORTED))}`)).toEqual(DATA);
  });

  it('keeps one record per id, the most recently updated', () => {
    const first = DECEMBER[0];
    if (!first) throw new Error('fixture empty');
    const newer = { ...first, note: '改过', updatedAt: '2026-12-31T00:00:00.000Z' };
    const parsed = parseBackup(serializeBackup(buildBackup({ ...DATA, entries: [...DECEMBER, newer] }, EXPORTED)));
    expect(parsed.entries).toHaveLength(DECEMBER.length);
    expect(parsed.entries.find((e) => e.id === first.id)?.note).toBe('改过');
  });

  it('says clearly what is wrong with a bad file', () => {
    expect(problemOf('not json')).toBe('not-json');
    expect(problemOf('{"hello":1}')).toBe('not-a-backup');
    expect(problemOf(fileWith((j) => (j.formatVersion = BACKUP_FORMAT_VERSION + 1)))).toBe('newer-version');
    expect(
      problemOf(
        fileWith((j) => {
          rec(j, 'entries', 0).amountMinor = 9.5;
        }),
      ),
    ).toBe('bad-record');
    expect(
      problemOf(
        fileWith((j) => {
          rec(j, 'entries', 0).amountMinor = -950;
        }),
      ),
    ).toBe('bad-record');
    expect(
      problemOf(
        fileWith((j) => {
          rec(j, 'entries', 0).type = 'gift';
        }),
      ),
    ).toBe('bad-record');
    expect(
      problemOf(
        fileWith((j) => {
          rec(j, 'accounts', 0).ledgerId = 'nowhere';
        }),
      ),
    ).toBe('dangling-reference');
    expect(problemOf(fileWith((j) => ((j.data as { ledgers: unknown[] }).ledgers = [])))).toBe('dangling-reference');
  });

  it('names the broken field', () => {
    const text = fileWith((j) => {
      rec(j, 'entries', 2).occurredAt = 'yesterday';
    });
    expect(() => parseBackup(text)).toThrow(/entries\[2\]\.occurredAt/);
  });
});

describe('CSV export', () => {
  const names = {
    account: (id: string) => ACCOUNTS.find((a) => a.id === id)?.name,
    category: (id: string) => CATEGORIES.find((c) => c.id === id)?.name,
  };
  const csv = entriesToCsv(DECEMBER, names, TZ);
  const lines = csv
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split('\r\n');

  it('starts with a BOM and a Chinese header, one line per live entry, CRLF', () => {
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(lines[0]).toBe('日期,时间,类型,金额,币种,分类,账户,转入账户,备注');
    expect(lines).toHaveLength(1 + DECEMBER.filter((e) => e.deletedAt === null).length);
    expect(csv).not.toContain('记错了'); // the deleted entry
  });

  it('lists oldest first with signed exact amounts', () => {
    expect(lines[1]).toBe('2026-12-01,09:00,收入,6500.00,MYR,工资,Maybank 借记卡,,工资');
    expect(lines.at(-1)).toBe('2026-12-21,12:15,支出,-9.50,MYR,餐饮,现金,,午餐 椰浆饭');
    expect(lines.find((l) => l.includes('转账'))).toBe("2026-12-10,08:00,转账,100.00,MYR,,Maybank 借记卡,Touch 'n Go,TNG 充值");
  });

  it('quotes commas and quotes, and defuses spreadsheet formulas', () => {
    const tricky = [
      entry('expense', 100, '2026-12-21 10:00', { category: 'dining', note: 'a, "b"' }),
      entry('expense', 100, '2026-12-21 11:00', { category: 'dining', note: '=HYPERLINK("x")' }),
    ];
    const out = entriesToCsv(tricky, names, TZ);
    expect(out).toContain(',"a, ""b"""\r\n');
    expect(out).toContain(`,"'=HYPERLINK(""x"")"\r\n`);
  });
});
