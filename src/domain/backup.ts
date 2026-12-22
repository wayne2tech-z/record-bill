import { isMinor, minorToDecimalString, currencyDigits } from './money';
import { compareEntriesNewestFirst } from './entries';
import { localDateKey, localTimeOfDay } from './time';
import type { Account, Budget, Category, Entry, Ledger, Recurring } from './types';

/**
 * Backup file format. A backup is the complete data of the device, including
 * soft-deleted entries, so restoring gives back exactly what was there.
 *
 * Versioned: a newer app may read older formats (add a migration in parseBackup);
 * an older app refuses newer files instead of guessing.
 */
export const BACKUP_FORMAT = 'record-bill-backup';
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupData {
  ledgers: Ledger[];
  accounts: Account[];
  categories: Category[];
  entries: Entry[];
  budgets: Budget[];
  /** Recurring bills; backups from before they existed have none. */
  recurrings: Recurring[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  exportedAt: string;
  data: BackupData;
}

export function buildBackup(data: BackupData, exportedAt: string): BackupFile {
  return { format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION, exportedAt, data };
}

export function serializeBackup(backup: BackupFile): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// Parsing: everything from a file is untrusted. Check every field; say what is wrong.

export type BackupProblem =
  | 'not-json'
  | 'not-a-backup'
  | 'newer-version'
  | 'bad-record'
  | 'dangling-reference';

export class BackupError extends Error {
  constructor(
    readonly problem: BackupProblem,
    readonly detail = '',
  ) {
    super(detail ? `${problem}: ${detail}` : problem);
    this.name = 'BackupError';
  }
}

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

class Reader {
  constructor(
    private readonly raw: Raw,
    private readonly where: string,
  ) {}

  private fail(field: string, why: string): never {
    throw new BackupError('bad-record', `${this.where}.${field} ${why}`);
  }

  string(field: string, { allowEmpty = false } = {}): string {
    const v = this.raw[field];
    if (typeof v !== 'string') this.fail(field, 'should be text');
    if (!allowEmpty && v.trim() === '') this.fail(field, 'is empty');
    return v;
  }

  stringOrNull(field: string): string | null {
    const v = this.raw[field];
    if (v === null || v === undefined) return null;
    if (typeof v !== 'string') this.fail(field, 'should be text or null');
    return v;
  }

  oneOf<T extends string>(field: string, options: readonly T[]): T {
    const v = this.raw[field];
    if (typeof v !== 'string' || !(options as readonly string[]).includes(v)) {
      this.fail(field, `should be one of ${options.join('/')}`);
    }
    return v as T;
  }

  minor(field: string, { positive = false, nonNegative = false } = {}): number {
    const v = this.raw[field];
    if (!isMinor(v)) this.fail(field, 'should be a whole number of minor units');
    if (positive && v <= 0) this.fail(field, 'should be greater than zero');
    if (nonNegative && v < 0) this.fail(field, 'should not be negative');
    return v;
  }

  integer(field: string): number {
    const v = this.raw[field];
    if (typeof v !== 'number' || !Number.isSafeInteger(v)) this.fail(field, 'should be a whole number');
    return v;
  }

  boolean(field: string): boolean {
    const v = this.raw[field];
    if (typeof v !== 'boolean') this.fail(field, 'should be true/false');
    return v;
  }

  date(field: string): string {
    const v = this.raw[field];
    if (typeof v !== 'string' || !ISO.test(v) || Number.isNaN(Date.parse(v))) this.fail(field, 'should be an ISO UTC time');
    return v;
  }

  dateOrNull(field: string): string | null {
    const v = this.raw[field];
    if (v === null || v === undefined) return null;
    return this.date(field);
  }

  currency(field: string): string {
    const v = this.string(field);
    if (!/^[A-Z]{3}$/.test(v)) this.fail(field, 'should be a 3-letter currency code');
    return v;
  }
}

function list(data: Raw, key: keyof BackupData, { optional = false } = {}): Raw[] {
  const v = data[key];
  if (optional && v === undefined) return [];
  if (!Array.isArray(v)) throw new BackupError('not-a-backup', `data.${key} is missing`);
  return v.map((item: unknown, i) => {
    if (!isRecord(item)) throw new BackupError('bad-record', `${key}[${String(i)}] is not an object`);
    return item;
  });
}

function readLedger(raw: Raw, i: number): Ledger {
  const r = new Reader(raw, `ledgers[${String(i)}]`);
  return {
    id: r.string('id'),
    name: r.string('name'),
    kind: r.oneOf('kind', ['personal', 'family']),
    baseCurrency: r.currency('baseCurrency'),
    themeColor: r.string('themeColor', { allowEmpty: true }),
    createdAt: r.date('createdAt'),
    updatedAt: r.date('updatedAt'),
  };
}

function readAccount(raw: Raw, i: number): Account {
  const r = new Reader(raw, `accounts[${String(i)}]`);
  return {
    id: r.string('id'),
    ledgerId: r.string('ledgerId'),
    name: r.string('name'),
    type: r.oneOf('type', ['cash', 'debitCard', 'creditCard', 'eWallet']),
    initialBalanceMinor: r.minor('initialBalanceMinor'),
    currency: r.currency('currency'),
    isArchived: r.boolean('isArchived'),
    sortOrder: r.integer('sortOrder'),
    createdAt: r.date('createdAt'),
    updatedAt: r.date('updatedAt'),
  };
}

function readCategory(raw: Raw, i: number): Category {
  const r = new Reader(raw, `categories[${String(i)}]`);
  return {
    id: r.string('id'),
    ledgerId: r.string('ledgerId'),
    kind: r.oneOf('kind', ['expense', 'income']),
    presetKey: r.stringOrNull('presetKey'),
    name: r.string('name'),
    icon: r.string('icon'),
    colorHex: r.string('colorHex', { allowEmpty: true }),
    sortOrder: r.integer('sortOrder'),
    isHidden: r.boolean('isHidden'),
    createdAt: r.date('createdAt'),
    updatedAt: r.date('updatedAt'),
  };
}

function readEntry(raw: Raw, i: number): Entry {
  const r = new Reader(raw, `entries[${String(i)}]`);
  const type = r.oneOf('type', ['expense', 'income', 'transfer']);
  const entry: Entry = {
    id: r.string('id'),
    ledgerId: r.string('ledgerId'),
    type,
    amountMinor: r.minor('amountMinor', { positive: true }),
    currency: r.currency('currency'),
    categoryId: r.stringOrNull('categoryId'),
    accountId: r.string('accountId'),
    accountNameSnapshot: r.string('accountNameSnapshot', { allowEmpty: true }),
    toAccountId: r.stringOrNull('toAccountId'),
    toAccountNameSnapshot: r.stringOrNull('toAccountNameSnapshot'),
    payerMemberId: r.string('payerMemberId'),
    payerNameSnapshot: r.string('payerNameSnapshot', { allowEmpty: true }),
    createdByMemberId: r.string('createdByMemberId'),
    occurredAt: r.date('occurredAt'),
    note: r.stringOrNull('note'),
    createdAt: r.date('createdAt'),
    updatedAt: r.date('updatedAt'),
    deletedAt: r.dateOrNull('deletedAt'),
    deletedByMemberId: r.stringOrNull('deletedByMemberId'),
  };
  if (type === 'transfer' && entry.toAccountId === null) {
    throw new BackupError('bad-record', `entries[${String(i)}] is a transfer without a target account`);
  }
  if (type !== 'transfer' && entry.categoryId === null) {
    throw new BackupError('bad-record', `entries[${String(i)}] has no category`);
  }
  return entry;
}

function readBudget(raw: Raw, i: number): Budget {
  const r = new Reader(raw, `budgets[${String(i)}]`);
  const month = r.string('month');
  if (!/^\d{4}-\d{2}$/.test(month)) throw new BackupError('bad-record', `budgets[${String(i)}].month should be YYYY-MM`);
  return {
    id: r.string('id'),
    ledgerId: r.string('ledgerId'),
    month,
    categoryId: r.stringOrNull('categoryId'),
    // 0 is a real value: "no budget from this month on" (domain/budgets.ts).
    amountMinor: r.minor('amountMinor', { nonNegative: true }),
    createdAt: r.date('createdAt'),
    updatedAt: r.date('updatedAt'),
  };
}

function readRecurring(raw: Raw, i: number): Recurring {
  const at = `recurrings[${String(i)}]`;
  const r = new Reader(raw, at);
  const pick = <T extends string>(field: string, allowed: readonly T[]): T => {
    const v = r.string(field);
    if (!(allowed as readonly string[]).includes(v)) throw new BackupError('bad-record', `${at}.${field} should be one of ${allowed.join(', ')}`);
    return v as T;
  };
  const day = (field: string, nullable: boolean): string | null => {
    const v = nullable ? r.stringOrNull(field) : r.string(field);
    if (v !== null && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new BackupError('bad-record', `${at}.${field} should be YYYY-MM-DD`);
    return v;
  };
  return {
    id: r.string('id'),
    ledgerId: r.string('ledgerId'),
    type: pick('type', ['expense', 'income'] as const),
    amountMinor: r.minor('amountMinor', { positive: true }),
    categoryId: r.string('categoryId'),
    accountId: r.string('accountId'),
    name: r.string('name', { allowEmpty: true }),
    frequency: pick('frequency', ['weekly', 'monthly', 'yearly'] as const),
    startDate: day('startDate', false) ?? '',
    endDate: day('endDate', true),
    mode: pick('mode', ['auto', 'confirm'] as const),
    handledThrough: day('handledThrough', true),
    createdAt: r.date('createdAt'),
    updatedAt: r.date('updatedAt'),
  };
}

/** One record per id; when a file repeats an id, the most recently updated copy wins. */
function uniqueById<T extends { id: string; updatedAt: string }>(items: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of items) {
    const existing = byId.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) byId.set(item.id, item);
  }
  return [...byId.values()];
}

export function parseBackup(text: string): BackupData {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new BackupError('not-json');
  }
  if (!isRecord(json) || json.format !== BACKUP_FORMAT) throw new BackupError('not-a-backup');
  const version = json.formatVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new BackupError('not-a-backup');
  if (version > BACKUP_FORMAT_VERSION) throw new BackupError('newer-version', String(version));
  if (!isRecord(json.data)) throw new BackupError('not-a-backup', 'data is missing');
  const data = json.data;

  const parsed: BackupData = {
    ledgers: uniqueById(list(data, 'ledgers').map(readLedger)),
    accounts: uniqueById(list(data, 'accounts').map(readAccount)),
    categories: uniqueById(list(data, 'categories').map(readCategory)),
    entries: uniqueById(list(data, 'entries').map(readEntry)),
    budgets: uniqueById(list(data, 'budgets').map(readBudget)),
    recurrings: uniqueById(list(data, 'recurrings', { optional: true }).map(readRecurring)),
  };

  // Every record must belong to a ledger in the file; otherwise it would be orphaned.
  const ledgerIds = new Set(parsed.ledgers.map((l) => l.id));
  for (const [kind, records] of [
    ['accounts', parsed.accounts],
    ['categories', parsed.categories],
    ['entries', parsed.entries],
    ['budgets', parsed.budgets],
    ['recurrings', parsed.recurrings],
  ] as const) {
    const orphan = records.find((r) => !ledgerIds.has(r.ledgerId));
    if (orphan) throw new BackupError('dangling-reference', `${kind} ${orphan.id} -> ledger ${orphan.ledgerId}`);
  }
  if (!parsed.ledgers.some((l) => l.kind === 'personal')) throw new BackupError('not-a-backup', 'no personal ledger');
  return parsed;
}

// ---------------------------------------------------------------------------
// CSV: for reading in Excel / Numbers. Not restorable; the JSON backup is.

const CSV_HEADER = ['日期', '时间', '类型', '金额', '币种', '分类', '账户', '转入账户', '备注'];
const TYPE_LABEL = { expense: '支出', income: '收入', transfer: '转账' } as const;

/** Quote when needed, and stop spreadsheets from running text that looks like a formula. */
function csvCell(value: string, { text = true } = {}): string {
  let v = value;
  if (text && /^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export interface CsvNames {
  account: (id: string) => string | undefined;
  category: (id: string) => string | undefined;
}

/**
 * Live entries, oldest first. Amounts are signed exact decimals (expense negative,
 * transfers positive), written as numbers so spreadsheets can sum them. UTF-8 with
 * a BOM and CRLF line ends, which is what Excel expects for Chinese text.
 */
export function entriesToCsv(entries: readonly Entry[], names: CsvNames, timeZone: string): string {
  const live = entries.filter((e) => e.deletedAt === null).sort((a, b) => -compareEntriesNewestFirst(a, b));
  const lines = [CSV_HEADER.join(',')];
  for (const e of live) {
    const digits = currencyDigits(e.currency);
    const signed = e.type === 'expense' ? -e.amountMinor : e.amountMinor;
    lines.push(
      [
        localDateKey(e.occurredAt, timeZone),
        localTimeOfDay(e.occurredAt, timeZone),
        TYPE_LABEL[e.type],
        csvCell(minorToDecimalString(signed, digits), { text: false }),
        e.currency,
        csvCell(e.categoryId ? (names.category(e.categoryId) ?? '') : ''),
        csvCell(names.account(e.accountId) ?? e.accountNameSnapshot),
        csvCell(e.toAccountId ? (names.account(e.toAccountId) ?? e.toAccountNameSnapshot ?? '') : ''),
        csvCell(e.note ?? ''),
      ].join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
