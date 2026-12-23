import { isMinor } from '../domain/money';
import { dueOccurrences, occurrence } from '../domain/recurring';
import { appLocalToIso, type DateKey } from '../domain/time';
import type { Recurring, RecurringFrequency, RecurringMode, UUID } from '../domain/types';
import { RepoError, type RepoContext } from './context';
import { addEntry } from './entryRepository';

/** Entries from recurring bills are dated at this local time on their due day. */
export const RECURRING_TIME = '09:00';

export interface RecurringInput {
  ledgerId: UUID;
  type: 'expense' | 'income';
  amountMinor: number;
  categoryId: UUID;
  accountId: UUID;
  name: string;
  frequency: RecurringFrequency;
  startDate: DateKey;
  endDate: DateKey | null;
  mode: RecurringMode;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function listRecurring(ctx: RepoContext, ledgerId: UUID): Promise<Recurring[]> {
  const recurrings = await ctx.db.recurrings.where('ledgerId').equals(ledgerId).toArray();
  return recurrings.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function check(ctx: RepoContext, input: RecurringInput): Promise<void> {
  const problems: string[] = [];
  if (!isMinor(input.amountMinor) || input.amountMinor <= 0) problems.push('amount');
  if (!['weekly', 'monthly', 'yearly'].includes(input.frequency)) problems.push('frequency');
  if (!['auto', 'confirm'].includes(input.mode)) problems.push('mode');
  if (!DATE.test(input.startDate)) problems.push('start-date');
  if (input.endDate !== null && (!DATE.test(input.endDate) || input.endDate < input.startDate)) problems.push('end-date');
  const [category, account] = await Promise.all([ctx.db.categories.get(input.categoryId), ctx.db.accounts.get(input.accountId)]);
  if (!category || category.ledgerId !== input.ledgerId || category.kind !== input.type) problems.push('category-missing');
  if (!account || account.ledgerId !== input.ledgerId) problems.push('account-missing');
  else if (account.isArchived) problems.push('account-archived');
  if (problems.length) throw new RepoError('invalid-recurring', problems);
}

/** The last due day before today, or null: what a new or rescheduled bill counts as done. */
function lastBefore(schedule: Pick<Recurring, 'frequency' | 'startDate'>, today: DateKey): DateKey | null {
  let last: DateKey | null = null;
  for (let n = 0; ; n++) {
    const date = occurrence(schedule, n);
    if (date >= today) return last;
    last = date;
  }
}

/**
 * Adds a recurring bill. Due days before today are treated as already handled: the bill
 * is new, so whatever happened before was recorded by hand (or not at all), and a recurring
 * started "from 1 January" must not fill the list with a year of copies. Today counts.
 */
export async function addRecurring(ctx: RepoContext, input: RecurringInput, today: DateKey): Promise<Recurring> {
  const { db } = ctx;
  return db.transaction('rw', [db.recurrings, db.categories, db.accounts], async () => {
    await check(ctx, input);
    const handledThrough = lastBefore(input, today);
    const now = ctx.now();
    const recurring: Recurring = { ...input, name: input.name.trim(), id: ctx.newId(), handledThrough, createdAt: now, updatedAt: now };
    await db.recurrings.add(recurring);
    return recurring;
  });
}

/**
 * Changes a recurring bill. What it already recorded stays as it was; a new schedule
 * (date or frequency) does not catch up days before today, as when adding one.
 */
export async function updateRecurring(ctx: RepoContext, id: UUID, input: RecurringInput, today: DateKey): Promise<void> {
  const { db } = ctx;
  await db.transaction('rw', [db.recurrings, db.categories, db.accounts], async () => {
    const old = await db.recurrings.get(id);
    if (!old) throw new RepoError('recurring-not-found');
    await check(ctx, input);
    let handledThrough = old.handledThrough;
    if (old.startDate !== input.startDate || old.frequency !== input.frequency) {
      const before = lastBefore(input, today);
      if (before !== null && (handledThrough === null || before > handledThrough)) handledThrough = before;
    }
    await db.recurrings.update(id, { ...input, name: input.name.trim(), handledThrough, updatedAt: ctx.now() });
  });
}

/** Removes the bill; the entries it made stay. */
export async function deleteRecurring(ctx: RepoContext, id: UUID): Promise<void> {
  await ctx.db.recurrings.delete(id);
}

/** Marks a due day as done without recording it (skipped, or recorded through the composer). */
export async function markHandled(ctx: RepoContext, id: UUID, date: DateKey): Promise<void> {
  const { db } = ctx;
  await db.transaction('rw', [db.recurrings], async () => {
    const recurring = await db.recurrings.get(id);
    if (!recurring || (recurring.handledThrough !== null && recurring.handledThrough >= date)) return;
    await db.recurrings.update(id, { handledThrough: date, updatedAt: ctx.now() });
  });
}

/**
 * Records the bill's due days up to today, oldest first, each with its own entry and in
 * its own transaction together with moving `handledThrough`, so a day is never recorded
 * twice (two tabs, a double-run effect) and a failure leaves earlier days recorded.
 * Stops at the first day that cannot be recorded (an archived account, a deleted
 * category); that day then waits on the 账单 page. Returns how many were recorded.
 */
export async function recordDue(ctx: RepoContext, id: UUID, today: DateKey): Promise<number> {
  const { db } = ctx;
  let recorded = 0;
  for (;;) {
    const done = await db
      .transaction('rw', [db.recurrings, db.ledgers, db.accounts, db.categories, db.entries], async () => {
        const recurring = await db.recurrings.get(id);
        const date = recurring ? dueOccurrences(recurring, today)[0] : undefined;
        if (!recurring || date === undefined) return false;
        await addEntry(ctx, {
          ledgerId: recurring.ledgerId,
          type: recurring.type,
          amountMinor: recurring.amountMinor,
          categoryId: recurring.categoryId,
          accountId: recurring.accountId,
          occurredAt: appLocalToIso(date, RECURRING_TIME),
          note: recurring.name,
        });
        await db.recurrings.update(id, { handledThrough: date, updatedAt: ctx.now() });
        return true;
      })
      .catch((error: unknown) => {
        if (error instanceof RepoError) return false;
        throw error;
      });
    if (!done) return recorded;
    recorded += 1;
  }
}

/** Records every due day of the ledger's 「自动记」 bills. Safe to run as often as wanted. */
export async function runAutoRecurring(ctx: RepoContext, ledgerId: UUID, today: DateKey): Promise<number> {
  const recurrings = await listRecurring(ctx, ledgerId);
  let recorded = 0;
  for (const recurring of recurrings) {
    if (recurring.mode === 'auto' && dueOccurrences(recurring, today).length > 0) recorded += await recordDue(ctx, recurring.id, today);
  }
  return recorded;
}
