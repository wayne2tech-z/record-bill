import { IonIcon } from '@ionic/react';
import { repeatOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useServices } from '../../app/services';
import { formatMinor } from '../../domain/money';
import { dueOccurrences } from '../../domain/recurring';
import type { DateKey } from '../../domain/time';
import type { Category, Recurring, UUID } from '../../domain/types';
import { markHandled, recordDue, runAutoRecurring } from '../../persistence/recurringRepository';
import { useRecurring } from '../../shared/data';
import { dateLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { categoryIcon, categoryTone } from '../../shared/icons';
import type { ComposerPreset } from '../entries/composerState';
import '../budgets/budgets.css';
import './recurring.css';

export interface DueBill {
  rule: Recurring;
  /** The oldest due day: one at a time, so a later day never hides an earlier one. */
  date: DateKey;
  /** Due days after this one, still waiting. */
  more: number;
  /** An 「自动记」 bill that could not be recorded (archived account, deleted category). */
  stuck: boolean;
}

/**
 * Records 「自动记」 bills when the app opens, comes back to the front, or the bills
 * change, and lists what is waiting: 「提醒我」 bills, and automatic ones that failed.
 * Automatic bills are only listed after a run, so they do not flash up before being
 * recorded.
 */
export function useDueBills(today: DateKey): DueBill[] {
  const { ctx, personalLedger: ledger } = useServices();
  const rules = useRecurring(ctx, ledger.id);
  const [ranFor, setRanFor] = useState<Recurring[] | null>(null);

  useEffect(() => {
    if (!rules) return;
    let live = true;
    void runAutoRecurring(ctx, ledger.id, today).then(() => {
      if (live) setRanFor(rules);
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

  const due: DueBill[] = [];
  for (const rule of rules ?? []) {
    const days = dueOccurrences(rule, today);
    const first = days[0];
    if (first === undefined) continue;
    if (rule.mode === 'auto' && ranFor !== rules) continue;
    due.push({ rule, date: first, more: days.length - 1, stuck: rule.mode === 'auto' });
  }
  return due.sort((a, b) => a.date.localeCompare(b.date));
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

export function DueCard({
  bills,
  today,
  currency,
  categories,
  onRecord,
}: {
  bills: DueBill[];
  today: DateKey;
  currency: string;
  categories: ReadonlyMap<UUID, Category>;
  onRecord: (bill: DueBill) => void;
}) {
  const { ctx } = useServices();
  if (bills.length === 0) return null;
  const d = t.recurring.due;
  return (
    <section className="due" aria-label={d.title(bills.length)} data-testid="due-card">
      <header className="due-h">
        <IonIcon icon={repeatOutline} aria-hidden="true" />
        <span>{d.title(bills.length)}</span>
        <button
          type="button"
          className="due-all"
          onClick={() => {
            void (async () => {
              for (const bill of bills) await recordDue(ctx, bill.rule.id, today);
            })();
          }}
        >
          {d.recordAll}
        </button>
      </header>
      {bills.map((bill) => {
        const category = categories.get(bill.rule.categoryId);
        const sub = [d.dueOn(dateLabel(bill.date, today)), formatMinor(bill.rule.amountMinor, currency)];
        if (bill.more > 0) sub.push(d.more(bill.more));
        return (
          <div key={bill.rule.id} className="due-r" data-testid="due-row">
            <span className={`bud-ic tone-${categoryTone(category?.icon ?? 'other')}`} aria-hidden="true">
              <IonIcon icon={categoryIcon(category?.icon ?? 'other')} />
            </span>
            <span className="due-main">
              <span className="due-name">{bill.rule.name || category?.name}</span>
              <span className={`due-sub num${bill.stuck ? ' stuck' : ''}`}>{bill.stuck ? d.stuck : sub.join(' · ')}</span>
            </span>
            <button
              type="button"
              className="due-skip"
              aria-label={`${d.skip} ${bill.rule.name}`}
              onClick={() => {
                void markHandled(ctx, bill.rule.id, bill.date);
              }}
            >
              {d.skip}
            </button>
            <button
              type="button"
              className="due-ok"
              aria-label={`${d.record} ${bill.rule.name}`}
              onClick={() => {
                onRecord(bill);
              }}
            >
              {d.record}
            </button>
          </div>
        );
      })}
      <p className="due-f">{d.hint}</p>
    </section>
  );
}
