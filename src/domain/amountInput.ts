import { minorToDecimalString, parseDecimalToMinor, type Minor } from './money';

/**
 * The custom keypad edits a plain string such as "12.5"; it is only turned into
 * minor units on save. Keeping it a string means "12.50" and "12.5" can both be
 * shown while typing, and no float is ever involved.
 */
export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'delete' | 'clear';

/** 9 whole digits = up to 999,999,999.99 ringgit, far inside the safe-integer range. */
export const MAX_WHOLE_DIGITS = 9;

export function applyKey(current: string, key: KeypadKey, digits: number): string {
  switch (key) {
    case 'clear':
      return '';
    case 'delete':
      return current.slice(0, -1);
    case '.': {
      if (digits === 0 || current.includes('.')) return current;
      return current === '' ? '0.' : `${current}.`;
    }
    default: {
      const [whole = '', fraction] = current.split('.');
      if (fraction !== undefined) {
        return fraction.length >= digits ? current : current + key;
      }
      if (whole === '0') return key; // no leading zeros: "0" then "5" -> "5"
      if (whole.length >= MAX_WHOLE_DIGITS) return current;
      return current + key;
    }
  }
}

/** Minor units for the typed text; 0 for empty or "0." input. */
export function inputToMinor(text: string, digits: number): Minor {
  if (text === '' || text === '.') return 0;
  return parseDecimalToMinor(text.endsWith('.') ? text.slice(0, -1) : text, digits);
}

/** Starting text when editing an existing amount, e.g. 1230 -> "12.3", 1200 -> "12". */
export function minorToInput(minor: Minor, digits: number): string {
  if (minor === 0) return '';
  const exact = minorToDecimalString(minor, digits);
  return exact.includes('.') ? exact.replace(/\.?0+$/, '') : exact;
}
