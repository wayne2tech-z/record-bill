import { IonAlert, IonIcon, IonItem, IonToast } from '@ionic/react';
import { chevronForward, flaskOutline, personCircleOutline, trashOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { clearSampleData, loadSampleData } from '../../persistence/sampleRepository';
import { usePreferences } from '../../shared/data';
import { t } from '../../shared/i18n';

/** 我的称呼: the payer name saved on new entries (what family members will see later). */
export function ProfileSection() {
  const { prefs } = useServices();
  const { displayName } = usePreferences(prefs);
  const [editing, setEditing] = useState(false);
  const s = t.settings;
  return (
    <>
      <h2 className="set-grouph">{s.profileGroup}</h2>
      <div className="set-group">
        <IonItem
          button
          detail={false}
          lines="none"
          className="set-item"
          data-testid="display-name"
          onClick={() => {
            setEditing(true);
          }}
        >
          <div className="set-row">
            <IonIcon icon={personCircleOutline} className="set-icon" aria-hidden="true" />
            <span className="set-label">{s.displayName}</span>
            <span className="set-value">{displayName}</span>
            <IonIcon icon={chevronForward} className="set-chev" aria-hidden="true" />
          </div>
        </IonItem>
      </div>
      <p className="set-foot">{s.displayNameHint}</p>
      <IonAlert
        isOpen={editing}
        header={s.displayName}
        message={s.displayNameHint}
        inputs={[{ name: 'name', type: 'text', value: displayName, placeholder: s.displayNamePlaceholder, attributes: { maxlength: 20 } }]}
        buttons={[
          { text: t.common.cancel, role: 'cancel' },
          {
            text: t.common.done,
            handler: (values: { name?: string }) => {
              const name = (values.name ?? '').trim();
              if (name === '') return false; // keep the dialog open: a name is required
              prefs.update({ displayName: name });
              return true;
            },
          },
        ]}
        onDidDismiss={() => {
          setEditing(false);
        }}
      />
    </>
  );
}

/** 加载 / 清除示例数据. Sample data is only ever written from here, and removed exactly. */
export function SampleDataSection() {
  const { ctx, prefs, personalLedger } = useServices();
  const { sampleDataIds } = usePreferences(prefs);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const s = t.settings;
  const loaded = sampleDataIds.length > 0;

  async function load() {
    setBusy(true);
    try {
      const loaded = await loadSampleData(ctx, personalLedger.id);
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
      <h2 className="set-grouph">{s.sampleGroup}</h2>
      <div className="set-group">
        <IonItem
          button
          detail={false}
          lines="none"
          className="set-item"
          data-testid={loaded ? 'clear-sample' : 'load-sample'}
          disabled={busy}
          onClick={() => {
            if (loaded) setConfirmClear(true);
            else void load();
          }}
        >
          <div className="set-row">
            <IonIcon icon={loaded ? trashOutline : flaskOutline} className="set-icon" aria-hidden="true" />
            <span className="set-label">
              {loaded ? s.clearSample : s.loadSample}
              <span className="set-sub">{loaded ? s.clearSampleHint : s.loadSampleHint}</span>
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
