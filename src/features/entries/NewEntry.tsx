import { IonIcon, IonToast } from '@ionic/react';
import { add } from 'ionicons/icons';
import { createContext, useContext, useMemo, useState, type FunctionComponent, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { formatMinor } from '../../domain/money';
import type { Entry } from '../../domain/types';
import { t } from '../../shared/i18n';
import { EntryComposer } from './EntryComposer';

interface NewEntry {
  open: () => void;
  /** The last entry added from the tab bar and the page it was added on, for 账单 and 日历 to show it. */
  lastAdded: { entry: Entry; on: string } | null;
}

const NewEntryContext = createContext<NewEntry | null>(null);

export function useNewEntry(): NewEntry {
  const value = useContext(NewEntryContext);
  if (!value) throw new Error('useNewEntry must be used inside <NewEntryProvider>');
  return value;
}

/** The 记一笔 sheet behind the tab bar's plus, which works on every page. */
export function NewEntryProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // The part above the tab bar steps back as the sheet opens over it, whichever page is showing.
  const [behind, setBehind] = useState<HTMLElement | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState<NewEntry['lastAdded']>(null);
  const [confirming, setConfirming] = useState<Entry | null>(null);

  const value = useMemo(
    () => ({
      open: () => {
        setBehind(document.querySelector<HTMLElement>('ion-router-outlet'));
        setConfirming(null);
        setOpen(true);
      },
      lastAdded,
    }),
    [lastAdded],
  );

  return (
    <NewEntryContext.Provider value={value}>
      {children}
      <EntryComposer
        isOpen={isOpen}
        presentingElement={behind ?? undefined}
        onClose={() => {
          setOpen(false);
        }}
        onSaved={(saved) => {
          setLastAdded({ entry: saved, on: pathname });
          // 账单 and 日历 show the new row itself; elsewhere nothing on the page may change.
          if (pathname !== '/entries' && pathname !== '/calendar') setConfirming(saved);
        }}
      />
      <IonToast
        isOpen={confirming !== null}
        message={
          confirming ? t.entries.added(t.composer.types[confirming.type], formatMinor(confirming.amountMinor, confirming.currency)) : ''
        }
        duration={2500}
        position="bottom"
        positionAnchor="app-tab-bar"
        onDidDismiss={() => {
          setConfirming(null);
        }}
      />
    </NewEntryContext.Provider>
  );
}

/** The plus in the middle of the phone's tab bar. It opens the sheet and never becomes the selected tab. */
export const AddTabButton: FunctionComponent<{ tab: string }> & { isTabButton?: boolean } = () => {
  const { open } = useNewEntry();
  return (
    <button type="button" className="tab-add" aria-label={t.entries.add} onClick={open}>
      <span className="tab-add-disc">
        <IonIcon icon={add} aria-hidden="true" />
      </span>
    </button>
  );
};
// IonTabBar drops children that are not tab buttons; this is how it recognises a custom one.
// It also passes an onClick that would switch tabs, which AddTabButton leaves unused.
AddTabButton.isTabButton = true;
