import { useLiveQuery } from 'dexie-react-hooks';
import { useState, useSyncExternalStore } from 'react';
import type { Account, Budget, Category, Entry, IsoDateTime, Recurring, UUID } from '../domain/types';
import { listBudgets } from '../persistence/budgetRepository';
import { listRecurring } from '../persistence/recurringRepository';
import { listAccounts } from '../persistence/accountRepository';
import { listCategories } from '../persistence/categoryRepository';
import type { RepoContext } from '../persistence/context';
import { firstLiveEntryAt, listAllLiveEntries, listLiveEntries } from '../persistence/entryRepository';
import type { Preferences, PreferenceStore } from '../persistence/preferences';

/**
 * Live views of the database: components re-render automatically after any write,
 * so the list, balances and stats update the moment an entry is saved.
 * `undefined` means "still loading".
 */

export function useLedgerEntries(ctx: RepoContext, ledgerId: UUID): Entry[] | undefined {
  return useLiveQuery(() => listLiveEntries(ctx, ledgerId), [ctx, ledgerId]);
}

/** Entries at or after `since` (null: all of them), tagged with the range they cover. */
export interface EntriesWindow {
  since: IsoDateTime | null;
  entries: Entry[];
}

/**
 * Like useLedgerEntries, but reads only from `since` on: the bills screen opens on this
 * month and last, so with years of entries it need not load them all to start up.
 * When `since` changes, the previous result is returned until the new one arrives,
 * so the screen never flashes empty; check `since` to see what the result covers.
 */
export function useLedgerEntriesSince(ctx: RepoContext, ledgerId: UUID, since: IsoDateTime | null): EntriesWindow | undefined {
  const result = useLiveQuery(
    async (): Promise<EntriesWindow> => ({ since, entries: await listLiveEntries(ctx, ledgerId, since) }),
    [ctx, ledgerId, since],
  );
  const [kept, setKept] = useState(result);
  if (result !== undefined && result !== kept) setKept(result);
  return result ?? kept;
}

/** When bookkeeping began: the oldest live entry, or null without entries (cheap: reads only that one). */
export function useFirstEntryAt(ctx: RepoContext, ledgerId: UUID): IsoDateTime | null | undefined {
  return useLiveQuery(() => firstLiveEntryAt(ctx, ledgerId), [ctx, ledgerId]);
}

/** Every live entry across ledgers; account balances need all of them. */
export function useAllEntries(ctx: RepoContext): Entry[] | undefined {
  return useLiveQuery(() => listAllLiveEntries(ctx), [ctx]);
}

export function useAccounts(ctx: RepoContext, ledgerId: UUID): Account[] | undefined {
  return useLiveQuery(() => listAccounts(ctx, ledgerId), [ctx, ledgerId]);
}

export function useCategories(ctx: RepoContext, ledgerId: UUID): Category[] | undefined {
  return useLiveQuery(() => listCategories(ctx, ledgerId), [ctx, ledgerId]);
}

export function useBudgets(ctx: RepoContext, ledgerId: UUID): Budget[] | undefined {
  return useLiveQuery(() => listBudgets(ctx, ledgerId), [ctx, ledgerId]);
}

export function useRecurring(ctx: RepoContext, ledgerId: UUID): Recurring[] | undefined {
  return useLiveQuery(() => listRecurring(ctx, ledgerId), [ctx, ledgerId]);
}

/**
 * Device preferences that re-render on change. The snapshot is the raw stored JSON
 * (a stable string), parsed per render, so React sees no change unless the data changed.
 */
export function usePreferences(prefs: PreferenceStore): Preferences {
  useSyncExternalStore(
    (onChange) => prefs.subscribe(onChange),
    () => JSON.stringify(prefs.read()),
  );
  return prefs.read();
}
