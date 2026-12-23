import { IonContent, IonPage } from '@ionic/react';
import { currencyDigits } from '../../domain/money';
import '../budgets/budgets.css';
import { EntriesDesktop } from './EntriesDesktop';
import { EntriesPhone } from './EntriesPhone';
import { FilterSheet } from './FilterSheet';
import { useEntriesView } from './useEntriesView';
import './entries.css';

/** 账单: data and state in useEntriesView, one component per screen size. */
export function EntriesPage() {
  const view = useEntriesView();
  const { wide, setPage, currency, actions, filterOpen, setFilterOpen, filter, setFilter, categories, accounts, accountsOn } = view;
  return (
    <IonPage ref={setPage}>
      <IonContent fullscreen className={wide ? 'desk-content' : 'list-page entries-content'}>
        {wide ? <EntriesDesktop view={view} /> : <EntriesPhone view={view} />}
      </IonContent>

      {actions.elements}

      <FilterSheet
        isOpen={filterOpen}
        filter={filter}
        categories={categories ?? []}
        accounts={accountsOn ? (accounts ?? []) : []}
        digits={currencyDigits(currency)}
        onApply={setFilter}
        onClose={() => {
          setFilterOpen(false);
        }}
      />
    </IonPage>
  );
}
