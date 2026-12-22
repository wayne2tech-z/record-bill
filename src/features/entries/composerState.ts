import { applyKey, inputToMinor, minorToInput, type KeypadKey } from '../../domain/amountInput';
import { MoneyError } from '../../domain/money';
import { APP_TIME_ZONE, appLocalToIso, localDateKey, localTimeOfDay, type DateKey, type TimeOfDay } from '../../domain/time';
import type { Account, Entry, EntryType, UUID } from '../../domain/types';
import type { NewEntryInput } from '../../persistence/entryRepository';

/**
 * State of the 记一笔 sheet, kept as a pure reducer so the rules can be tested
 * without a browser. The amount is the keypad's text; it becomes minor units
 * only when saving.
 */
export interface ComposerDraft {
  type: EntryType;
  amountText: string;
  /** Remembered per kind so switching 支出 → 收入 → 支出 keeps the earlier pick. */
  categoryByKind: { expense: UUID | null; income: UUID | null };
  accountId: UUID | null;
  toAccountId: UUID | null;
  date: DateKey;
  time: TimeOfDay;
  note: string;
}

export type ComposerAction =
  | { kind: 'key'; key: KeypadKey }
  | { kind: 'type'; type: EntryType; accounts: readonly Account[] }
  | { kind: 'category'; id: UUID }
  | { kind: 'account'; id: UUID }
  | { kind: 'toAccount'; id: UUID }
  | { kind: 'when'; date: DateKey; time: TimeOfDay }
  | { kind: 'note'; text: string };

function activeAccounts(accounts: readonly Account[]): Account[] {
  return accounts.filter((a) => !a.isArchived);
}

function firstOtherAccount(accounts: readonly Account[], notId: UUID | null): UUID | null {
  return activeAccounts(accounts).find((a) => a.id !== notId)?.id ?? null;
}

/**
 * A blank draft: now (UTC+8), the last-used account if it is still active, and no
 * category picked. Spec: open → 记一笔 → amount → category → save is the 3-tap path,
 * so the category is a deliberate tap, never a silent default.
 */
export function newDraft(nowIso: string, accounts: readonly Account[], lastAccountId: UUID | null): ComposerDraft {
  const active = activeAccounts(accounts);
  const accountId = active.find((a) => a.id === lastAccountId)?.id ?? active[0]?.id ?? null;
  return {
    type: 'expense',
    amountText: '',
    categoryByKind: { expense: null, income: null },
    accountId,
    toAccountId: null,
    date: localDateKey(nowIso, APP_TIME_ZONE),
    time: localTimeOfDay(nowIso, APP_TIME_ZONE),
    note: '',
  };
}

/** How the sheet should start when opened from somewhere specific (e.g. 转账 on an account). */
export interface ComposerPreset {
  type?: EntryType;
  accountId?: UUID;
  toAccountId?: UUID;
  /** A recurring bill's due day being recorded (固定账单「记下」): filled in, still editable. */
  amountMinor?: number;
  categoryId?: UUID;
  note?: string;
  date?: DateKey;
  /** Marked handled once the entry is saved. */
  recurring?: { id: UUID; date: DateKey };
}

export function applyPreset(
  draft: ComposerDraft,
  preset: ComposerPreset,
  accounts: readonly Account[],
  digits: number,
): ComposerDraft {
  let next = draft;
  if (preset.accountId) next = composerReducer(next, { kind: 'account', id: preset.accountId }, digits);
  if (preset.type) next = composerReducer(next, { kind: 'type', type: preset.type, accounts }, digits);
  if (preset.toAccountId) next = composerReducer(next, { kind: 'toAccount', id: preset.toAccountId }, digits);
  if (preset.categoryId) next = composerReducer(next, { kind: 'category', id: preset.categoryId }, digits);
  if (preset.amountMinor !== undefined) next = { ...next, amountText: minorToInput(preset.amountMinor, digits) };
  if (preset.note !== undefined) next = composerReducer(next, { kind: 'note', text: preset.note }, digits);
  if (preset.date) next = composerReducer(next, { kind: 'when', date: preset.date, time: next.time }, digits);
  return next;
}

export function draftFromEntry(entry: Entry, digits: number): ComposerDraft {
  return {
    type: entry.type,
    amountText: minorToInput(entry.amountMinor, digits),
    categoryByKind: {
      expense: entry.type === 'expense' ? entry.categoryId : null,
      income: entry.type === 'income' ? entry.categoryId : null,
    },
    accountId: entry.accountId,
    toAccountId: entry.toAccountId,
    date: localDateKey(entry.occurredAt, APP_TIME_ZONE),
    time: localTimeOfDay(entry.occurredAt, APP_TIME_ZONE),
    note: entry.note ?? '',
  };
}

export function composerReducer(draft: ComposerDraft, action: ComposerAction, digits: number): ComposerDraft {
  switch (action.kind) {
    case 'key':
      return { ...draft, amountText: applyKey(draft.amountText, action.key, digits) };
    case 'type': {
      if (action.type !== 'transfer') return { ...draft, type: action.type };
      const toAccountId =
        draft.toAccountId !== null && draft.toAccountId !== draft.accountId
          ? draft.toAccountId
          : firstOtherAccount(action.accounts, draft.accountId);
      return { ...draft, type: 'transfer', toAccountId };
    }
    case 'category':
      if (draft.type === 'transfer') return draft;
      return { ...draft, categoryByKind: { ...draft.categoryByKind, [draft.type]: action.id } };
    case 'account':
      // Picking the transfer's target as its source swaps them, instead of a dead end.
      if (draft.type === 'transfer' && action.id === draft.toAccountId) {
        return { ...draft, accountId: action.id, toAccountId: draft.accountId };
      }
      return { ...draft, accountId: action.id };
    case 'toAccount':
      if (action.id === draft.accountId) return { ...draft, toAccountId: action.id, accountId: draft.toAccountId };
      return { ...draft, toAccountId: action.id };
    case 'when':
      return { ...draft, date: action.date, time: action.time };
    case 'note':
      return { ...draft, note: action.text };
  }
}

export function selectedCategory(draft: ComposerDraft): UUID | null {
  return draft.type === 'transfer' ? null : draft.categoryByKind[draft.type];
}

export function draftAmount(draft: ComposerDraft, digits: number): number {
  try {
    return inputToMinor(draft.amountText, digits);
  } catch (error) {
    if (error instanceof MoneyError) return 0;
    throw error;
  }
}

/** What still stops saving, in the order the user meets it; null = ready. */
export type SaveBlocker = 'amount' | 'category' | 'account' | 'to-account' | 'same-account';

export function saveBlocker(draft: ComposerDraft, digits: number): SaveBlocker | null {
  if (draftAmount(draft, digits) <= 0) return 'amount';
  if (draft.type === 'transfer') {
    if (draft.accountId === null) return 'account';
    if (draft.toAccountId === null) return 'to-account';
    if (draft.toAccountId === draft.accountId) return 'same-account';
    return null;
  }
  if (selectedCategory(draft) === null) return 'category';
  if (draft.accountId === null) return 'account';
  return null;
}

/** Repository input for a ready draft. Call only when saveBlocker() is null. */
export function draftToInput(draft: ComposerDraft, ledgerId: UUID, digits: number): NewEntryInput {
  if (draft.accountId === null) throw new Error('draft has no account');
  return {
    ledgerId,
    type: draft.type,
    amountMinor: draftAmount(draft, digits),
    categoryId: selectedCategory(draft),
    accountId: draft.accountId,
    toAccountId: draft.type === 'transfer' ? draft.toAccountId : null,
    occurredAt: appLocalToIso(draft.date, draft.time),
    note: draft.note,
  };
}
