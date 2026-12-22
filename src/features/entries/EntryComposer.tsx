import {
  IonActionSheet,
  IonContent,
  IonDatetime,
  IonIcon,
  IonModal,
  IonSegment,
  IonSegmentButton,
  IonToast,
} from '@ionic/react';
import { backspaceOutline, chevronDown, chevronForward, timeOutline } from 'ionicons/icons';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useServices } from '../../app/services';
import type { KeypadKey } from '../../domain/amountInput';
import { currencyDigits, formatMinor } from '../../domain/money';
import { suggestNotes } from '../../domain/notes';
import { categoriesByRecentUse } from '../../domain/stats';
import { APP_TIME_ZONE, localDateKey } from '../../domain/time';
import type { Account, Entry, EntryType } from '../../domain/types';
import { RepoError } from '../../persistence/context';
import { addEntry, updateEntry } from '../../persistence/entryRepository';
import { markHandled } from '../../persistence/recurringRepository';
import { useFitSheetHeight } from './fitSheet';
import { fitFigure } from '../../shared/fit';
import { useAccounts, useAllEntries, useCategories } from '../../shared/data';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { whenLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { accountIcon, categoryIcon } from '../../shared/icons';
import {
  applyPreset,
  composerReducer,
  draftAmount,
  draftFromEntry,
  draftToInput,
  newDraft,
  saveBlocker,
  selectedCategory,
  type ComposerAction,
  type ComposerDraft,
  type ComposerPreset,
} from './composerState';
import './composer.css';

interface EntryComposerProps {
  isOpen: boolean;
  /** Entry being edited; undefined for a new one. */
  editing?: Entry;
  /** Start state for a new entry, e.g. 转账 from a given account. Ignored when editing. */
  preset?: ComposerPreset;
  presentingElement?: HTMLElement;
  onClose: () => void;
  onSaved: (entry: Entry) => void;
}

/** The 记一笔 sheet. Opens as an iOS card over the current page. */
export function EntryComposer({ isOpen, editing, preset, presentingElement, onClose, onSaved }: EntryComposerProps) {
  return (
    <IonModal
      isOpen={isOpen}
      presentingElement={presentingElement}
      onDidDismiss={onClose}
      className="cmp-modal"
      aria-label={editing ? t.composer.titleEdit : t.composer.titleNew}
    >
      {isOpen && <ComposerBody editing={editing} preset={preset} onClose={onClose} onSaved={onSaved} />}
    </IonModal>
  );
}

const KEY_ROWS: (KeypadKey | 'save')[] = ['1', '2', '3', 'delete', '4', '5', '6', 'save', '7', '8', '9', '0', '.'];

/** "1234.5" -> "1,234.5" while typing; keeps a trailing dot and partial decimals. */
function groupTyped(text: string): string {
  const [whole = '', fraction] = text.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

type BodyProps = Omit<EntryComposerProps, 'isOpen' | 'presentingElement'>;

/** Waits for the accounts so the draft starts with the real default account in its state. */
function ComposerBody(props: BodyProps) {
  const { ctx, personalLedger } = useServices();
  const accounts = useAccounts(ctx, personalLedger.id);
  if (!accounts) return <IonContent className="cmp-content" />;
  return <ComposerForm {...props} accounts={accounts} />;
}

function ComposerForm({ editing, preset, onClose, onSaved, accounts }: BodyProps & { accounts: Account[] }) {
  const { ctx, prefs, personalLedger } = useServices();
  const ledger = personalLedger;
  const digits = currencyDigits(ledger.baseCurrency);
  const categories = useCategories(ctx, ledger.id);
  const allEntries = useAllEntries(ctx);
  // With accounts off there is no picker, so a new entry goes on the default account (现金),
  // not on whichever account was used last while they were on.
  const accountsOn = useAccountsEnabled();

  const [effective, dispatch] = useReducer(
    (state: ComposerDraft, action: ComposerAction) => composerReducer(state, action, digits),
    undefined,
    () =>
      editing
        ? draftFromEntry(editing, digits)
        : applyPreset(newDraft(ctx.now(), accounts, accountsOn ? prefs.read().lastAccountId : null), preset ?? {}, accounts, digits),
  );

  const [picker, setPicker] = useState<'account' | 'toAccount' | 'time' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const activeAccounts = accounts.filter((a) => !a.isArchived || a.id === editing?.accountId);
  // A transfer needs two accounts; with only one, say where to add another instead of a dead end.
  const canTransfer = activeAccounts.length >= 2;
  const kind = effective.type === 'income' ? 'income' : 'expense';
  const orderedCategories = useMemo(
    () => categoriesByRecentUse(categories ?? [], allEntries ?? [], kind),
    [categories, allEntries, kind],
  );
  // Notes typed before, offered as one-tap fill-ins (narrowed by the category and by what is typed).
  const [openedAt] = useState(() => ctx.now());
  const pickedCategory = selectedCategory(effective);
  const noteSuggestions = useMemo(
    () =>
      suggestNotes(allEntries ?? [], { type: effective.type, categoryId: pickedCategory, query: effective.note, now: openedAt }),
    [allEntries, effective.type, pickedCategory, effective.note, openedAt],
  );
  const noteInput = useRef<HTMLInputElement>(null);
  const sheetBox = useRef<HTMLDivElement>(null);
  const middleBox = useRef<HTMLDivElement>(null);
  const metaRow = useRef<HTMLDivElement>(null);
  useFitSheetHeight(sheetBox, middleBox, metaRow);

  const amount = draftAmount(effective, digits);
  const blocker = saveBlocker(effective, digits);
  const today = localDateKey(ctx.now(), APP_TIME_ZONE);

  const press = (key: KeypadKey) => {
    dispatch({ kind: 'key', key });
  };

  async function save() {
    if (blocker !== null || saving) return;
    setSaving(true);
    try {
      const input = draftToInput(effective, ledger.id, digits);
      const saved = editing ? await updateEntry(ctx, editing.id, input) : await addEntry(ctx, input);
      // Recorded from a recurring bill's 「记下」: that due day is done.
      if (!editing && preset?.recurring) await markHandled(ctx, preset.recurring.id, preset.recurring.date);
      prefs.update({ lastAccountId: saved.accountId, lastLedgerId: saved.ledgerId });
      onSaved(saved);
      onClose();
    } catch (e) {
      const problems = e instanceof RepoError ? e.problems : [];
      const known = problems.find((p): p is keyof typeof t.composer.problems => p in t.composer.problems);
      setError(t.composer.problems[known ?? 'fallback']);
      setSaving(false);
    }
  }

  // On a computer: digits, the dot and Backspace type the amount, Enter saves (Esc is
  // Ionic's own: it closes the sheet). Not while typing a note or with a picker open.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const handleKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || picker !== null) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target && (target.isContentEditable || target.closest('input, textarea, ion-datetime'))) return;
    if (/^[0-9]$/.test(e.key)) press(e.key as KeypadKey);
    else if (e.key === '.' || e.key === ',') press('.');
    else if (e.key === 'Backspace') press('delete');
    else if (e.key === 'Enter') void save();
    else return;
    e.preventDefault();
  };
  // The listener is added once; it calls whatever handleKey this render made.
  useEffect(() => {
    onKey.current = handleKey;
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      onKey.current(e);
    };
    document.addEventListener('keydown', listener);
    return () => {
      document.removeEventListener('keydown', listener);
    };
  }, []);

  const accountName = (id: string | null) => (id ? (accountById.get(id)?.name ?? '') : '');
  const accountType = (id: string | null): Account['type'] | undefined => (id ? accountById.get(id)?.type : undefined);

  return (
    <IonContent scrollY={false} className="cmp-content">
      <div className="cmp" ref={sheetBox}>
        <div className="cmp-head">
          <button type="button" className="cmp-cancel" onClick={onClose}>
            {t.common.cancel}
          </button>
          <IonSegment
            value={effective.type}
            className="cmp-seg"
            onIonChange={(e) => {
              const value = e.detail.value as EntryType | undefined;
              if (value) dispatch({ kind: 'type', type: value, accounts });
            }}
          >
            {(accountsOn || editing?.type === 'transfer' ? (['expense', 'income', 'transfer'] as const) : (['expense', 'income'] as const)).map((type) => (
              <IonSegmentButton key={type} value={type}>
                {t.composer.types[type]}
              </IonSegmentButton>
            ))}
          </IonSegment>
          <span className="cmp-head-spacer" />
        </div>

        <div className="cmp-amount" aria-live="polite">
          <div className="cmp-amount-text">
            <div className="cmp-amount-label">{t.composer.amountLabel[effective.type]}</div>
            <div className="cmp-amount-line" data-testid="composer-amount" aria-label={formatMinor(amount, ledger.baseCurrency)}>
              <span className="cmp-amount-rm">RM</span>
              <span
                className={`cmp-amount-num num${effective.amountText === '' ? ' empty' : ''}`}
                style={fitFigure(groupTyped(effective.amountText) || '0', 'var(--cmp-amount-size)', '100vw - 150px')}
              >
                {effective.amountText === '' ? '0' : groupTyped(effective.amountText)}
              </span>
              <span className="cmp-caret" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div className="cmp-middle" ref={middleBox}>
          {effective.type === 'transfer' ? (
            <div className="cmp-move">
              {(['account', 'toAccount'] as const).map((which) => {
                const id = which === 'account' ? effective.accountId : effective.toAccountId;
                const dead = which === 'toAccount' && !canTransfer;
                return (
                  <button
                    key={which}
                    type="button"
                    className="cmp-move-row"
                    disabled={dead}
                    onClick={() => {
                      setPicker(which);
                    }}
                  >
                    <span className="cmp-move-k">{which === 'account' ? t.composer.from : t.composer.to}</span>
                    <IonIcon icon={accountIcon(accountType(id))} aria-hidden="true" />
                    <span className="cmp-move-name">{accountName(id) || (canTransfer ? t.composer.pickAccount : t.composer.noOtherAccount)}</span>
                    {!dead && <IonIcon icon={chevronForward} className="cmp-move-chev" aria-hidden="true" />}
                  </button>
                );
              })}
              <p className="cmp-move-note">{canTransfer ? t.composer.transferNote : t.composer.needTwoAccounts}</p>
            </div>
          ) : (
            <div className="cmp-cats" role="radiogroup" aria-label="分类">
              {orderedCategories.map((category) => {
                const on = selectedCategory(effective) === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`cmp-cat${on ? ' on' : ''}`}
                    onClick={() => {
                      dispatch({ kind: 'category', id: category.id });
                    }}
                  >
                    <IonIcon icon={categoryIcon(category.icon)} aria-hidden="true" />
                    <span>{category.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          {/* In the scrolling middle with the categories: at large text it scrolls with them
              instead of squeezing them. */}
          {noteSuggestions.length > 0 && (
            <div className="cmp-sugg" role="group" aria-label={t.composer.noteSuggestions}>
              {noteSuggestions.map((suggestion) => (
                <button
                  key={suggestion.note}
                  type="button"
                  className="cmp-sugg-chip"
                  onClick={() => {
                    dispatch({ kind: 'note', text: suggestion.note });
                    // Picked before a category: file it where this note usually goes.
                    const usual = suggestion.categoryId;
                    if (pickedCategory === null && usual !== null && orderedCategories.some((c) => c.id === usual)) {
                      dispatch({ kind: 'category', id: usual });
                    }
                    // Back to the keypad for the amount.
                    noteInput.current?.blur();
                  }}
                >
                  {suggestion.note}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="cmp-meta" ref={metaRow}>
          {effective.type !== 'transfer' && accountsOn && (
            <button
              type="button"
              className="cmp-chip"
              onClick={() => {
                setPicker('account');
              }}
            >
              <IonIcon icon={accountIcon(accountType(effective.accountId))} aria-hidden="true" />
              <span>{accountName(effective.accountId) || t.composer.pickAccount}</span>
              <IonIcon icon={chevronDown} className="cmp-chip-chev" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="cmp-chip"
            onClick={() => {
              setPicker('time');
            }}
          >
            <IonIcon icon={timeOutline} aria-hidden="true" />
            <span className="num">{whenLabel(effective.date, effective.time, today)}</span>
          </button>
          <input
            ref={noteInput}
            className="cmp-note"
            placeholder={t.composer.notePlaceholder}
            value={effective.note}
            maxLength={100}
            enterKeyHint="done"
            onChange={(e) => {
              dispatch({ kind: 'note', text: e.target.value });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>

        <div className="cmp-keys">
          {KEY_ROWS.map((key) => {
            if (key === 'save') {
              return (
                <button
                  key={key}
                  type="button"
                  className="cmp-save"
                  disabled={blocker !== null || saving}
                  onClick={() => void save()}
                  aria-label={
                    blocker === null
                      ? `${t.composer.save} ${formatMinor(amount, ledger.baseCurrency)}`
                      : `${t.composer.save}（${t.composer.blocker[blocker]}）`
                  }
                >
                  <span className="cmp-save-label">{t.composer.save}</span>
                  {blocker !== null && blocker !== 'amount' && (
                    <span className="cmp-save-hint">{canTransfer || effective.type !== 'transfer' ? t.composer.blocker[blocker] : t.composer.addAccountFirst}</span>
                  )}
                </button>
              );
            }
            if (key === 'delete') {
              return (
                <button key={key} type="button" className="cmp-key fn" aria-label={t.composer.keyDelete} onClick={() => {
                    press('delete');
                  }}>
                  <IonIcon icon={backspaceOutline} aria-hidden="true" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                className={`cmp-key num${key === '0' ? ' zero' : ''}${key === '.' ? ' fn' : ''}`}
                aria-label={key === '.' ? t.composer.keyDot : key}
                onClick={() => {
                  press(key);
                }}
              >
                {key}
              </button>
            );
          })}
        </div>
        <p className="cmp-kbd" aria-hidden="true">
          {t.composer.kbdLead}
          <kbd>0</kbd>–<kbd>9</kbd> {t.composer.kbdAmount}，<kbd>Enter</kbd> {t.composer.save}，<kbd>Esc</kbd> {t.common.cancel}
        </p>
      </div>

      <IonActionSheet
        isOpen={picker === 'account' || picker === 'toAccount'}
        header={t.composer.pickAccount}
        buttons={[
          ...activeAccounts.map((account) => ({
            text: account.name,
            handler: () => {
              dispatch({ kind: picker === 'toAccount' ? 'toAccount' : 'account', id: account.id });
            },
          })),
          { text: t.common.cancel, role: 'cancel' },
        ]}
        onDidDismiss={() => {
          setPicker((p) => (p === 'time' ? p : null));
        }}
      />

      <IonModal
        isOpen={picker === 'time'}
        initialBreakpoint={1}
        breakpoints={[0, 1]}
        className="cmp-time-modal"
        onDidDismiss={() => {
          setPicker(null);
        }}
      >
        <IonDatetime
          presentation="date-time"
          locale="zh-CN"
          hourCycle="h23"
          value={`${effective.date}T${effective.time}`}
          showDefaultButtons
          doneText={t.common.done}
          cancelText={t.common.cancel}
          onIonChange={(e) => {
            const value = typeof e.detail.value === 'string' ? e.detail.value : null;
            if (value && value.length >= 16) dispatch({ kind: 'when', date: value.slice(0, 10), time: value.slice(11, 16) });
            setPicker(null);
          }}
          onIonCancel={() => {
            setPicker(null);
          }}
        />
      </IonModal>

      <IonToast
        isOpen={error !== null}
        header={t.composer.saveFailed}
        message={error ?? ''}
        duration={4000}
        position="top"
        onDidDismiss={() => {
          setError(null);
        }}
      />
    </IonContent>
  );
}
