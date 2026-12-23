import { IonIcon } from '@ionic/react';
import { backspaceOutline } from 'ionicons/icons';
import { useEffect, useRef, type ReactNode } from 'react';
import type { KeypadKey } from '../../domain/amountInput';
import { t } from '../../shared/i18n';
import './composer.css';

const KEYS: (KeypadKey | 'action')[] = ['1', '2', '3', 'delete', '4', '5', '6', 'action', '7', '8', '9', '0', '.'];

/** The amount keypad of 记一笔, shared by every sheet that asks for an amount. `action` is its tall dark key. */
export function Keypad({ onKey, action }: { onKey: (key: KeypadKey) => void; action: ReactNode }) {
  return (
    <div className="composer-keys">
      {KEYS.map((key) => {
        if (key === 'action') return action;
        const label = key === 'delete' ? t.composer.keyDelete : key === '.' ? t.composer.keyDot : key;
        return (
          <button
            key={key}
            type="button"
            className={`composer-key${key === 'delete' ? '' : ' num'}${key === '0' ? ' zero' : ''}`}
            aria-label={label}
            onClick={() => {
              onKey(key);
            }}
          >
            {key === 'delete' ? <IonIcon icon={backspaceOutline} aria-hidden="true" /> : key}
          </button>
        );
      })}
    </div>
  );
}

/** Where there is a real keyboard: says that it works too. */
export function KeyboardHint({ action }: { action: string }) {
  return (
    <p className="composer-kbd" aria-hidden="true">
      {t.composer.kbdLead}
      <kbd>0</kbd>–<kbd>9</kbd> {t.composer.kbdAmount}，<kbd>Enter</kbd> {action}，<kbd>Esc</kbd> {t.common.cancel}
    </p>
  );
}

/**
 * On a computer: digits, the dot and Backspace type the amount, Enter confirms (Esc is
 * Ionic's own: it closes the sheet). Not while typing in a field, or with `enabled` false.
 */
export function useTypedKeys(onKey: (key: KeypadKey) => void, onEnter: () => void, enabled = true): void {
  const current = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const handle = (e: KeyboardEvent) => {
    if (!enabled || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target && (target.isContentEditable || target.closest('input, textarea, ion-datetime'))) return;
    if (/^[0-9]$/.test(e.key)) onKey(e.key as KeypadKey);
    else if (e.key === '.' || e.key === ',') onKey('.');
    else if (e.key === 'Backspace') onKey('delete');
    else if (e.key === 'Enter') onEnter();
    else return;
    e.preventDefault();
  };
  // The listener is added once; it calls whatever handler this render made.
  useEffect(() => {
    current.current = handle;
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      current.current(e);
    };
    document.addEventListener('keydown', listener);
    return () => {
      document.removeEventListener('keydown', listener);
    };
  }, []);
}
