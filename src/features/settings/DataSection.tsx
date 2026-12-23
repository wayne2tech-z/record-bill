import { IonAlert, IonIcon, IonItem, IonToast } from '@ionic/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { cloudDownloadOutline, cloudUploadOutline, documentTextOutline } from 'ionicons/icons';
import { useRef, useState } from 'react';
import { useServices } from '../../app/services';
import { useToday } from '../../app/today';
import { BackupError, buildBackup, entriesToCsv, parseBackup, serializeBackup, type BackupData } from '../../domain/backup';
import { indexById } from '../../domain/names';
import { APP_TIME_ZONE, addDays, localDateKey, localTimeOfDay, type DateKey } from '../../domain/time';
import { exportAll, restoreBackup } from '../../persistence/backupRepository';
import { t } from '../../shared/i18n';
import { saveFile } from './saveFile';

/** "2026-12-21-1640", for file names. */
function stamp(iso: string): string {
  return `${localDateKey(iso, APP_TIME_ZONE)}-${localTimeOfDay(iso, APP_TIME_ZONE).replace(':', '')}`;
}

/** "今天 16:40" / "昨天 09:12" / "3 天前" / "还没备份过". */
function backupAgo(lastIso: string | null, today: DateKey): string {
  if (!lastIso) return t.settings.neverBackedUp;
  const day = localDateKey(lastIso, APP_TIME_ZONE);
  const time = localTimeOfDay(lastIso, APP_TIME_ZONE);
  if (day === today) return `${t.entries.today} ${time}`;
  if (day === addDays(today, -1)) return `${t.entries.yesterday} ${time}`;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
  return t.settings.daysAgo(days);
}

function whenLabel(iso: string): string {
  return `${localDateKey(iso, APP_TIME_ZONE)} ${localTimeOfDay(iso, APP_TIME_ZONE)}`;
}

export function DataSection() {
  const { ctx, prefs } = useServices();
  const today = useToday();
  const s = t.settings;
  // Kept ready in memory: the share sheet has to open within the tap, with no await first.
  const snapshot = useLiveQuery(() => exportAll(ctx), [ctx]);
  const [lastBackupAt, setLastBackupAt] = useState(prefs.read().lastBackupAt);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, setPending] = useState<{ data: BackupData; exportedAt: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function exportBackup(data: BackupData) {
    const now = ctx.now();
    const file = new File([serializeBackup(buildBackup(data, now))], `record-bill-backup-${stamp(now)}.json`, {
      type: 'application/json',
    });
    saveFile(file).then(
      (outcome) => {
        if (outcome === 'cancelled') return;
        prefs.update({ lastBackupAt: now });
        setLastBackupAt(now);
        setToast(s.exported);
      },
      () => {
        setToast(s.exportFailed);
      },
    );
  }

  function exportCsv(data: BackupData) {
    const accounts = indexById(data.accounts);
    const categories = indexById(data.categories);
    const csv = entriesToCsv(
      data.entries,
      { account: (id) => accounts.get(id)?.name, category: (id) => categories.get(id)?.name },
      APP_TIME_ZONE,
    );
    const file = new File([csv], `record-bill-entries-${stamp(ctx.now())}.csv`, { type: 'text/csv' });
    saveFile(file).then(
      (outcome) => {
        if (outcome !== 'cancelled') setToast(s.exportedCsv);
      },
      () => {
        setToast(s.exportFailed);
      },
    );
  }

  async function readFile(file: File) {
    try {
      const text = await file.text();
      const data = parseBackup(text);
      let exportedAt = '';
      try {
        const raw = JSON.parse(text.replace(/^\uFEFF/, '')) as { exportedAt?: unknown };
        exportedAt = typeof raw.exportedAt === 'string' ? raw.exportedAt : '';
      } catch {
        exportedAt = '';
      }
      setPending({ data, exportedAt });
    } catch (error) {
      if (error instanceof BackupError) setFailure(s.problems[error.problem]);
      else setFailure(s.problems['not-json']);
    }
  }

  async function confirmRestore() {
    if (!pending) return;
    const summary = await restoreBackup(ctx, pending.data);
    setPending(null);
    setToast(s.restored(summary.entries));
  }

  return (
    <>
      <h2 className="settings-grouph">{s.dataGroup}</h2>
      <div className="settings-group">
        <DataRow
          testId="export-backup"
          icon={cloudUploadOutline}
          label={s.exportBackup}
          hint={s.exportBackupHint}
          disabled={!snapshot}
          onClick={() => {
            if (snapshot) exportBackup(snapshot);
          }}
        />
        <DataRow
          testId="export-csv"
          icon={documentTextOutline}
          label={s.exportCsv}
          hint={s.exportCsvHint}
          disabled={!snapshot}
          onClick={() => {
            if (snapshot) exportCsv(snapshot);
          }}
        />
        <DataRow
          testId="restore"
          icon={cloudDownloadOutline}
          label={s.restore}
          onClick={() => {
            fileInput.current?.click();
          }}
        />
      </div>
      <p className="settings-foot" data-testid="last-backup">
        {s.lastBackup(backupAgo(lastBackupAt, today))}
        <br />
        {s.dataFoot}
      </p>

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="restore-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void readFile(file);
        }}
      />

      <IonAlert
        isOpen={pending !== null}
        header={s.restoreTitle}
        message={
          pending
            ? s.restoreMessage(
                pending.data.entries.filter((x) => x.deletedAt === null).length,
                pending.data.accounts.length,
                pending.exportedAt ? whenLabel(pending.exportedAt) : '?',
              )
            : ''
        }
        buttons={[
          { text: t.common.cancel, role: 'cancel' },
          {
            text: s.restoreConfirm,
            role: 'destructive',
            handler: () => {
              void confirmRestore();
            },
          },
        ]}
        onDidDismiss={() => {
          setPending(null);
        }}
      />
      <IonAlert
        isOpen={failure !== null}
        header={s.restoreFailedTitle}
        message={failure ?? ''}
        buttons={[t.common.done]}
        onDidDismiss={() => {
          setFailure(null);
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

function DataRow(props: { testId: string; icon: string; label: string; hint?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <IonItem
      button
      detail={false}
      lines="none"
      className="settings-item"
      data-testid={props.testId}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <div className="settings-row">
        <IonIcon icon={props.icon} className="settings-icon" aria-hidden="true" />
        <span className="settings-label">
          {props.label}
          {props.hint && <span className="settings-sub">{props.hint}</span>}
        </span>
      </div>
    </IonItem>
  );
}
