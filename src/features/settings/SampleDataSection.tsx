import { IonAlert, IonIcon, IonItem, IonToast } from '@ionic/react';
import { flaskOutline, trashOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { clearSampleData, loadSampleData } from '../../persistence/sampleRepository';
import { usePreferences } from '../../shared/data';
import { t } from '../../shared/i18n';

/** 加载 / 清除示例数据. Sample data is only ever written from here, and removed exactly. */
export function SampleDataSection() {
  const { ctx, prefs, ledger } = useServices();
  const { sampleDataIds } = usePreferences(prefs);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const s = t.settings;
  const loaded = sampleDataIds.length > 0;

  async function load() {
    setBusy(true);
    try {
      const loaded = await loadSampleData(ctx, ledger.id);
      prefs.update({ sampleDataIds: loaded.ids });
      setToast(s.sampleLoaded(loaded.entries));
    } catch (error) {
      console.error('load sample data failed', error);
      setToast(s.sampleFailed);
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    setBusy(true);
    try {
      const summary = await clearSampleData(ctx, sampleDataIds);
      prefs.update({ sampleDataIds: [] });
      setToast(summary.keptAccounts.length ? s.sampleKept(summary.keptAccounts.length) : s.sampleCleared);
    } catch (error) {
      console.error('clear sample data failed', error);
      setToast(s.sampleFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="settings-grouph">{s.sampleGroup}</h2>
      <div className="settings-group">
        <IonItem
          button
          detail={false}
          lines="none"
          className="settings-item"
          data-testid={loaded ? 'clear-sample' : 'load-sample'}
          disabled={busy}
          onClick={() => {
            if (loaded) setConfirmClear(true);
            else void load();
          }}
        >
          <div className="settings-row">
            <IonIcon icon={loaded ? trashOutline : flaskOutline} className="settings-icon" aria-hidden="true" />
            <span className="settings-label">
              {loaded ? s.clearSample : s.loadSample}
              <span className="settings-sub">{loaded ? s.clearSampleHint : s.loadSampleHint}</span>
            </span>
          </div>
        </IonItem>
      </div>
      <IonAlert
        isOpen={confirmClear}
        header={s.clearSampleTitle}
        message={s.clearSampleMessage}
        buttons={[
          { text: t.common.cancel, role: 'cancel' },
          {
            text: s.clearSampleConfirm,
            role: 'destructive',
            handler: () => {
              void clear();
            },
          },
        ]}
        onDidDismiss={() => {
          setConfirmClear(false);
        }}
      />
      <IonToast
        isOpen={toast !== null}
        message={toast ?? ''}
        duration={2500}
        position="bottom"
        positionAnchor="app-tab-bar"
        onDidDismiss={() => {
          setToast(null);
        }}
      />
    </>
  );
}
