import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonToolbar } from '@ionic/react';
import { add, repeatOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { formatMinor } from '../../domain/money';
import { indexById } from '../../domain/names';
import { dueOccurrences, monthlyCost, nextOccurrence } from '../../domain/recurring';
import { APP_TIME_ZONE, localDateKey } from '../../domain/time';
import type { Account, Category, Recurring, UUID } from '../../domain/types';
import { useAccounts, useCategories, useRecurring } from '../../shared/data';
import { EmptyState } from '../../shared/EmptyState';

import { t } from '../../shared/i18n';
import { categoryIcon, categoryTone } from '../../shared/icons';
import { useWide } from '../../shared/useWide';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { RecurringEditor } from './RecurringEditor';
import { scheduleLabel } from './schedule';
import '../budgets/budgets.css';
import '../entries/entries.css';
import '../settings/settings.css';
import './recurring.css';

/** 设置 › 固定账单: every recurring bill, expenses then income. */
export function RecurringPage() {
  const { ctx, personalLedger: ledger } = useServices();
  const rules = useRecurring(ctx, ledger.id);
  const categories = indexById(useCategories(ctx, ledger.id) ?? []);
  const accounts = indexById(useAccounts(ctx, ledger.id) ?? []);
  const accountsOn = useAccountsEnabled();
  const wide = useWide();
  const [editing, setEditing] = useState<{ rule?: Recurring } | null>(null);
  const today = localDateKey(ctx.now(), APP_TIME_ZONE);
  const currency = ledger.baseCurrency;

  const expenses = (rules ?? []).filter((r) => r.type === 'expense');
  const incomes = (rules ?? []).filter((r) => r.type === 'income');
  const roughly = expenses.some((r) => r.frequency !== 'monthly');

  const group = (title: string, list: Recurring[]) =>
    list.length > 0 && (
      <>
        <h2 className="rec-sec">{title}</h2>
        <div className="rec-card">
          {list.map((rule) => (
            <Row
              key={rule.id}
              rule={rule}
              today={today}
              currency={currency}
              categories={categories}
              accounts={accounts}
              showAccount={accountsOn && wide}
              onEdit={() => {
                setEditing({ rule });
              }}
            />
          ))}
        </div>
      </>
    );

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar className="sub-toolbar">
          <IonButtons slot="start">
            <IonBackButton defaultHref="/settings" text={t.recurring.back} aria-label={`返回${t.recurring.back}`} />
          </IonButtons>
          <IonButtons slot="end">
            <button
              type="button"
              className="rec-addbtn"
              aria-label={t.recurring.add}
              onClick={() => {
                setEditing({});
              }}
            >
              <IonIcon icon={add} aria-hidden="true" />
            </button>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <h1 className="sub-title">{t.recurring.title}</h1>
        {rules && rules.length === 0 ? (
          <>
            <EmptyState icon={repeatOutline} title={t.recurring.emptyTitle} message={t.recurring.emptyMessage} />
            <div className="rec-emptyadd">
              <button
                type="button"
                className="bud-primary"
                onClick={() => {
                  setEditing({});
                }}
              >
                {t.recurring.add}
              </button>
            </div>
          </>
        ) : (
          <div className="rec">
            {expenses.length > 0 && (
              <div className="rec-sum num" data-testid="recurring-monthly">
                <span>{t.recurring.monthlyCost}</span>
                <b>{`${roughly ? `${t.recurring.roughly} ` : ''}${formatMinor(monthlyCost(expenses), currency)}`}</b>
              </div>
            )}
            {group(t.recurring.expenses, expenses)}
            {group(t.recurring.incomes, incomes)}
            <p className="rec-foot">{t.recurring.foot}</p>
          </div>
        )}
        <RecurringEditor
          isOpen={editing !== null}
          rule={editing?.rule}
          onClose={() => {
            setEditing(null);
          }}
        />
      </IonContent>
    </IonPage>
  );
}

/** 「1月18日」: next dates are never far off, so the year is left out. */
function shortDate(date: string): string {
  return `${String(Number(date.slice(5, 7)))}月${String(Number(date.slice(8, 10)))}日`;
}

function Row({
  rule,
  today,
  currency,
  categories,
  accounts,
  showAccount,
  onEdit,
}: {
  rule: Recurring;
  today: string;
  currency: string;
  categories: ReadonlyMap<UUID, Category>;
  accounts: ReadonlyMap<UUID, Account>;
  showAccount: boolean;
  onEdit: () => void;
}) {
  const category = categories.get(rule.categoryId);
  const waiting = dueOccurrences(rule, today)[0];
  const next = nextOccurrence(rule, today);
  const sub = [
    scheduleLabel(rule),
    waiting ? t.recurring.waiting(shortDate(waiting)) : next ? t.recurring.next(shortDate(next)) : t.recurring.ended,
  ];
  // Room is short on a phone: the account shows in the editor, and here only on wide screens.
  if (showAccount) sub.push(accounts.get(rule.accountId)?.name ?? '');
  const amount = formatMinor(rule.type === 'expense' ? -rule.amountMinor : rule.amountMinor, currency, { sign: 'always' });
  return (
    <button type="button" className="rec-item" data-testid="recurring-row" onClick={onEdit}>
      <span className={`el-ic tone-${categoryTone(category?.icon ?? 'other')}`} aria-hidden="true">
        <IonIcon icon={categoryIcon(category?.icon ?? 'other')} />
      </span>
      <span className="rec-main">
        <span className="rec-name">{rule.name || category?.name}</span>
        <span className="rec-subl num">{sub.filter(Boolean).join(' · ')}</span>
      </span>
      <span className="rec-right">
        <span className={`rec-amt num${rule.type === 'income' ? ' in' : ''}`}>{amount}</span>
        <span className={`rec-mode${rule.mode === 'auto' ? ' auto' : ''}`}>{rule.mode === 'auto' ? t.recurring.modeAuto : t.recurring.modeConfirm}</span>
      </span>
    </button>
  );
}
