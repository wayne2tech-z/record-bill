import { IonContent, IonIcon, IonItem, IonPage, IonToggle } from '@ionic/react';
import { chevronForward, pricetagsOutline, walletOutline } from 'ionicons/icons';
import { useServices } from '../../app/services';
import { useCategories } from '../../shared/data';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { t } from '../../shared/i18n';
import { DataSection } from './DataSection';
import { ProfileSection, SampleDataSection } from './MoreSections';
import './settings.css';

/** Settings list. Each row is added in the step that builds its feature; no placeholders. */
export function SettingsPage() {
  const { ctx, prefs, personalLedger: ledger } = useServices();
  const accountsOn = useAccountsEnabled();
  const categories = useCategories(ctx, ledger.id) ?? [];
  const expense = categories.filter((c) => c.kind === 'expense').length;
  const income = categories.filter((c) => c.kind === 'income').length;

  return (
    <IonPage>
      <IonContent fullscreen>
        <header className="set-top">
          <h1 className="set-title">{t.settings.title}</h1>
        </header>

        <ProfileSection />

        <h2 className="set-grouph">{t.settings.ledgerGroup}</h2>
        <div className="set-group">
          <IonItem routerLink="/settings/categories" detail={false} lines="none" className="set-item">
            <div className="set-row">
              <IonIcon icon={pricetagsOutline} className="set-icon" aria-hidden="true" />
              <span className="set-label">{t.settings.categories}</span>
              <span className="set-value">{t.settings.categoriesHint(expense, income)}</span>
              <IonIcon icon={chevronForward} className="set-chev" aria-hidden="true" />
            </div>
          </IonItem>
          <IonItem lines="none" className="set-item">
            <div className="set-row">
              <IonIcon icon={walletOutline} className="set-icon" aria-hidden="true" />
              <IonToggle
                className="set-toggle"
                checked={accountsOn}
                onIonChange={(e) => {
                  prefs.update({ multiAccount: e.detail.checked });
                }}
              >
                {t.settings.multiAccount}
              </IonToggle>
            </div>
          </IonItem>
        </div>
        <p className="set-foot">{t.settings.multiAccountHint}</p>

        <DataSection />
        <SampleDataSection />
        <div className="set-end" />
      </IonContent>
    </IonPage>
  );
}
