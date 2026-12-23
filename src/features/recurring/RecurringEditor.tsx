import { IonActionSheet, IonAlert, IonContent, IonDatetime, IonIcon, IonModal, IonSegment, IonSegmentButton } from '@ionic/react';
import { calendarOutline, chevronForward } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { useToday } from '../../app/today';
import { currencyDigits, minorToDecimalString, MoneyError, parseDecimalToMinor } from '../../domain/money';
import { nextOccurrence } from '../../domain/recurring';
import type { DateKey } from '../../domain/time';
import type { Account, Category, Recurring, RecurringFrequency, RecurringMode } from '../../domain/types';
import { RepoError } from '../../persistence/context';
import { addRecurring, deleteRecurring, updateRecurring } from '../../persistence/recurringRepository';
import { useAccounts, useCategories } from '../../shared/data';
import { dateLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { accountIcon, categoryIcon } from '../../shared/icons';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { scheduleLabel } from './schedule';
import '../accounts/accounts.css';
import '../entries/entries.css';
import './recurring.css';

interface RecurringEditorProps {
  isOpen: boolean;
  /** The bill being edited; undefined to add one. */
  rule?: Recurring;
  onClose: () => void;
}

export function RecurringEditor({ isOpen, rule, onClose }: RecurringEditorProps) {
  const { ctx, personalLedger: ledger } = useServices();
  const categories = useCategories(ctx, ledger.id);
  const accounts = useAccounts(ctx, ledger.id);
  const e = t.recurring.editor;
  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onClose}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      className="rec-editor-modal"
      aria-label={rule ? e.titleEdit : e.titleNew}
    >
      {isOpen && categories && accounts && <EditorBody rule={rule} categories={categories} accounts={accounts} onClose={onClose} />}
    </IonModal>
  );
}

const FREQUENCIES: RecurringFrequency[] = ['weekly', 'monthly', 'yearly'];

function EditorBody({
  rule,
  categories,
  accounts,
  onClose,
}: {
  rule?: Recurring;
  categories: Category[];
  accounts: Account[];
  onClose: () => void;
}) {
  const { ctx, personalLedger: ledger } = useServices();
  const accountsOn = useAccountsEnabled();
  const digits = currencyDigits(ledger.baseCurrency);
  const today = useToday();
  const active = accounts.filter((a) => !a.isArchived || a.id === rule?.accountId);
  const e = t.recurring.editor;

  const [type, setType] = useState<'expense' | 'income'>(rule?.type ?? 'expense');
  const [amountText, setAmountText] = useState(rule ? minorToDecimalString(rule.amountMinor, digits) : '');
  const [name, setName] = useState(rule?.name ?? '');
  const [categoryByType, setCategoryByType] = useState<Record<'expense' | 'income', string | null>>({
    expense: rule?.type === 'expense' ? rule.categoryId : null,
    income: rule?.type === 'income' ? rule.categoryId : null,
  });
  const [accountId, setAccountId] = useState(rule?.accountId ?? active[0]?.id ?? '');
  const [frequency, setFrequency] = useState<RecurringFrequency>(rule?.frequency ?? 'monthly');
  // Editing: the schedule's next day reads more naturally than the original start.
  const [startDate, setStartDate] = useState<DateKey>(rule ? (nextOccurrence(rule, today) ?? rule.startDate) : today);
  const [endDate, setEndDate] = useState<DateKey | null>(rule?.endDate ?? null);
  const [mode, setMode] = useState<RecurringMode>(rule?.mode ?? 'confirm');
  const [picker, setPicker] = useState<'start' | 'end' | 'end-menu' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  let amount: number | null = null;
  try {
    const typed = parseDecimalToMinor(amountText.replace(/,/g, '') || '0', digits);
    amount = typed > 0 ? typed : null;
  } catch (err) {
    if (!(err instanceof MoneyError)) throw err;
  }
  const categoryId = categoryByType[type];
  const shown = categories.filter((c) => c.kind === type && (!c.isHidden || c.id === categoryId));
  const canSave = amount !== null && categoryId !== null && accountId !== '' && !saving;

  async function save() {
    if (!canSave || amount === null) return;
    setSaving(true);
    const category = categories.find((c) => c.id === categoryId);
    const input = {
      ledgerId: ledger.id,
      type,
      amountMinor: amount,
      categoryId,
      accountId,
      name: name.trim() || (category?.name ?? ''),
      frequency,
      // Editing keeps the original anchor unless the user moved the date.
      startDate:
        rule && startDate === (nextOccurrence(rule, today) ?? rule.startDate) && frequency === rule.frequency ? rule.startDate : startDate,
      endDate: endDate !== null && endDate < startDate ? startDate : endDate,
      mode,
    };
    try {
      if (rule) await updateRecurring(ctx, rule.id, input, today);
      else await addRecurring(ctx, input, today);
      onClose();
    } catch (err) {
      if (!(err instanceof RepoError)) throw err;
      setError(true);
      setSaving(false);
    }
  }

  return (
    <IonContent className="acced-content">
      <form
        className="acced"
        onSubmit={(ev) => {
          ev.preventDefault();
          void save();
        }}
      >
        <div className="acced-head">
          <button type="button" className="acced-link" onClick={onClose}>
            {t.common.cancel}
          </button>
          <h2 className="acced-title">{rule ? e.titleEdit : e.titleNew}</h2>
          <button type="submit" className="acced-link strong" disabled={!canSave}>
            {e.save}
          </button>
        </div>

        <IonSegment
          className="rec-seg"
          value={type}
          onIonChange={(ev) => {
            const v = ev.detail.value;
            if (v === 'expense' || v === 'income') setType(v);
          }}
        >
          <IonSegmentButton value="expense">{t.composer.types.expense}</IonSegmentButton>
          <IonSegmentButton value="income">{t.composer.types.income}</IonSegmentButton>
        </IonSegment>

        <label className="acced-field">
          <span>{e.amount}</span>
          <div className="acced-amount">
            <span className="acced-rm">RM</span>
            <input
              inputMode="decimal"
              placeholder="0.00"
              value={amountText}
              aria-invalid={amountText !== '' && amount === null}
              onChange={(ev) => {
                setAmountText(ev.target.value);
              }}
            />
          </div>
        </label>

        <label className="acced-field">
          <span>{e.name}</span>
          <input
            value={name}
            placeholder={e.namePlaceholder}
            maxLength={40}
            autoComplete="off"
            onChange={(ev) => {
              setName(ev.target.value);
            }}
          />
        </label>

        <div className="acced-field" role="radiogroup" aria-label={e.category}>
          <span>{e.category}</span>
          <div className="flt-chips">
            {shown.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === categoryId}
                className={`flt-chip${c.id === categoryId ? ' on' : ''}`}
                onClick={() => {
                  setCategoryByType((prev) => ({ ...prev, [type]: c.id }));
                }}
              >
                <IonIcon icon={categoryIcon(c.icon)} aria-hidden="true" />
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {(accountsOn || active.length > 1) && (
          <div className="acced-field" role="radiogroup" aria-label={e.account}>
            <span>{e.account}</span>
            <div className="flt-chips">
              {active.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={a.id === accountId}
                  className={`flt-chip${a.id === accountId ? ' on' : ''}`}
                  onClick={() => {
                    setAccountId(a.id);
                  }}
                >
                  <IonIcon icon={accountIcon(a.type)} aria-hidden="true" />
                  {a.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="acced-field">
          <span>{e.repeat}</span>
          <div className="rec-freq" role="radiogroup" aria-label={e.repeat}>
            {FREQUENCIES.map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={f === frequency}
                className={`rec-freq-b${f === frequency ? ' on' : ''}`}
                onClick={() => {
                  setFrequency(f);
                }}
              >
                {e.frequency[f]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="rec-row"
            onClick={() => {
              setPicker('start');
            }}
          >
            <span className="rec-row-k">{rule ? e.nextDate : e.firstDate}</span>
            <span className="rec-row-v num">
              {dateLabel(startDate, today)}
              <em>{scheduleLabel({ frequency, startDate })}</em>
            </span>
            <IonIcon icon={chevronForward} aria-hidden="true" />
          </button>
          {startDate < today && <small>{e.firstHint}</small>}
          <button
            type="button"
            className="rec-row"
            onClick={() => {
              setPicker('end-menu');
            }}
          >
            <span className="rec-row-k">{e.end}</span>
            <span className="rec-row-v num">{endDate === null ? e.endNever : dateLabel(endDate, today)}</span>
            <IonIcon icon={chevronForward} aria-hidden="true" />
          </button>
        </div>

        <div className="acced-field" role="radiogroup" aria-label={e.whenDue}>
          <span>{e.whenDue}</span>
          {(
            [
              ['confirm', e.confirmTitle, e.confirmHint],
              ['auto', e.autoTitle, e.autoHint],
            ] as const
          ).map(([value, title, hint]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              className={`rec-choice${mode === value ? ' on' : ''}`}
              onClick={() => {
                setMode(value);
              }}
            >
              <b>{title}</b>
              <span>{hint}</span>
            </button>
          ))}
        </div>

        {error && <p className="acced-error rec-error">{e.failed}</p>}

        {rule && (
          <button
            type="button"
            className="rec-delete"
            onClick={() => {
              setConfirmDelete(true);
            }}
          >
            {e.delete}
          </button>
        )}
      </form>

      <IonActionSheet
        isOpen={picker === 'end-menu'}
        header={e.end}
        buttons={[
          {
            text: e.endNever,
            handler: () => {
              setEndDate(null);
            },
          },
          {
            text: e.endPick,
            handler: () => {
              // Opened after this sheet has gone (onDidDismiss), so the two never overlap.
              setEndDate((d) => d ?? startDate);
              setTimeout(() => {
                setPicker('end');
              }, 0);
            },
          },
          { text: t.common.cancel, role: 'cancel' },
        ]}
        onDidDismiss={() => {
          setPicker((p) => (p === 'end-menu' ? null : p));
        }}
      />
      <IonModal
        isOpen={picker === 'start' || picker === 'end'}
        initialBreakpoint={1}
        breakpoints={[0, 1]}
        className="cmp-time-modal"
        onDidDismiss={() => {
          setPicker(null);
        }}
      >
        <div className="rec-datehead">
          <IonIcon icon={calendarOutline} aria-hidden="true" />
          {picker === 'end' ? e.end : rule ? e.nextDate : e.firstDate}
        </div>
        <IonDatetime
          presentation="date"
          locale="zh-CN"
          firstDayOfWeek={1}
          value={picker === 'end' ? (endDate ?? startDate) : startDate}
          min={picker === 'end' ? startDate : undefined}
          showDefaultButtons
          doneText={t.common.done}
          cancelText={t.common.cancel}
          onIonChange={(ev) => {
            const v = typeof ev.detail.value === 'string' ? ev.detail.value.slice(0, 10) : null;
            if (v) {
              if (picker === 'end') setEndDate(v);
              else setStartDate(v);
            }
            setPicker(null);
          }}
          onIonCancel={() => {
            setPicker(null);
          }}
        />
      </IonModal>
      <IonAlert
        isOpen={confirmDelete}
        header={e.deleteTitle}
        message={e.deleteMessage}
        buttons={[
          { text: t.common.cancel, role: 'cancel' },
          {
            text: e.deleteConfirm,
            role: 'destructive',
            handler: () => {
              if (rule) void deleteRecurring(ctx, rule.id).then(onClose);
            },
          },
        ]}
        onDidDismiss={() => {
          setConfirmDelete(false);
        }}
      />
    </IonContent>
  );
}
