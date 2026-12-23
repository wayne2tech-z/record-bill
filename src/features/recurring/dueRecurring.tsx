import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useServices } from '../../app/services';
import { useToday } from '../../app/today';
import { dueOccurrences } from '../../domain/recurring';
import type { DateKey } from '../../domain/time';
import type { Recurring } from '../../domain/types';
import { runAutoRecurring } from '../../persistence/recurringRepository';
import { useRecurring } from '../../shared/data';
import type { ComposerPreset } from '../entries/composerState';

export interface DueRecurring {
  recurring: Recurring;
  /** The oldest due day: one at a time, so a later day never hides an earlier one. */
  date: DateKey;
  /** Due days after this one, still waiting. */
  more: number;
  /** An 「自动记」 bill that could not be recorded (archived account, deleted category). */
  stuck: boolean;
}

const DueRecurringContext = createContext<DueRecurring[] | null>(null);

/** Bills waiting to be recorded or skipped, oldest first. */
export function useDueRecurring(): DueRecurring[] {
  const due = useContext(DueRecurringContext);
  if (!due) throw new Error('useDueRecurring must be used inside <DueRecurringProvider>');
  return due;
}

/**
 * Records 「自动记」 bills when the app opens, comes back to the front, a new day starts or
 * the bills change, and lists what is waiting: 「提醒我」 bills, and automatic ones that
 * failed. It wraps the whole app, so this happens whichever page is open. Automatic bills
 * are only listed after a run, so they do not flash up before being recorded.
 */
export function DueRecurringProvider({ children }: { children: ReactNode }) {
  const { ctx, ledger } = useServices();
  const today = useToday();
  const recurrings = useRecurring(ctx, ledger.id);
  const [ran, setRan] = useState<{ recurrings: Recurring[]; today: DateKey } | null>(null);

  useEffect(() => {
    if (!recurrings) return;
    let live = true;
    void runAutoRecurring(ctx, ledger.id, today).then(() => {
      if (live) setRan({ recurrings, today });
    });
    return () => {
      live = false;
    };
  }, [ctx, ledger.id, today, recurrings]);

  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === 'visible') void runAutoRecurring(ctx, ledger.id, today);
    };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [ctx, ledger.id, today]);

  const autoRan = ran !== null && ran.recurrings === recurrings && ran.today === today;
  const due: DueRecurring[] = [];
  for (const recurring of recurrings ?? []) {
    const days = dueOccurrences(recurring, today);
    const first = days[0];
    if (first === undefined) continue;
    if (recurring.mode === 'auto' && !autoRan) continue;
    due.push({ recurring, date: first, more: days.length - 1, stuck: recurring.mode === 'auto' });
  }
  due.sort((a, b) => a.date.localeCompare(b.date));

  return <DueRecurringContext.Provider value={due}>{children}</DueRecurringContext.Provider>;
}

/** The composer preset that records a due bill, amount and all filled in. */
export function presetFor(item: DueRecurring): ComposerPreset {
  const { recurring, date } = item;
  return {
    type: recurring.type,
    accountId: recurring.accountId,
    categoryId: recurring.categoryId,
    amountMinor: recurring.amountMinor,
    note: recurring.name,
    date,
    recurring: { id: recurring.id, date },
  };
}
