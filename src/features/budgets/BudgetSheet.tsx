import { IonIcon, IonModal } from '@ionic/react';
import { walletOutline } from 'ionicons/icons';
import { useState } from 'react';
import { applyKey, inputToMinor, minorToInput, type KeypadKey } from '../../domain/amountInput';
import type { BudgetHints } from '../../domain/budgets';
import { currencyDigits, formatMinor, formatMinorParts, type Minor } from '../../domain/money';
import type { Category } from '../../domain/types';
import { fitFigure } from '../../shared/fit';
import { t } from '../../shared/i18n';
import { categoryIcon, categoryTone } from '../../shared/icons';
import { KeyboardHint, Keypad, useTypedKeys } from '../entries/Keypad';
import './budgets.css';

export interface BudgetTarget {
  /** Null = the month's total budget. */
  category: Category | null;
  current: Minor | null;
  /** Spent this month, in the category or in all. */
  spent: Minor;
  hints: BudgetHints;
  /** The category budgets added up: offered as a total. */
  allocated: Minor;
}

interface BudgetSheetProps {
  isOpen: boolean;
  target: BudgetTarget | null;
  monthNo: number;
  currency: string;
  /** 0 removes the budget from this month on. */
  onSave: (amount: Minor) => void;
  onClose: () => void;
}

/** Sets one budget, with the same big figure and keypad as 记一笔. */
export function BudgetSheet({ isOpen, target, monthNo, currency, onSave, onClose }: BudgetSheetProps) {
  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onClose}
      className="budget-modal"
      aria-label={t.budget.sheetTitle(target?.category?.name ?? null)}
    >
      {isOpen && target && <Body target={target} monthNo={monthNo} currency={currency} onSave={onSave} onClose={onClose} />}
    </IonModal>
  );
}

function group(text: string): string {
  const [whole = '', fraction] = text.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

function Body({ target, monthNo, currency, onSave, onClose }: { target: BudgetTarget } & Omit<BudgetSheetProps, 'isOpen' | 'target'>) {
  const digits = currencyDigits(currency);
  const { category, current, spent, hints, allocated } = target;
  const [text, setText] = useState(current ? minorToInput(current, digits) : '');
  // An existing amount starts selected: the first digit replaces it instead of adding to it.
  const [selected, setSelected] = useState(current !== null);
  const amount = inputToMinor(text, digits);
  const b = t.budget;

  const press = (key: KeypadKey) => {
    setText((old) => applyKey(selected && key !== 'delete' ? '' : old, key, digits));
    setSelected(false);
  };
  const save = () => {
    if (amount <= 0) return;
    onSave(amount);
    onClose();
  };
  useTypedKeys(press, save);

  // One-tap amounts, rounded up to whole units: a budget of RM 742.30 is nobody's plan.
  const scale = 10 ** digits;
  const chips: { label: string; amount: Minor }[] = [];
  const offer = (label: string, value: Minor | null) => {
    if (value === null || value <= 0) return;
    const rounded = Math.ceil(value / scale) * scale;
    if (!chips.some((c) => c.amount === rounded)) chips.push({ label, amount: rounded });
  };
  offer(b.hintLast, hints.lastMonth);
  offer(b.hintAverage, hints.average);
  if (category === null) offer(b.hintAllocated, allocated);

  const left = amount - spent;
  const symbol = formatMinorParts(0, currency).symbol;
  return (
    <div className="budget-sheet">
      <div className="budget-shead">
        <button type="button" className="composer-cancel" onClick={onClose}>
          {t.common.cancel}
        </button>
        <h2>{b.sheetTitle(category?.name ?? null)}</h2>
        {current !== null ? (
          <button
            type="button"
            className="budget-remove"
            onClick={() => {
              onSave(0);
              onClose();
            }}
          >
            {b.remove}
          </button>
        ) : (
          <span />
        )}
      </div>

      <div className="budget-samount">
        <span className={`budget-sic tone-${category ? categoryTone(category.icon) : 'orange'}`} aria-hidden="true">
          <IonIcon icon={category ? categoryIcon(category.icon) : walletOutline} />
        </span>
        <div className="budget-sfig">
          <div className="composer-amount-label">{b.perMonth}</div>
          <div className="composer-amount-line" data-testid="budget-amount" aria-label={formatMinor(amount, currency)} aria-live="polite">
            <span className="composer-amount-rm">{symbol}</span>
            <span
              className={`composer-amount-num num${text === '' ? ' empty' : ''}${selected ? ' selected' : ''}`}
              style={fitFigure(group(text) || '0', 'min(calc(48 * var(--u)), 60px)', 'min(100vw, 440px) - 150px')}
            >
              {group(text) || '0'}
            </span>
            {!selected && <span className="composer-caret" aria-hidden="true" />}
          </div>
        </div>
      </div>
      <p className={`budget-slive num${amount > 0 && left < 0 ? ' budget-over' : ''}`} data-testid="budget-live">
        {b.spentSoFar(formatMinor(spent, currency))}
        {amount > 0 && `，${left < 0 ? b.overBy(formatMinor(-left, currency)) : b.canSpend(formatMinor(left, currency))}`}
      </p>

      {chips.length > 0 && (
        <div className="composer-sugg" role="group" aria-label={b.hintsLabel}>
          {chips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              className="composer-sugg-chip budget-hint"
              onClick={() => {
                setText(minorToInput(chip.amount, digits));
                setSelected(true);
              }}
            >
              {chip.label} <b className="num">{`${symbol}\u00a0${group(minorToInput(chip.amount, digits))}`}</b>
            </button>
          ))}
        </div>
      )}

      <Keypad
        onKey={press}
        action={
          <button key="action" type="button" className="composer-save" disabled={amount <= 0} onClick={save}>
            <span className="composer-save-label">{b.save}</span>
          </button>
        }
      />
      <p className="budget-snote">{b.editMessage(monthNo)}</p>
      <KeyboardHint action={b.save} />
    </div>
  );
}
