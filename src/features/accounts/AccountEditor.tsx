import { IonContent, IonIcon, IonModal } from '@ionic/react';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { accountBalance, initialBalanceForTarget } from '../../domain/balances';
import { currencyDigits, minorToDecimalString, MoneyError, parseDecimalToMinor } from '../../domain/money';
import type { Account, AccountType, Entry } from '../../domain/types';
import { addAccount, updateAccount } from '../../persistence/accountRepository';
import { useLedgerEntries } from '../../shared/data';
import { t } from '../../shared/i18n';
import { accountIcon } from '../../shared/icons';

const TYPES: AccountType[] = ['cash', 'debitCard', 'creditCard', 'eWallet'];

interface AccountEditorProps {
  isOpen: boolean;
  /** Account being edited; undefined to add one. */
  account?: Account;
  onClose: () => void;
}

export function AccountEditor({ isOpen, account, onClose }: AccountEditorProps) {
  const { ctx, personalLedger: ledger } = useServices();
  // The balance field starts from the CURRENT balance, so wait until entries are loaded.
  const entries = useLedgerEntries(ctx, ledger.id);
  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onClose}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      className="acc-editor-modal"
      aria-label={account ? t.accounts.editor.titleEdit : t.accounts.editor.titleNew}
    >
      {isOpen && entries && <EditorBody account={account} entries={entries} onClose={onClose} />}
    </IonModal>
  );
}

/**
 * The amount field holds what the user would say out loud: "how much is in it now",
 * or for a credit card "how much do I owe now" (a positive number for a debt).
 */
function toFieldText(balance: number, type: AccountType, digits: number): string {
  const shown = type === 'creditCard' ? -balance : balance;
  return shown === 0 ? '' : minorToDecimalString(shown, digits);
}

function EditorBody({ account, entries, onClose }: { account?: Account; entries: Entry[]; onClose: () => void }) {
  const { ctx, personalLedger: ledger } = useServices();
  const digits = currencyDigits(ledger.baseCurrency);
  const currentBalance = account ? accountBalance(account, entries) : 0;

  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'debitCard');
  const [amountText, setAmountText] = useState(() => (account ? toFieldText(currentBalance, account.type, digits) : ''));
  const [saving, setSaving] = useState(false);

  let target: number | null = null;
  try {
    const typed = amountText.trim() === '' ? 0 : parseDecimalToMinor(amountText, digits);
    target = type === 'creditCard' ? -typed : typed;
  } catch (error) {
    if (!(error instanceof MoneyError)) throw error;
  }
  const nameMissing = name.trim() === '';
  const canSave = !nameMissing && target !== null && !saving;

  async function save() {
    if (!canSave || target === null) return;
    setSaving(true);
    if (account) {
      await updateAccount(ctx, account.id, {
        name,
        type,
        initialBalanceMinor: initialBalanceForTarget(account, entries, target),
      });
    } else {
      await addAccount(ctx, { ledgerId: ledger.id, name, type, initialBalanceMinor: target });
    }
    onClose();
  }

  const e = t.accounts.editor;
  return (
    <IonContent className="acced-content">
      <form
        className="acced"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="acced-head">
          <button type="button" className="acced-link" onClick={onClose}>
            {t.common.cancel}
          </button>
          <h2 className="acced-title">{account ? e.titleEdit : e.titleNew}</h2>
          <button type="submit" className="acced-link strong" disabled={!canSave}>
            {e.save}
          </button>
        </div>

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

        <div className="acced-field" role="radiogroup" aria-label={e.type}>
          <span>{e.type}</span>
          <div className="acced-types">
            {TYPES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={type === value}
                className={`acced-type${type === value ? ' on' : ''}`}
                onClick={() => {
                  setType(value);
                }}
              >
                <IonIcon icon={accountIcon(value)} aria-hidden="true" />
                {t.accounts.types[value]}
              </button>
            ))}
          </div>
        </div>

        <label className="acced-field">
          <span>{type === 'creditCard' ? e.debtNow : e.balanceNow}</span>
          <div className="acced-amount">
            <span className="acced-rm">RM</span>
            <input
              inputMode="decimal"
              placeholder="0.00"
              value={amountText}
              aria-invalid={target === null}
              onChange={(ev) => {
                setAmountText(ev.target.value);
              }}
            />
          </div>
          <small className={target === null ? 'acced-error' : ''}>
            {target === null ? e.invalidAmount : account ? e.editBalanceHint : e.balanceHint}
          </small>
        </label>
      </form>
    </IonContent>
  );
}
