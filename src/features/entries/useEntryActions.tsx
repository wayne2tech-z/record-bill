import { IonToast } from '@ionic/react';
import { useState, type ReactNode } from 'react';
import { useServices } from '../../app/services';
import type { Entry } from '../../domain/types';
import { restoreEntry, softDeleteEntry } from '../../persistence/entryRepository';
import { t } from '../../shared/i18n';
import type { ComposerPreset } from './composerState';
import { EntryComposer } from './EntryComposer';

interface Options {
  /** The page element, so the composer opens as an iOS card over it. */
  page: HTMLElement | null;
  /** Element id the undo toast should sit above (e.g. the floating 记一笔 button). */
  toastAnchor?: string;
  onSaved?: (entry: Entry, isNew: boolean) => void;
}

/** Add / edit / delete-with-undo for any screen that lists entries. */
export function useEntryActions({ page, toastAnchor, onSaved }: Options): {
  openNew: (preset?: ComposerPreset) => void;
  openEdit: (entry: Entry) => void;
  remove: (entry: Entry) => void;
  elements: ReactNode;
} {
  const { ctx } = useServices();
  const [composer, setComposer] = useState<{ open: boolean; editing?: Entry; preset?: ComposerPreset }>({ open: false });
  const [deleted, setDeleted] = useState<Entry | null>(null);

  const elements = (
    <>
      <EntryComposer
        isOpen={composer.open}
        editing={composer.editing}
        preset={composer.preset}
        presentingElement={page ?? undefined}
        onClose={() => {
          setComposer({ open: false });
        }}
        onSaved={(saved) => onSaved?.(saved, !composer.editing)}
      />
      <IonToast
        isOpen={deleted !== null}
        message={t.entries.deleted}
        duration={5000}
        position="bottom"
        positionAnchor={toastAnchor ?? 'app-tab-bar'}
        buttons={[
          {
            text: t.entries.undo,
            handler: () => {
              if (deleted) void restoreEntry(ctx, deleted.id);
            },
          },
        ]}
        onDidDismiss={() => {
          setDeleted(null);
        }}
      />
    </>
  );

  return {
    openNew: (preset) => {
      setComposer({ open: true, preset });
    },
    openEdit: (entry) => {
      setComposer({ open: true, editing: entry });
    },
    remove: (entry) => {
      void softDeleteEntry(ctx, entry.id).then(() => {
        setDeleted(entry);
      });
    },
    elements,
  };
}
