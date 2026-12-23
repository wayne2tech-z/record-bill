import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonPage, IonToolbar } from '@ionic/react';
import { add, chevronDown, chevronForward, lockClosedOutline, swapHorizontal } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { accountBalances, netWorth } from '../../domain/balances';
import { formatMinor, formatMinorParts, type Minor } from '../../domain/money';
import type { Account } from '../../domain/types';
import { useAccounts, useLedgerEntries } from '../../shared/data';
import { t } from '../../shared/i18n';
import { fitFigure } from '../../shared/fit';
import { accountIcon } from '../../shared/icons';
import { useEntryActions } from '../entries/useEntryActions';
import { AccountEditor } from './AccountEditor';
import '../settings/settings.css';
import './accounts.css';

/** 设置 › 账户: what is in each account. Listed there while 「使用多个账户」 is on. */
export function AccountsPage() {
  const { ctx, personalLedger: ledger } = useServices();
  const accounts = useAccounts(ctx, ledger.id);
  const entries = useLedgerEntries(ctx, ledger.id);
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const actions = useEntryActions({ page });

  const currency = ledger.baseCurrency;
  // Balances need the entries too: accounts alone would flash a wrong net worth.
  const ready = accounts !== undefined && entries !== undefined;
  const list = ready ? accounts : [];
  const balances = accountBalances(list, entries ?? []);
  const whenReady = ready ? undefined : ({ visibility: 'hidden' } as const);
  const active = list.filter((a) => !a.isArchived);
  const archived = list.filter((a) => a.isArchived);
  const worth = netWorth(active, balances);
  const big = formatMinorParts(worth.net, currency);

  return (
    <IonPage ref={setPage}>
      <IonHeader className="ion-no-border">
        <IonToolbar className="sub-toolbar">
          <IonButtons slot="start">
            <IonBackButton defaultHref="/settings" text={t.accounts.back} aria-label={`返回${t.accounts.back}`} />
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <header className="acc-top">
          <div className="acc-topbar">
            <h1 className="acc-title">{t.accounts.title}</h1>
            <div className="acc-tools">
              <button
                type="button"
                className="acc-tool"
                onClick={() => {
                  actions.openNew({ type: 'transfer' });
                }}
              >
                <IonIcon icon={swapHorizontal} aria-hidden="true" />
                {t.accounts.transfer}
              </button>
              <button
                type="button"
                className="acc-tool"
                onClick={() => {
                  setEditorOpen(true);
                }}
              >
                <IonIcon icon={add} aria-hidden="true" />
                {t.accounts.add}
              </button>
            </div>
          </div>
          <div className="acc-biglabel">{t.accounts.net}</div>
          <div
            className="acc-bigline"
            style={whenReady}
            data-testid="net-worth"
            aria-label={`${t.accounts.net} ${formatMinor(worth.net, currency)}`}
          >
            <span className="acc-bigrm">
              {big.sign}
              {big.symbol}
            </span>
            <span className="acc-big num" style={fitFigure(big.number, 'min(calc(52 * var(--u)), 64px)', '100vw - 110px')}>
              {big.number}
            </span>
          </div>
          <div className="acc-split" style={whenReady}>
            <span>
              {t.accounts.assets} <span className="num">{formatMinor(worth.assets, currency)}</span>
            </span>
            <span>
              {t.accounts.liabilities} <span className="num">{formatMinor(worth.liabilities, currency)}</span>
            </span>
          </div>
          <p className="acc-hint">{t.accounts.netHint}</p>
        </header>

        <div className="acc-list" data-testid="account-list">
          {active.map((account) => (
            <AccountRow key={account.id} account={account} balance={balances.get(account.id) ?? 0} currency={currency} />
          ))}
        </div>

        {archived.length > 0 && (
          <section className="acc-archived">
            <button
              type="button"
              className="acc-archived-toggle"
              aria-expanded={showArchived}
              onClick={() => {
                setShowArchived((v) => !v);
              }}
            >
              {t.accounts.archived(archived.length)}
              <IonIcon icon={showArchived ? chevronDown : chevronForward} aria-hidden="true" />
            </button>
            {showArchived && (
              <>
                <p className="acc-hint">{t.accounts.archivedHint}</p>
                <div className="acc-list" data-testid="archived-list">
                  {archived.map((account) => (
                    <AccountRow key={account.id} account={account} balance={balances.get(account.id) ?? 0} currency={currency} />
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        <p className="acc-local">
          <IonIcon icon={lockClosedOutline} aria-hidden="true" />
          {t.accounts.localOnly}
        </p>
      </IonContent>

      {actions.elements}
      <AccountEditor
        isOpen={editorOpen}
        onClose={() => {
          setEditorOpen(false);
        }}
      />
    </IonPage>
  );
}

function AccountRow({ account, balance, currency }: { account: Account; balance: Minor; currency: string }) {
  const isDebt = account.type === 'creditCard' && balance < 0;
  return (
    <IonItem routerLink={`/settings/accounts/${account.id}`} detail={false} lines="none" className="acc-item" data-testid="account-row">
      <div className="acc-row">
        <IonIcon icon={accountIcon(account.type)} className="acc-icon" aria-hidden="true" />
        <span className="acc-main">
          <span className="acc-name">{account.name}</span>
          <span className="acc-type">{t.accounts.types[account.type]}</span>
        </span>
        <span className="acc-bal">
          <span className="num" data-testid="account-balance">
            {formatMinor(balance, currency)}
          </span>
          {isDebt && <span className="acc-debt">{t.accounts.detail.owes}</span>}
        </span>
        <IonIcon icon={chevronForward} className="acc-chev" aria-hidden="true" />
      </div>
    </IonItem>
  );
}
