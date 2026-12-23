import { IonIcon } from '@ionic/react';
import { repeatOutline } from 'ionicons/icons';
import { useServices } from '../../app/services';
import { formatMinor } from '../../domain/money';
import type { DateKey } from '../../domain/time';
import type { Category, UUID } from '../../domain/types';
import { markHandled, recordDue } from '../../persistence/recurringRepository';
import { dateLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { categoryIcon, categoryTone } from '../../shared/icons';
import type { DueBill } from './dueBills';
import '../budgets/budgets.css';
import './recurring.css';

/** The bills waiting on 账单: record, skip, or record them all. */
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
