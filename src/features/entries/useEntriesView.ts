import { useIonRouter } from '@ionic/react';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { useShownMonth, useToday } from '../../app/today';
import { budgetsForMonth } from '../../domain/budgets';
import { filterEntries, isFilterEmpty, type EntryFilter } from '../../domain/filter';
import { indexById } from '../../domain/names';
import { entriesInMonth, groupByDay } from '../../domain/stats';
import { APP_TIME_ZONE, localMonthKey, monthStartIso, shiftMonth, type DateKey } from '../../domain/time';
import type { Entry } from '../../domain/types';
import { useAccounts, useBudgets, useCategories, useFirstEntryAt, useLedgerEntriesSince } from '../../shared/data';
import { useWide } from '../../shared/useWide';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { useDueRecurring } from '../recurring/dueRecurring';
import { useNewEntry } from './NewEntry';
import { useEntryActions } from './useEntryActions';

/** Everything the 账单 page knows and can do; the phone and desktop layouts only draw it. */
export type EntriesView = ReturnType<typeof useEntriesView>;

export function useEntriesView() {
  const { ctx, ledger } = useServices();
  const categories = useCategories(ctx, ledger.id);
  const accounts = useAccounts(ctx, ledger.id);
  const accountsOn = useAccountsEnabled();
  const budgets = useBudgets(ctx, ledger.id);
  const router = useIonRouter();
  const wide = useWide();
  // State, not a ref: the card modal needs the page element as a render-time prop.
  const [page, setPage] = useState<HTMLElement | null>(null);

  const today = useToday();
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useShownMonth(today);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState<EntryFilter>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);
  // Wide screens: a day picked in the month calendar narrows the list to that day.
  const [pickedDay, setPickedDay] = useState<DateKey | null>(null);

  const currency = ledger.baseCurrency;
  const searching = searchOpen || !isFilterEmpty(filter);

  // Startup reads only this month and last (the summary compares the two). Older months and
  // search need everything; once asked for, keep everything loaded rather than re-reading.
  const needAll = searching || month < currentMonth;
  const [wantAll, setWantAll] = useState(false);
  if (needAll && !wantAll) setWantAll(true);
  const loaded = useLedgerEntriesSince(ctx, ledger.id, wantAll ? null : monthStartIso(shiftMonth(currentMonth, -1)));
  const ready = loaded !== undefined && (loaded.since === null || !needAll);
  // Until the older entries arrive, keep showing the month that is already loaded, so the
  // screen does not flash 「没有记账」 on the way to an earlier month.
  const [shownMonth, setShownMonth] = useState(month);
  if (ready && shownMonth !== month) setShownMonth(month);
  const all = loaded?.entries ?? [];
  const firstEntryAt = useFirstEntryAt(ctx, ledger.id) ?? null;
  const hasEntries = firstEntryAt !== null;
  const shown = searching ? (ready ? filterEntries(all, filter) : []) : entriesInMonth(all, shownMonth, APP_TIME_ZONE);
  const days = groupByDay(shown, APP_TIME_ZONE);
  const day = wide && !searching && pickedDay?.startsWith(shownMonth) ? pickedDay : null;
  const listDays = day ? days.filter((d) => d.date === day) : days;
  const categoryById = indexById(categories ?? []);
  const accountById = indexById(accounts ?? []);
  const budget = budgetsForMonth(budgets ?? [], ledger.id, shownMonth).total;
  const due = useDueRecurring();
  const openBudget = () => {
    router.push(`/entries/budget/${shownMonth}`);
  };

  const changeMonth = (delta: number) => {
    setMonth((m) => shiftMonth(m, delta));
    setPickedDay(null);
  };

  const showSaved = (saved: Entry, isNew: boolean) => {
    // 「刚记下」 marks new entries only; an edit is not a new record.
    if (isNew) setFreshId(saved.id);
    // Show the month the entry landed in, e.g. after back-dating to last month.
    if (!searching) setMonth(localMonthKey(saved.occurredAt, APP_TIME_ZONE));
  };
  const actions = useEntryActions({
    page,
    onSaved: showSaved,
  });
  // Added with the plus in the tab bar, here or on another tab.
  const { lastAdded } = useNewEntry();
  const [seenAdded, setSeenAdded] = useState<typeof lastAdded>(null);
  if (lastAdded && lastAdded !== seenAdded) {
    setSeenAdded(lastAdded);
    showSaved(lastAdded.entry, true);
  }

  return {
    wide,
    setPage,
    today,
    currentMonth,
    month,
    shownMonth,
    changeMonth,
    searching,
    searchOpen,
    setSearchOpen,
    filter,
    setFilter,
    filterOpen,
    setFilterOpen,
    ready,
    all,
    shown,
    days,
    listDays,
    day,
    setPickedDay,
    freshId,
    currency,
    categories,
    categoryById,
    accounts,
    accountById,
    accountsOn,
    budget,
    openBudget,
    due,
    firstEntryAt,
    hasEntries,
    actions,
  };
}
