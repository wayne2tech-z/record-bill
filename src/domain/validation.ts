import { isMinor } from './money';
import type { Account, Category, EntryType, Ledger, UUID } from './types';

/** Why an entry cannot be saved. The UI maps codes to copy; tests assert on codes. */
export type EntryProblem =
  | 'amount-not-positive'
  | 'amount-not-integer'
  | 'ledger-missing'
  | 'account-missing'
  | 'account-archived'
  | 'account-other-ledger'
  | 'category-required'
  | 'category-missing'
  | 'category-wrong-kind'
  | 'category-not-allowed'
  | 'transfer-needs-target'
  | 'transfer-same-account'
  | 'transfer-not-in-family-ledger'
  | 'target-not-allowed'
  | 'currency-mismatch';

export interface EntryDraft {
  ledgerId: UUID;
  type: EntryType;
  amountMinor: number;
  categoryId: UUID | null;
  accountId: UUID;
  toAccountId: UUID | null;
}

/** Everything the draft refers to, already looked up (undefined = not found). */
export interface EntryContext {
  ledger: Ledger | undefined;
  account: Account | undefined;
  toAccount: Account | undefined;
  category: Category | undefined;
  /**
   * New entries may not use archived accounts. Editing an old entry may keep one,
   * otherwise archiving an account would make its history uneditable.
   */
  allowArchivedAccounts: boolean;
}

export function validateEntryDraft(draft: EntryDraft, ctx: EntryContext): EntryProblem[] {
  const problems: EntryProblem[] = [];

  if (!isMinor(draft.amountMinor)) problems.push('amount-not-integer');
  else if (draft.amountMinor <= 0) problems.push('amount-not-positive');

  const { ledger, account, toAccount, category } = ctx;
  if (!ledger) problems.push('ledger-missing');

  if (!account) problems.push('account-missing');
  else {
    if (account.isArchived && !ctx.allowArchivedAccounts) problems.push('account-archived');
    // Accounts belong to a personal ledger; entries in a family ledger may still
    // reference them, so only personal-ledger entries must match the account's ledger.
    if (ledger?.kind === 'personal' && account.ledgerId !== ledger.id) problems.push('account-other-ledger');
    if (ledger && account.currency !== ledger.baseCurrency) problems.push('currency-mismatch');
  }

  if (draft.type === 'transfer') {
    if (ledger?.kind === 'family') problems.push('transfer-not-in-family-ledger');
    if (draft.categoryId !== null) problems.push('category-not-allowed');
    if (draft.toAccountId === null) problems.push('transfer-needs-target');
    else if (draft.toAccountId === draft.accountId) problems.push('transfer-same-account');
    else if (!toAccount) problems.push('account-missing');
    else {
      if (toAccount.isArchived && !ctx.allowArchivedAccounts) problems.push('account-archived');
      if (ledger && toAccount.ledgerId !== ledger.id) problems.push('account-other-ledger');
    }
  } else {
    if (draft.toAccountId !== null) problems.push('target-not-allowed');
    if (draft.categoryId === null) problems.push('category-required');
    else if (!category || category.ledgerId !== draft.ledgerId) problems.push('category-missing');
    else if (category.kind !== draft.type) problems.push('category-wrong-kind');
  }

  return [...new Set(problems)];
}
