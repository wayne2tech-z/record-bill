import { IonIcon, IonModal } from '@ionic/react';
import { addCircleOutline, lockClosedOutline, phonePortraitOutline, shareOutline, trashOutline, cloudUploadOutline } from 'ionicons/icons';
import { useServices } from '../../app/services';
import { usePreferences } from '../../shared/data';
import { t } from '../../shared/i18n';
import { isStandalone } from '../../shared/platform';
import './onboarding.css';

/** Keeps the app name 「记一笔」 on one line wherever the copy wraps. */
function KeepName({ text }: { text: string }) {
  const parts = text.split('「记一笔」');
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && <span className="nowrap">「记一笔」</span>}
        </span>
      ))}
    </>
  );
}

const STEP_ICONS = [shareOutline, addCircleOutline, phonePortraitOutline];
const POINT_ICONS = [lockClosedOutline, trashOutline, cloudUploadOutline];

/** "Add to Home Screen" steps; used on first launch in the browser and from the 账单 banner. */
export function InstallGuide({ onDone, doneLabel }: { onDone: () => void; doneLabel: string }) {
  const o = t.onboarding;
  return (
    <div className="onboarding" data-testid="install-guide">
      <h2 className="onboarding-title">
        <KeepName text={o.browserTitle} />
      </h2>
      <ol className="onboarding-list">
        {o.browserSteps.map((step, i) => (
          <li key={step}>
            <IonIcon icon={STEP_ICONS[i] ?? addCircleOutline} aria-hidden="true" />
            <span>
              <KeepName text={step} />
            </span>
          </li>
        ))}
      </ol>
      <p className="onboarding-warn">
        <KeepName text={o.browserWarning} />
      </p>
      <button type="button" className="onboarding-ok" onClick={onDone}>
        {doneLabel}
      </button>
    </div>
  );
}

function HomeNotice({ onDone }: { onDone: () => void }) {
  const o = t.onboarding;
  return (
    <div className="onboarding" data-testid="home-notice">
      <h2 className="onboarding-title">{o.homeTitle}</h2>
      <ul className="onboarding-list">
        {o.homePoints.map((point, i) => (
          <li key={point}>
            <IonIcon icon={POINT_ICONS[i] ?? lockClosedOutline} aria-hidden="true" />
            <span>
              <KeepName text={point} />
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="onboarding-ok" onClick={onDone}>
        {o.homeOk}
      </button>
    </div>
  );
}

/**
 * Shown once per storage (so once in Safari, and once again after adding to the home
 * screen, because iOS gives the home-screen app its own storage). Must be acknowledged.
 */
export function FirstLaunch() {
  const { prefs } = useServices();
  const seen = usePreferences(prefs).firstLaunchNoticeSeen;
  const done = () => {
    prefs.update({ firstLaunchNoticeSeen: true });
  };
  return (
    <IonModal isOpen={!seen} backdropDismiss={false} className="onboarding-modal" aria-label={t.onboarding.homeTitle}>
      {isStandalone() ? <HomeNotice onDone={done} /> : <InstallGuide onDone={done} doneLabel={t.onboarding.browserLater} />}
    </IonModal>
  );
}
