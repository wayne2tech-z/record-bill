import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useServices } from '../../app/services';
import { useToday } from '../../app/today';
import { dueOccurrences } from '../../domain/recurring';
import type { DateKey } from '../../domain/time';
import type { Recurring } from '../../domain/types';
import { runAutoRecurring } from '../../persistence/recurringRepository';
import { useRecurring } from '../../shared/data';
import type { ComposerPreset } from '../entries/composerState';

export interface DueBill {
  rule: Recurring;
  /** The oldest due day: one at a time, so a later day never hides an earlier one. */
  date: DateKey;
  /** Due days after this one, still waiting. */
  more: number;
  /** An 「自动记」 bill that could not be recorded (archived account, deleted category). */
  stuck: boolean;
}

const DueBillsContext = createContext<DueBill[] | null>(null);

/** Bills waiting to be recorded or skipped, oldest first. */
export function useDueBills(): DueBill[] {
  const bills = useContext(DueBillsContext);
  if (!bills) throw new Error('useDueBills must be used inside <DueBillsProvider>');
  return bills;
}

/**
 * Records 「自动记」 bills when the app opens, comes back to the front, a new day starts or
 * the bills change, and lists what is waiting: 「提醒我」 bills, and automatic ones that
 * failed. It wraps the whole app, so this happens whichever page is open. Automatic bills
 * are only listed after a run, so they do not flash up before being recorded.
 */
export function DueBillsProvider({ children }: { children: ReactNode }) {
  const { ctx, personalLedger: ledger } = useServices();
  const today = useToday();
  const rules = useRecurring(ctx, ledger.id);
  const [ran, setRan] = useState<{ rules: Recurring[]; today: DateKey } | null>(null);

  useEffect(() => {
    if (!rules) return;
    let live = true;
    void runAutoRecurring(ctx, ledger.id, today).then(() => {
      if (live) setRan({ rules, today });
    });
    return () => {
      live = false;
    };
  }, [ctx, ledger.id, today, rules]);

  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === 'visible') void runAutoRecurring(ctx, ledger.id, today);
    };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [ctx, ledger.id, today]);

  const autoRan = ran !== null && ran.rules === rules && ran.today === today;
  const due: DueBill[] = [];
  for (const rule of rules ?? []) {
    const days = dueOccurrences(rule, today);
    const first = days[0];
    if (first === undefined) continue;
    if (rule.mode === 'auto' && !autoRan) continue;
    due.push({ rule, date: first, more: days.length - 1, stuck: rule.mode === 'auto' });
  }
  due.sort((a, b) => a.date.localeCompare(b.date));

  return <DueBillsContext.Provider value={due}>{children}</DueBillsContext.Provider>;
}

/** The composer preset that records a due bill, amount and all filled in. */
export function presetFor(bill: DueBill): ComposerPreset {
  const { rule, date } = bill;
  return {
    type: rule.type,
    accountId: rule.accountId,
    categoryId: rule.categoryId,
    amountMinor: rule.amountMinor,
    note: rule.name,
    date,
    recurring: { id: rule.id, date },
  };
}
