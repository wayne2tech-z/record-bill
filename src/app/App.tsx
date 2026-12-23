import {
  IonApp,
  IonIcon,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
} from '@ionic/react';
import { IonReactHashRouter, IonReactMemoryRouter } from '@ionic/react-router';
import { pieChart, pieChartOutline, receipt, receiptOutline, settings, settingsOutline, wallet, walletOutline } from 'ionicons/icons';
import type { ReactNode } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { AccountDetailPage } from '../features/accounts/AccountDetailPage';
import { AccountsPage } from '../features/accounts/AccountsPage';
import { useAccountsEnabled } from '../features/accounts/accountsEnabled';
import { CategoriesPage } from '../features/categories/CategoriesPage';
import { RecurringPage } from '../features/recurring/RecurringPage';
import { BudgetPage } from '../features/budgets/BudgetPage';
import { EntriesPage } from '../features/entries/EntriesPage';
import { AddTabButton, NewEntryProvider } from '../features/entries/NewEntry';
import { SettingsPage } from '../features/settings/SettingsPage';
import { CategoryDrilldownPage } from '../features/stats/CategoryDrilldownPage';
import { FirstLaunch } from '../features/onboarding/FirstLaunch';
import { StatsPage } from '../features/stats/StatsPage';
import { t } from '../shared/i18n';
import { isIos } from '../shared/platform';
import { useWide } from '../shared/useWide';
import { ServicesProvider } from './services';

function StartupScreen({ state }: { state: 'loading' | 'failed' }) {
  return (
    <div className="startup" role="status">
      {state === 'loading' ? (
        <p>{t.common.loading}</p>
      ) : (
        <>
          <h1>{t.common.loadFailedTitle}</h1>
          <p>{t.common.loadFailedMessage}</p>
        </>
      )}
    </div>
  );
}

// iOS swipes from the screen edges step through the browser history, and every tab tap adds an
// entry, so on an iPhone a swipe kept jumping between tabs, back and forward, on top of the app's
// own swipe-back. Keeping navigation out of the history there leaves only the app's: one level up
// from a sub-page. Elsewhere the browser's back button matters, so pages live after "#" (GitHub
// Pages has no server-side rewrites).
function Router({ children }: { children: ReactNode }) {
  // Straight to 账单: a redirect from "/" could land after a quick first tab tap and undo it.
  if (isIos()) return <IonReactMemoryRouter initialEntries={['/entries']}>{children}</IonReactMemoryRouter>;
  return <IonReactHashRouter>{children}</IonReactHashRouter>;
}

export function App() {
  return (
    <IonApp>
      <ServicesProvider fallback={(state) => <StartupScreen state={state} />}>
        <AppRoutes />
        <FirstLaunch />
      </ServicesProvider>
    </IonApp>
  );
}

function AppRoutes() {
  const accountsOn = useAccountsEnabled();
  const wide = useWide();
  return (
      <Router>
        <NewEntryProvider>
          <IonTabs>
            <IonRouterOutlet>
              <Route path="/entries" element={<EntriesPage />} />
              <Route path="/entries/budget/:month" element={<BudgetPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/stats/category/:categoryId/:month" element={<CategoryDrilldownPage />} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/accounts/:accountId" element={<AccountDetailPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/settings/categories" element={<CategoriesPage />} />
              <Route path="/settings/recurring" element={<RecurringPage />} />
              <Route path="/" element={<Navigate to="/entries" replace />} />
            </IonRouterOutlet>
            {/* Toasts anchor above this (positionAnchor), so they never cover the tabs.
                data-note: shown at its left on wide screens (theme.css); Ionic drops any child
                that is not a tab button, so it cannot be an element. */}
            <IonTabBar slot="bottom" id="app-tab-bar" data-note={t.tabs.localOnly}>
              <IonTabButton tab="entries" href="/entries">
                <TabIcon on={receipt} off={receiptOutline} />
                <IonLabel>{t.tabs.entries}</IonLabel>
              </IonTabButton>
              <IonTabButton tab="stats" href="/stats">
                <TabIcon on={pieChart} off={pieChartOutline} />
                <IonLabel>{t.tabs.stats}</IonLabel>
              </IonTabButton>
              {/* On a wide screen 账单 has its own 记一笔 button at the top. */}
              {!wide && <AddTabButton tab="add" />}
              {/* Hidden with 「使用多个账户」 off (Settings); the pages stay reachable by link. */}
              {accountsOn && (
                <IonTabButton tab="accounts" href="/accounts">
                  <TabIcon on={wallet} off={walletOutline} />
                  <IonLabel>{t.tabs.accounts}</IonLabel>
                </IonTabButton>
              )}
              <IonTabButton tab="settings" href="/settings">
                <TabIcon on={settings} off={settingsOutline} />
                <IonLabel>{t.tabs.settings}</IonLabel>
              </IonTabButton>
            </IonTabBar>
          </IonTabs>
        </NewEntryProvider>
      </Router>
  );
}

/** iOS tab bar convention: outline glyph when idle, filled when selected (Ionic adds .tab-selected). */
function TabIcon({ on, off }: { on: string; off: string }) {
  return (
    <>
      <IonIcon icon={off} className="tab-off" aria-hidden="true" />
      <IonIcon icon={on} className="tab-on" aria-hidden="true" />
    </>
  );
}
