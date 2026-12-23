import { IonIcon, IonModal, useIonRouter } from '@ionic/react';
import { close, cloudUploadOutline, informationCircleOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { usePreferences } from '../../shared/data';
import { t } from '../../shared/i18n';
import { isStandalone } from '../../shared/platform';
import { InstallGuide } from '../onboarding/FirstLaunch';
import { backupReminderDays } from '../settings/backupReminder';
import '../onboarding/onboarding.css';

/** In a Safari tab: a quiet reminder that records here stay in the browser. Closable per visit. */
export function BrowserBanner() {
  const [hidden, setHidden] = useState(false);
  const [guide, setGuide] = useState(false);
  if (hidden || isStandalone()) return null;
  const o = t.onboarding;
  return (
    <>
      <div className="banner" role="note" data-testid="browser-banner">
        <IonIcon icon={informationCircleOutline} aria-hidden="true" />
        <span className="banner-text">{o.browserBanner}</span>
        <button
          type="button"
          className="banner-action"
          onClick={() => {
            setGuide(true);
          }}
        >
          {o.browserBannerAction}
        </button>
        <button
          type="button"
          className="banner-close"
          aria-label={o.close}
          onClick={() => {
            setHidden(true);
          }}
        >
          <IonIcon icon={close} aria-hidden="true" />
        </button>
      </div>
      <IonModal
        isOpen={guide}
        className="onboarding-modal"
        onDidDismiss={() => {
          setGuide(false);
        }}
      >
        <InstallGuide
          doneLabel={t.common.done}
          onDone={() => {
            setGuide(false);
          }}
        />
      </IonModal>
    </>
  );
}

/** After 30 days without a backup (and only when there is something to lose). */
export function BackupReminder({ hasEntries }: { hasEntries: boolean }) {
  const { ctx, prefs } = useServices();
  const current = usePreferences(prefs);
  const router = useIonRouter();
  const now = ctx.now();
  const days = backupReminderDays(current, now, hasEntries);
  if (days === null) return null;
  return (
    <div className="banner" role="note" data-testid="backup-reminder">
      <IonIcon icon={cloudUploadOutline} aria-hidden="true" />
      <span className="banner-text">{t.reminder.text(days)}</span>
      <button
        type="button"
        className="banner-action"
        onClick={() => {
          router.push('/settings', 'none');
        }}
      >
        {t.reminder.action}
      </button>
      <button
        type="button"
        className="banner-close"
        aria-label={t.onboarding.close}
        onClick={() => {
          prefs.update({ backupReminderDismissedAt: now });
        }}
      >
        <IonIcon icon={close} aria-hidden="true" />
      </button>
    </div>
  );
}
