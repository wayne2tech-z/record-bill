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
import { calendar, calendarOutline, pieChart, pieChartOutline, receipt, receiptOutline, settings, settingsOutline } from 'ionicons/icons';
import type { ReactNode } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { AccountDetailPage } from '../features/accounts/AccountDetailPage';
import { AccountsPage } from '../features/accounts/AccountsPage';
import { CalendarPage } from '../features/calendar/CalendarPage';
import { CategoriesPage } from '../features/categories/CategoriesPage';
import { DueBillsProvider } from '../features/recurring/dueBills';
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
        <DueBillsProvider>
          <AppRoutes />
        </DueBillsProvider>
        <FirstLaunch />
      </ServicesProvider>
    </IonApp>
  );
}

function AppRoutes() {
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
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/settings/categories" element={<CategoriesPage />} />
              <Route path="/settings/recurring" element={<RecurringPage />} />
              <Route path="/settings/accounts" element={<AccountsPage />} />
              <Route path="/settings/accounts/:accountId" element={<AccountDetailPage />} />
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
              {/* A wide screen has both on 账单: 记一笔 at the top, the month calendar beside the list. */}
              {!wide && <AddTabButton tab="add" />}
              {!wide && (
                <IonTabButton tab="calendar" href="/calendar">
                  <TabIcon on={calendar} off={calendarOutline} />
                  <IonLabel>{t.tabs.calendar}</IonLabel>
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
