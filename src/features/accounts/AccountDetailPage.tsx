import { IonAlert, IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonToolbar } from '@ionic/react';
import { archiveOutline, createOutline, receiptOutline, swapHorizontal } from 'ionicons/icons';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useServices } from '../../app/services';
import { useToday } from '../../app/today';
import { accountBalance } from '../../domain/balances';
import { filterEntries } from '../../domain/filter';
import { formatMinor, formatMinorParts } from '../../domain/money';
import { indexById } from '../../domain/names';
import { groupByDay } from '../../domain/stats';
import { APP_TIME_ZONE } from '../../domain/time';
import { setAccountArchived } from '../../persistence/accountRepository';
import { useAccounts, useLedgerEntries, useCategories } from '../../shared/data';
import { EmptyState } from '../../shared/EmptyState';
import { t } from '../../shared/i18n';
import { fitFigure } from '../../shared/fit';
import { accountIcon } from '../../shared/icons';
import { EntryList } from '../entries/EntryList';
import { useEntryActions } from '../entries/useEntryActions';
import { AccountEditor } from './AccountEditor';
import '../entries/entries.css';
import './accounts.css';

export function AccountDetailPage() {
  const { accountId } = useParams();
  const { ctx, ledger } = useServices();
  const accounts = useAccounts(ctx, ledger.id);
  const entries = useLedgerEntries(ctx, ledger.id);
  const categories = useCategories(ctx, ledger.id);
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const actions = useEntryActions({ page });
  const d = t.accounts.detail;

  const account = accounts?.find((a) => a.id === accountId);
  const currency = ledger.baseCurrency;
  const today = useToday();

  if (accounts && !account) {
    return (
      <IonPage>
        <DetailHeader />
        <IonContent>
          <EmptyState icon={receiptOutline} title={d.notFound} message="" />
        </IonContent>
      </IonPage>
    );
  }

  const all = entries ?? [];
  const balance = account ? accountBalance(account, all) : 0;
  const isDebt = account?.type === 'creditCard' && balance < 0;
  const big = formatMinorParts(isDebt ? -balance : balance, currency);
  // Every entry that moved money in or out of this account.
  const mine = account ? filterEntries(all, { accountIds: [account.id] }) : [];
  const days = groupByDay(mine, APP_TIME_ZONE);

  return (
    <IonPage ref={setPage}>
      <DetailHeader />
      <IonContent className="list-page">
        {/* The balance needs the entries; without them it would flash a wrong one. */}
        {account && entries && (
          <>
            <header className="account-detail-top">
              <div className="account-detail-kind">
                <IonIcon icon={accountIcon(account.type)} aria-hidden="true" />
                {t.accounts.types[account.type]}
                {account.isArchived && <span className="account-detail-tag">{d.archive}</span>}
              </div>
              <h1 className="account-detail-name">{account.name}</h1>
              <div className="account-biglabel">{isDebt ? d.owes : d.balance}</div>
              <div
                className="account-bigline"
                data-testid="account-detail-balance"
                aria-label={`${isDebt ? d.owes : d.balance} ${formatMinor(isDebt ? -balance : balance, currency)}`}
              >
                <span className="account-bigrm">
                  {big.sign}
                  {big.symbol}
                </span>
                <span className="account-big num" style={fitFigure(big.number, 'min(calc(52 * var(--u)), 64px)', '100vw - 110px')}>
                  {big.number}
                </span>
              </div>
              <div className="account-detail-actions">
                {!account.isArchived && (
                  <button
                    type="button"
                    className="account-tool"
                    onClick={() => {
                      actions.openNew({ type: 'transfer', accountId: account.id });
                    }}
                  >
                    <IonIcon icon={swapHorizontal} aria-hidden="true" />
                    {t.accounts.transfer}
                  </button>
                )}
                <button
                  type="button"
                  className="account-tool"
                  onClick={() => {
                    setEditorOpen(true);
                  }}
                >
                  <IonIcon icon={createOutline} aria-hidden="true" />
                  {d.edit}
                </button>
                <button
                  type="button"
                  className="account-tool"
                  onClick={() => {
                    if (account.isArchived) void setAccountArchived(ctx, account.id, false);
                    else setConfirmArchive(true);
                  }}
                >
                  <IonIcon icon={archiveOutline} aria-hidden="true" />
                  {account.isArchived ? d.unarchive : d.archive}
                </button>
              </div>
            </header>

            {days.length > 0 ? (
              <EntryList
                days={days}
                today={today}
                currency={currency}
                accounts={indexById(accounts ?? [])}
                categories={indexById(categories ?? [])}
                freshId={null}
                contextAccountId={account.id}
                onEdit={actions.openEdit}
                onDelete={actions.remove}
              />
            ) : (
              <EmptyState icon={receiptOutline} title={d.noEntries} message={d.noEntriesMessage} />
            )}

            <AccountEditor
              isOpen={editorOpen}
              account={account}
              onClose={() => {
                setEditorOpen(false);
              }}
            />
            <IonAlert
              isOpen={confirmArchive}
              header={d.archiveTitle}
              message={
                balance === 0
                  ? d.archiveMessage
                  : balance > 0
                    ? d.archiveHasMoney(formatMinor(balance, currency))
                    : d.archiveHasDebt(formatMinor(-balance, currency))
              }
              buttons={[
                { text: t.common.cancel, role: 'cancel' },
                {
                  text: d.archiveConfirm,
                  role: 'destructive',
                  handler: () => {
                    void setAccountArchived(ctx, account.id, true);
                  },
                },
              ]}
              onDidDismiss={() => {
                setConfirmArchive(false);
              }}
            />
          </>
        )}
      </IonContent>
      {actions.elements}
    </IonPage>
  );
}

function DetailHeader() {
  return (
    <IonHeader className="ion-no-border">
      <IonToolbar className="account-detail-toolbar">
        <IonButtons slot="start">
          <IonBackButton defaultHref="/settings/accounts" text={t.accounts.detail.back} aria-label={`返回${t.accounts.detail.back}`} />
        </IonButtons>
      </IonToolbar>
    </IonHeader>
  );
}
