import type { ReactNode } from 'react';
import { IonContent, IonIcon, IonModal } from '@ionic/react';
import { useState } from 'react';
import { CategoryIcon } from '../../shared/CategoryIcon';
import type { EntryFilter } from '../../domain/filter';
import { MoneyError, parseDecimalToMinor, minorToDecimalString } from '../../domain/money';
import type { Account, Category, UUID } from '../../domain/types';
import { t } from '../../shared/i18n';
import { accountIcon } from '../../shared/icons';

interface FilterSheetProps {
  isOpen: boolean;
  filter: EntryFilter;
  categories: readonly Category[];
  /** Empty (accounts off, see accountsEnabled) leaves the 账户 section out. */
  accounts: readonly Account[];
  digits: number;
  onApply: (filter: EntryFilter) => void;
  onClose: () => void;
}

/** Category, account and amount-range filters (the keyword lives in the search bar). */
export function FilterSheet(props: FilterSheetProps) {
  return (
    <IonModal
      isOpen={props.isOpen}
      onDidDismiss={props.onClose}
      // Fully open: at a partial breakpoint the bottom of the sheet (the apply button) is unreachable.
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      className="filter-modal"
      aria-label={t.filter.title}
    >
      {props.isOpen && <FilterBody {...props} />}
    </IonModal>
  );
}

function toggle(list: readonly UUID[], id: UUID): UUID[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function amountInput(minor: number | null | undefined, digits: number): string {
  return minor === null || minor === undefined ? '' : minorToDecimalString(minor, digits);
}

/** "" -> null; "12.5" -> 1250; anything unparsable -> undefined (invalid). */
function parseBound(text: string, digits: number): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  try {
    const minor = parseDecimalToMinor(trimmed, digits);
    return minor >= 0 ? minor : undefined;
  } catch (error) {
    if (error instanceof MoneyError) return undefined;
    throw error;
  }
}

function FilterBody({ filter, categories, accounts, digits, onApply, onClose }: FilterSheetProps) {
  const [categoryIds, setCategoryIds] = useState<UUID[]>([...(filter.categoryIds ?? [])]);
  const [accountIds, setAccountIds] = useState<UUID[]>([...(filter.accountIds ?? [])]);
  const [minText, setMinText] = useState(amountInput(filter.minAmount, digits));
  const [maxText, setMaxText] = useState(amountInput(filter.maxAmount, digits));

  const min = parseBound(minText, digits);
  const max = parseBound(maxText, digits);
  const invalid = min === undefined || max === undefined || (min !== null && max !== null && min > max);
  const expense = categories.filter((c) => c.kind === 'expense');
  const income = categories.filter((c) => c.kind === 'income');

  const chip = (selected: boolean, onClick: () => void, icon: ReactNode, label: string, key: string) => (
    <button key={key} type="button" className={`filter-chip${selected ? ' on' : ''}`} aria-pressed={selected} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <IonContent className="filter-content">
      <div className="filter">
        <div className="filter-head">
          <button
            type="button"
            className="filter-link"
            onClick={() => {
              setCategoryIds([]);
              setAccountIds([]);
              setMinText('');
              setMaxText('');
            }}
          >
            {t.filter.clear}
          </button>
          <h2 className="filter-title">{t.filter.title}</h2>
          <button type="button" className="filter-link" onClick={onClose}>
            {t.common.cancel}
          </button>
        </div>

        <h3 className="filter-sec">{t.filter.categories}</h3>
        <div className="filter-chips">
          {[...expense, ...income].map((c) =>
            chip(
              categoryIds.includes(c.id),
              () => {
                setCategoryIds((ids) => toggle(ids, c.id));
              },
              <CategoryIcon icon={c.icon} />,
              c.kind === 'income' ? `${c.name}（收入）` : c.name,
              c.id,
            ),
          )}
        </div>

        {accounts.length > 0 && (
          <>
            <h3 className="filter-sec">{t.filter.accounts}</h3>
            <div className="filter-chips">
              {accounts.map((a) =>
                chip(
                  accountIds.includes(a.id),
                  () => {
                    setAccountIds((ids) => toggle(ids, a.id));
                  },
                  <IonIcon icon={accountIcon(a.type)} aria-hidden="true" />,
                  a.isArchived ? `${a.name}（${t.filter.archived}）` : a.name,
                  a.id,
                ),
              )}
            </div>
          </>
        )}

        <h3 className="filter-sec">{t.filter.amount}</h3>
        <div className="filter-range">
          <label className="filter-field">
            <span>{t.filter.min}</span>
            <input
              inputMode="decimal"
              placeholder="0"
              value={minText}
              aria-invalid={min === undefined}
              onChange={(e) => {
                setMinText(e.target.value);
              }}
            />
          </label>
          <span className="filter-dash" aria-hidden="true">
            至
          </span>
          <label className="filter-field">
            <span>{t.filter.max}</span>
            <input
              inputMode="decimal"
              placeholder="不限"
              value={maxText}
              aria-invalid={max === undefined}
              onChange={(e) => {
                setMaxText(e.target.value);
              }}
            />
          </label>
        </div>

        <button
          type="button"
          className="filter-apply"
          disabled={invalid}
          onClick={() => {
            if (invalid) return;
            onApply({ ...filter, categoryIds, accountIds, minAmount: min, maxAmount: max });
            onClose();
          }}
        >
          {t.filter.apply}
        </button>
      </div>
    </IonContent>
  );
}
