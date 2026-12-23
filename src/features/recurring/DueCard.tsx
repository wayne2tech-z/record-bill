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
import type { DueRecurring } from './dueRecurring';
import '../budgets/budgets.css';
import './recurring.css';

/** The bills waiting on 账单: record, skip, or record them all. */
export function DueCard({
  due,
  today,
  currency,
  categories,
  onRecord,
}: {
  due: DueRecurring[];
  today: DateKey;
  currency: string;
  categories: ReadonlyMap<UUID, Category>;
  onRecord: (item: DueRecurring) => void;
}) {
  const { ctx } = useServices();
  if (due.length === 0) return null;
  const d = t.recurring.due;
  return (
    <section className="recurring-due" aria-label={d.title(due.length)} data-testid="due-card">
      <header className="recurring-due-h">
        <IonIcon icon={repeatOutline} aria-hidden="true" />
        <span>{d.title(due.length)}</span>
        <button
          type="button"
          className="recurring-due-all"
          onClick={() => {
            void (async () => {
              for (const item of due) await recordDue(ctx, item.recurring.id, today);
            })();
          }}
        >
          {d.recordAll}
        </button>
      </header>
      {due.map((item) => {
        const category = categories.get(item.recurring.categoryId);
        const sub = [d.dueOn(dateLabel(item.date, today)), formatMinor(item.recurring.amountMinor, currency)];
        if (item.more > 0) sub.push(d.more(item.more));
        return (
          <div key={item.recurring.id} className="recurring-due-r" data-testid="due-row">
            <span className={`budget-ic tone-${categoryTone(category?.icon ?? 'other')}`} aria-hidden="true">
              <IonIcon icon={categoryIcon(category?.icon ?? 'other')} />
            </span>
            <span className="recurring-due-main">
              <span className="recurring-due-name">{item.recurring.name || category?.name}</span>
              <span className={`recurring-due-sub num${item.stuck ? ' stuck' : ''}`}>{item.stuck ? d.stuck : sub.join(' · ')}</span>
            </span>
            <button
              type="button"
              className="recurring-due-skip"
              aria-label={`${d.skip} ${item.recurring.name}`}
              onClick={() => {
                void markHandled(ctx, item.recurring.id, item.date);
              }}
            >
              {d.skip}
            </button>
            <button
              type="button"
              className="recurring-due-ok"
              aria-label={`${d.record} ${item.recurring.name}`}
              onClick={() => {
                onRecord(item);
              }}
            >
              {d.record}
            </button>
          </div>
        );
      })}
      <p className="recurring-due-f">{d.hint}</p>
    </section>
  );
}
