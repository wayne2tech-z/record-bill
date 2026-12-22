import {
  IonActionSheet,
  IonAlert,
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonToolbar,
} from '@ionic/react';
import { add } from 'ionicons/icons';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useServices } from '../../app/services';
import { budgetsForMonth, spentByCategory } from '../../domain/budgets';
import { currencyDigits, formatMinor, formatMinorParts, minorToDecimalString, parseDecimalToMinor, type Minor } from '../../domain/money';
import { entriesInMonth, monthTotals } from '../../domain/stats';
import { APP_TIME_ZONE, daysInMonth, localDateKey, monthStartIso } from '../../domain/time';
import type { Category, UUID } from '../../domain/types';
import { setBudget } from '../../persistence/budgetRepository';
import { useBudgets, useCategories, useLedgerEntriesSince } from '../../shared/data';
import { t } from '../../shared/i18n';
import { categoryIcon, categoryTone } from '../../shared/icons';
import { BudgetBar } from './BudgetBar';
import '../settings/settings.css';
import './budgets.css';

interface Editing {
  categoryId: UUID | null;
  name: string;
  current: Minor | null;
}

/** 账单 › 预算: the month's total budget and the optional per-category ones. */
export function BudgetPage() {
  const { month = '' } = useParams();
  const { ctx, personalLedger: ledger } = useServices();
  const currency = ledger.baseCurrency;
  const digits = currencyDigits(currency);
  const budgets = useBudgets(ctx, ledger.id);
  const categories = useCategories(ctx, ledger.id);
  const loaded = useLedgerEntriesSince(ctx, ledger.id, monthStartIso(month));
  const [editing, setEditing] = useState<Editing | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [picking, setPicking] = useState(false);
  // Picked in the action sheet; the amount dialog opens once the sheet has gone, so the
  // two overlays never overlap.
  const [picked, setPicked] = useState<Category | null>(null);

  const today = localDateKey(ctx.now(), APP_TIME_ZONE);
  const monthNo = Number(month.slice(5, 7));
  const tick = today.startsWith(month) ? Number(today.slice(8, 10)) / daysInMonth(month) : null;
  const monthEntries = entriesInMonth(loaded?.entries ?? [], month, APP_TIME_ZONE);
  const spent = monthTotals(monthEntries, month, APP_TIME_ZONE).expense;
  const spentByCat = spentByCategory(monthEntries);
  const set = budgetsForMonth(budgets ?? [], ledger.id, month);
  const expenseCategories = (categories ?? []).filter((c) => c.kind === 'expense');
  const withBudget = expenseCategories.filter((c) => set.byCategory.has(c.id));
  const withoutBudget = expenseCategories.filter((c) => !set.byCategory.has(c.id) && !c.isHidden);

  const edit = (categoryId: UUID | null, name: string, current: Minor | null) => {
    setInvalid(false);
    setEditing({ categoryId, name, current });
  };
  const save = (text: string): boolean => {
    if (!editing) return true;
    let amount: Minor;
    try {
      amount = parseDecimalToMinor(text.replace(/RM|,|\s/gi, '') || '0', digits);
    } catch {
      setInvalid(true);
      return false;
    }
    if (amount < 0) {
      setInvalid(true);
      return false;
    }
    void setBudget(ctx, ledger.id, month, editing.categoryId, amount);
    return true;
  };

  const total = set.total;
  const totalParts = formatMinorParts(total ?? 0, currency);
  const percent = total ? Math.round((spent * 100) / total) : 0;

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar className="sub-toolbar">
          <IonButtons slot="start">
            <IonBackButton defaultHref="/entries" text={t.budget.back} aria-label={`返回${t.budget.back}`} />
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <h1 className="sub-title">{t.budget.title}</h1>
        {/* Nothing until all is loaded, or 「还没设总预算」 would flash for someone who has one. */}
        <div className="bud" hidden={!budgets || !categories || !loaded}>
          {total !== null ? (
            <button
              type="button"
              className="bud-card bud-total"
              data-testid="budget-total"
              onClick={() => {
                edit(null, t.budget.totalName, total);
              }}
            >
              <span className="bud-lab">{t.budget.totalTitle(monthNo)}</span>
              <span className="bud-bigline">
                <span className="bud-rm">{totalParts.symbol}</span>
                <span className="bud-big num">{totalParts.number}</span>
              </span>
              <BudgetBar percent={percent} tick={tick} />
              <span className="bud-proglab num">
                <span>{t.budget.spentOf(formatMinor(spent, currency), percent)}</span>
                <span className={spent > total ? 'bud-over' : ''}>
                  {spent > total ? t.budget.overBy(formatMinor(spent - total, currency)) : t.budget.canSpend(formatMinor(total - spent, currency))}
                </span>
              </span>
            </button>
          ) : (
            <div className="bud-card bud-empty">
              <span className="bud-lab">{t.budget.noTotal}</span>
              <p>{t.budget.noTotalHint}</p>
              <button
                type="button"
                className="bud-primary"
                onClick={() => {
                  edit(null, t.budget.totalName, null);
                }}
              >
                {t.budget.setTotal}
              </button>
            </div>
          )}

          <h2 className="bud-sec">
            {t.budget.categories}
            <span>{t.budget.categoriesHint}</span>
          </h2>
          <div className="bud-card bud-list">
            {withBudget.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                spent={spentByCat.get(category.id) ?? 0}
                cap={set.byCategory.get(category.id) ?? 0}
                tick={tick}
                currency={currency}
                onEdit={() => {
                  edit(category.id, category.name, set.byCategory.get(category.id) ?? null);
                }}
              />
            ))}
            {withoutBudget.length > 0 && (
              <button
                type="button"
                className="bud-add"
                onClick={() => {
                  setPicking(true);
                }}
              >
                <IonIcon icon={add} aria-hidden="true" />
                {t.budget.addCategory}
              </button>
            )}
          </div>
          <p className="bud-foot">{t.budget.foot}</p>
        </div>

        <IonActionSheet
          isOpen={picking}
          header={t.budget.pickCategory}
          buttons={[
            ...withoutBudget.map((category) => ({
              text: category.name,
              handler: () => {
                setPicked(category);
              },
            })),
            { text: t.common.cancel, role: 'cancel' },
          ]}
          onDidDismiss={() => {
            setPicking(false);
            if (picked) edit(picked.id, picked.name, null);
            setPicked(null);
          }}
        />
        <IonAlert
          isOpen={editing !== null}
          header={editing?.name ?? ''}
          message={invalid ? t.budget.invalid : t.budget.editMessage(monthNo)}
          inputs={[
            {
              name: 'amount',
              type: 'text',
              placeholder: t.budget.amountPlaceholder,
              value: editing?.current ? minorToDecimalString(editing.current, digits) : '',
              attributes: { inputmode: 'decimal', 'aria-label': t.budget.amountPlaceholder },
            },
          ]}
          buttons={[
            { text: t.common.cancel, role: 'cancel' },
            ...(editing?.current
              ? [
                  {
                    text: t.budget.remove,
                    role: 'destructive',
                    handler: () => save('0'),
                  },
                ]
              : []),
            {
              text: t.budget.save,
              handler: (values: { amount?: string }) => save(values.amount ?? ''),
            },
          ]}
          // Ready to type. Ionic focuses the dialog frame itself right after this event, so wait a turn.
          onDidPresent={(e) => {
            const input = (e.target as HTMLElement).querySelector('input');
            setTimeout(() => input?.focus(), 0);
          }}
          onDidDismiss={() => {
            setEditing(null);
          }}
        />
      </IonContent>
    </IonPage>
  );
}

function CategoryRow({
  category,
  spent,
  cap,
  tick,
  currency,
  onEdit,
}: {
  category: Category;
  spent: Minor;
  cap: Minor;
  tick: number | null;
  currency: string;
  onEdit: () => void;
}) {
  const percent = cap > 0 ? Math.round((spent * 100) / cap) : 0;
  const over = spent > cap;
  return (
    <button type="button" className="bud-row" data-testid="budget-row" onClick={onEdit}>
      <span className={`bud-ic tone-${categoryTone(category.icon)}`} aria-hidden="true">
        <IonIcon icon={categoryIcon(category.icon)} />
      </span>
      <span className="bud-main">
        <span className="bud-line">
          <b>{category.name}</b>
          <span className={`num${over ? ' bud-over' : ''}`}>
            {formatMinor(spent, currency)} <em>/ {formatMinor(cap, currency)}</em>
          </span>
        </span>
        <BudgetBar percent={percent} tick={tick} thin />
        <span className={`bud-sub num${over ? ' bud-over' : ''}`}>
          {over ? t.budget.overBy(formatMinor(spent - cap, currency)) : t.budget.canSpend(formatMinor(cap - spent, currency))}
        </span>
      </span>
    </button>
  );
}
