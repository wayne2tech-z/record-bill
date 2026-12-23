import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonToolbar } from '@ionic/react';
import { chevronForward, createOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useServices } from '../../app/services';
import { useToday } from '../../app/today';
import { budgetHints, budgetPace, budgetsForMonth, spentByCategory } from '../../domain/budgets';
import { formatMinor, formatMinorParts, sumMinor, type Minor } from '../../domain/money';
import { entriesInMonth, monthTotals } from '../../domain/stats';
import { APP_TIME_ZONE, daysInMonth, monthStartIso, shiftMonth } from '../../domain/time';
import type { Category } from '../../domain/types';
import { setBudget } from '../../persistence/budgetRepository';
import { useBudgets, useCategories, useLedgerEntriesSince } from '../../shared/data';
import { fitFigure } from '../../shared/fit';
import { formatRoughly } from '../../shared/format';
import { t } from '../../shared/i18n';
import { categoryIcon, categoryTone } from '../../shared/icons';
import { BudgetBar } from './BudgetBar';
import { BudgetRing } from './BudgetRing';
import { BudgetSheet, type BudgetTarget } from './BudgetSheet';
import '../settings/settings.css';
import './budgets.css';

/** 账单 › 预算: what is left this month, then every expense category, with a budget or without. */
export function BudgetPage() {
  const { month = '' } = useParams();
  const { ctx, ledger } = useServices();
  const currency = ledger.baseCurrency;
  const budgets = useBudgets(ctx, ledger.id);
  const categories = useCategories(ctx, ledger.id);
  // Three months back, for 「上个月」 and 「近 3 个月平均」 in the sheet.
  const loaded = useLedgerEntriesSince(ctx, ledger.id, monthStartIso(shiftMonth(month, -3)));
  const [target, setTarget] = useState<BudgetTarget | null>(null);
  const [open, setOpen] = useState(false);

  const today = useToday();
  const monthNo = Number(month.slice(5, 7));
  const tick = today.startsWith(month) ? Number(today.slice(8, 10)) / daysInMonth(month) : null;
  const all = loaded?.entries ?? [];
  const monthEntries = entriesInMonth(all, month, APP_TIME_ZONE);
  const spent = monthTotals(monthEntries, month, APP_TIME_ZONE).expense;
  const spentByCat = spentByCategory(monthEntries);
  const set = budgetsForMonth(budgets ?? [], ledger.id, month);
  const expenses = (categories ?? []).filter((c) => c.kind === 'expense');
  const withBudget = expenses.filter((c) => set.byCategory.has(c.id));
  // The ones money goes to first: they are the ones worth a budget.
  const withoutBudget = expenses
    .filter((c) => !set.byCategory.has(c.id) && !c.isHidden)
    .sort((a, b) => (spentByCat.get(b.id) ?? 0) - (spentByCat.get(a.id) ?? 0));
  const allocated = sumMinor(withBudget.map((c) => set.byCategory.get(c.id) ?? 0));

  const edit = (category: Category | null) => {
    setTarget({
      category,
      current: category ? (set.byCategory.get(category.id) ?? null) : set.total,
      spent: category ? (spentByCat.get(category.id) ?? 0) : spent,
      hints: budgetHints(all, month, category?.id ?? null, APP_TIME_ZONE),
      allocated,
    });
    setOpen(true);
  };

  const spare = set.total === null ? null : set.total - allocated;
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
        <h1 className="sub-title">{t.budget.title(monthNo)}</h1>
        {/* Nothing until all is loaded, or 「还没设总预算」 would flash for someone who has one. */}
        <div className="budget" hidden={!budgets || !categories || !loaded}>
          <Overview
            total={set.total}
            spent={spent}
            month={month}
            today={today}
            tick={tick}
            currency={currency}
            onEdit={() => {
              edit(null);
            }}
          />

          {withBudget.length > 0 && (
            <>
              <h2 className="budget-sec">
                {t.budget.categories}
                {spare !== null && (
                  <span className={`num${spare < 0 ? ' budget-over' : ''}`}>
                    {spare < 0 ? t.budget.overAllocated(formatMinor(-spare, currency)) : t.budget.unallocated(formatMinor(spare, currency))}
                  </span>
                )}
              </h2>
              <div className="budget-card">
                {withBudget.map((category) => (
                  <SetRow
                    key={category.id}
                    category={category}
                    spent={spentByCat.get(category.id) ?? 0}
                    cap={set.byCategory.get(category.id) ?? 0}
                    tick={tick}
                    currency={currency}
                    onEdit={() => {
                      edit(category);
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {withoutBudget.length > 0 && (
            <>
              <h2 className="budget-sec">
                {withBudget.length > 0 ? t.budget.notSet : t.budget.categories}
                <span>{t.budget.categoriesHint}</span>
              </h2>
              <div className="budget-card">
                {withoutBudget.map((category) => {
                  const used = spentByCat.get(category.id) ?? 0;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      className="budget-row unset"
                      data-testid="budget-unset"
                      onClick={() => {
                        edit(category);
                      }}
                    >
                      <Disc category={category} />
                      <span className="budget-line">
                        <b>{category.name}</b>
                        {used > 0 && <span className="budget-sub num">{t.budget.spentShort(formatMinor(used, currency))}</span>}
                      </span>
                      <span className="budget-go">
                        {t.budget.set}
                        <IonIcon icon={chevronForward} aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <p className="budget-foot">{t.budget.foot}</p>
        </div>

        <BudgetSheet
          isOpen={open}
          target={target}
          monthNo={monthNo}
          currency={currency}
          onSave={(amount) => {
            if (target) void setBudget(ctx, ledger.id, month, target.category?.id ?? null, amount);
          }}
          onClose={() => {
            setOpen(false);
          }}
        />
      </IonContent>
    </IonPage>
  );
}

function Overview({
  total,
  spent,
  month,
  today,
  tick,
  currency,
  onEdit,
}: {
  total: Minor | null;
  spent: Minor;
  month: string;
  today: string;
  tick: number | null;
  currency: string;
  onEdit: () => void;
}) {
  const b = t.budget;
  if (total === null) {
    return (
      <div className="budget-card budget-hero">
        <BudgetRing percent={null} tick={null} />
        <div className="budget-hmain">
          <b className="budget-htitle">{b.noTotal}</b>
          <p>{b.noTotalHint}</p>
          <button type="button" className="budget-primary" onClick={onEdit}>
            {b.setTotal}
          </button>
        </div>
      </div>
    );
  }
  const pace = budgetPace(spent, total, month, today);
  const over = pace.left < 0;
  const big = formatMinorParts(Math.abs(pace.left), currency);
  return (
    <div className="budget-card" data-testid="budget-total">
      <div className="budget-hero">
        <BudgetRing percent={pace.percent} tick={tick} />
        <div className="budget-hmain">
          <span className="budget-lab">{over ? b.overLabel : b.leftLabel}</span>
          <span className={`budget-bigline${over ? ' budget-over' : ''}`}>
            <span className="budget-rm">{big.symbol}</span>
            <span className="budget-big num" style={fitFigure(big.number, 'min(calc(34 * var(--u)), 44px)', 'min(100vw, 720px) - 214px')}>
              {big.number}
            </span>
          </span>
          {pace.daysLeft > 0 && (
            <span className="budget-sub num">
              {pace.spendablePerDay !== null
                ? b.spendablePerDay(pace.daysLeft, formatRoughly(pace.spendablePerDay, currency))
                : b.daysLeft(pace.daysLeft)}
            </span>
          )}
        </div>
      </div>
      <div className="budget-facts">
        <button type="button" className="budget-fact" aria-label={`${b.editTotal} ${formatMinor(total, currency)}`} onClick={onEdit}>
          <span className="budget-lab">{b.totalName}</span>
          <span className="budget-factv num">
            {formatMinor(total, currency)}
            <IonIcon icon={createOutline} aria-hidden="true" />
          </span>
        </button>
        <div className="budget-fact">
          <span className="budget-lab">{b.spentLabel}</span>
          <span className="budget-factv num">{formatMinor(spent, currency)}</span>
        </div>
      </div>
    </div>
  );
}

function Disc({ category }: { category: Category }) {
  return (
    <span className={`budget-ic tone-${categoryTone(category.icon)}`} aria-hidden="true">
      <IonIcon icon={categoryIcon(category.icon)} />
    </span>
  );
}

function SetRow({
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
    <button type="button" className="budget-row" data-testid="budget-row" onClick={onEdit}>
      <Disc category={category} />
      <span className="budget-main">
        <span className="budget-line">
          <b>{category.name}</b>
          <span className="budget-sub num">{percent}%</span>
          <span className={`budget-left num${over ? ' budget-over' : ''}`}>
            {over ? t.budget.overBy(formatMinor(spent - cap, currency)) : t.budget.leftShort(formatMinor(cap - spent, currency))}
          </span>
        </span>
        <BudgetBar percent={percent} tick={tick} thin />
        <span className="budget-sub num">{t.budget.capAndSpent(formatMinor(cap, currency), formatMinor(spent, currency))}</span>
      </span>
    </button>
  );
}
