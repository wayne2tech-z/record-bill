import { describe, expect, it } from 'vitest';
import { applyKey, inputToMinor, MAX_WHOLE_DIGITS, minorToInput, type KeypadKey } from '../../../src/domain/amountInput';

function type(keys: readonly KeypadKey[], digits = 2, start = ''): string {
  return keys.reduce((text, key) => applyKey(text, key, digits), start);
}

describe('keypad input', () => {
  it('builds amounts digit by digit', () => {
    expect(type(['1', '2', '.', '5'])).toBe('12.5');
    expect(inputToMinor('12.5', 2)).toBe(1250);
  });

  it('starts a bare decimal point with 0', () => {
    expect(type(['.', '5'])).toBe('0.5');
    expect(inputToMinor('0.5', 2)).toBe(50);
  });

  it('ignores a second decimal point', () => {
    expect(type(['1', '.', '2', '.', '3'])).toBe('1.23');
  });

  it('stops at the currency precision', () => {
    expect(type(['1', '.', '2', '3', '4'])).toBe('1.23');
    expect(type(['1', '.', '5'], 0)).toBe('15');
  });

  it('drops leading zeros', () => {
    expect(type(['0', '0', '7'])).toBe('7');
    expect(type(['0', '.', '0', '7'])).toBe('0.07');
  });

  it('caps whole digits so amounts stay far inside the safe range', () => {
    const nines = Array.from({ length: MAX_WHOLE_DIGITS + 3 }, () => '9' as const);
    const text = type([...nines, '.', '9', '9']);
    expect(text).toBe(`${'9'.repeat(MAX_WHOLE_DIGITS)}.99`);
    expect(Number.isSafeInteger(inputToMinor(text, 2))).toBe(true);
  });

  it('deletes and clears', () => {
    expect(type(['1', '2', 'delete'])).toBe('1');
    expect(type(['1', '.', 'delete', 'delete'])).toBe('');
    expect(type(['1', '2', 'clear'])).toBe('');
    expect(type(['delete'])).toBe('');
  });

  it('treats empty and trailing-dot input sensibly', () => {
    expect(inputToMinor('', 2)).toBe(0);
    expect(inputToMinor('0.', 2)).toBe(0);
    expect(inputToMinor('12.', 2)).toBe(1200);
  });

  it('pre-fills editing without trailing zeros', () => {
    expect(minorToInput(1230, 2)).toBe('12.3');
    expect(minorToInput(1200, 2)).toBe('12');
    expect(minorToInput(5, 2)).toBe('0.05');
    expect(minorToInput(0, 2)).toBe('');
    expect(minorToInput(1500, 0)).toBe('1500');
    for (const minor of [1, 10, 99, 100, 12345, 99999999999]) {
      expect(inputToMinor(minorToInput(minor, 2), 2)).toBe(minor);
    }
  });
});
