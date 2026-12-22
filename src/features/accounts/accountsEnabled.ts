import { useServices } from '../../app/services';
import type { Account } from '../../domain/types';
import { useAccounts, usePreferences } from '../../shared/data';

/**
 * Whether the app shows accounts at all: the 账户 tab, the account picker, 转账, account
 * names on rows and the account filter. With them off, everything is recorded on the
 * default account (现金) and nothing about accounts is shown; the data is unchanged.
 * An explicit setting wins; otherwise accounts appear once there is more than one.
 */
export function accountsEnabled(setting: boolean | null, accounts: readonly Account[]): boolean {
  return setting ?? accounts.filter((a) => !a.isArchived).length > 1;
}

export function useAccountsEnabled(): boolean {
  const { ctx, prefs, personalLedger } = useServices();
  const { multiAccount } = usePreferences(prefs);
  const accounts = useAccounts(ctx, personalLedger.id);
  return accountsEnabled(multiAccount, accounts ?? []);
}
