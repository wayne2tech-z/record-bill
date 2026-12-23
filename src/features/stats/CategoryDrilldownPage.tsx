import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonToolbar } from '@ionic/react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useServices } from '../../app/services';
import { useToday } from '../../app/today';
import { filterEntries } from '../../domain/filter';
import { formatMinorParts, sumMinor } from '../../domain/money';
import { indexById } from '../../domain/names';
import { entriesInMonth, groupByDay } from '../../domain/stats';
import { APP_TIME_ZONE } from '../../domain/time';
import { useAccounts, useCategories, useLedgerEntries } from '../../shared/data';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { t } from '../../shared/i18n';
import { fitFigure } from '../../shared/fit';
import { categoryIcon } from '../../shared/icons';
import { EntryList } from '../entries/EntryList';
import { useEntryActions } from '../entries/useEntryActions';
import '../entries/entries.css';
import '../settings/settings.css';
import './stats.css';

/** 统计 › one category in one month: the entries behind a ranking row. */
export function CategoryDrilldownPage() {
  const { categoryId = '', month = '' } = useParams();
  const { ctx, personalLedger: ledger } = useServices();
  const entries = useLedgerEntries(ctx, ledger.id);
  const categories = useCategories(ctx, ledger.id);
  const accounts = useAccounts(ctx, ledger.id);
  const accountsOn = useAccountsEnabled();
  const [page, setPage] = useState<HTMLElement | null>(null);
  const actions = useEntryActions({ page });
  const today = useToday();

  const category = (categories ?? []).find((c) => c.id === categoryId);
  const shown = filterEntries(entriesInMonth(entries ?? [], month, APP_TIME_ZONE), { categoryIds: [categoryId] });
  const total = sumMinor(shown.filter((e) => e.type === category?.kind).map((e) => e.amountMinor));
  const big = formatMinorParts(total, ledger.baseCurrency);
  const monthNo = Number(month.slice(5, 7));

  return (
    <IonPage ref={setPage}>
      <IonHeader className="ion-no-border">
        <IonToolbar className="sub-toolbar">
          <IonButtons slot="start">
            <IonBackButton defaultHref="/stats" text={t.stats.drill.back} aria-label={`返回${t.stats.drill.back}`} />
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="list-page">
        <header className="drill-top">
          <div className="drill-kind">
            <IonIcon icon={categoryIcon(category?.icon ?? 'other')} aria-hidden="true" />
            {`${String(monthNo)}月`}
          </div>
          <h1 className="sub-title drill-title">{category?.name ?? ''}</h1>
          <div className="drill-bigline" data-testid="drill-total">
            <span className="drill-rm">{big.symbol}</span>
            <span className="drill-big num" style={fitFigure(big.number, 'min(calc(40 * var(--u)), 50px)', '100vw - 100px')}>
              {big.number}
            </span>
            <span className="drill-count">{t.stats.drill.total(shown.length)}</span>
          </div>
        </header>
        <EntryList
          days={groupByDay(shown, APP_TIME_ZONE)}
          today={today}
          currency={ledger.baseCurrency}
          accounts={indexById(accounts ?? [])}
          categories={indexById(categories ?? [])}
          freshId={null}
          contextCategoryId={categoryId}
          showAccounts={accountsOn}
          onEdit={actions.openEdit}
          onDelete={actions.remove}
        />
      </IonContent>
      {actions.elements}
    </IonPage>
  );
}
