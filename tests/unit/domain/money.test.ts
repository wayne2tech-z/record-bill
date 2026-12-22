import { describe, expect, it } from 'vitest';
import {
  addMinor,
  assertPositiveMinor,
  currencyDigits,
  formatMinor,
  formatMinorParts,
  minorToDecimalString,
  MoneyError,
  parseDecimalToMinor,
  subtractMinor,
  sumMinor,
} from '../../../src/domain/money';

const MAX = Number.MAX_SAFE_INTEGER;

describe('arithmetic', () => {
  it('adds, subtracts and sums integers exactly', () => {
    expect(addMinor(10, 20)).toBe(30);
    expect(subtractMinor(10, 25)).toBe(-15);
    expect(sumMinor([1, 2, 3, -6])).toBe(0);
    expect(sumMinor([])).toBe(0);
  });

  it('does not show float drift for sums that break with decimals', () => {
    // 0.1 + 0.2 !== 0.3 in floats; in sen it is exact.
    expect(sumMinor([10, 20])).toBe(30);
    expect(sumMinor(Array.from({ length: 1000 }, () => 1))).toBe(1000);
  });

  it('rejects non-integers and overflow instead of losing precision', () => {
    expect(() => addMinor(0.5, 1)).toThrow(MoneyError);
    expect(() => addMinor(MAX, 1)).toThrow(MoneyError);
    expect(() => sumMinor([MAX, 1])).toThrow(MoneyError);
    expect(() => addMinor(Number.NaN, 1)).toThrow(MoneyError);
  });

  it('requires stored entry amounts to be positive', () => {
    expect(assertPositiveMinor(1)).toBe(1);
    expect(() => assertPositiveMinor(0)).toThrow(MoneyError);
    expect(() => assertPositiveMinor(-5)).toThrow(MoneyError);
  });
});

describe('currency digits', () => {
  it('knows common currencies', () => {
    expect(currencyDigits('MYR')).toBe(2);
    expect(currencyDigits('JPY')).toBe(0);
    expect(currencyDigits('KWD')).toBe(3);
  });

  it('falls back to Intl for others and rejects garbage', () => {
    expect(currencyDigits('NZD')).toBe(2);
    expect(() => currencyDigits('not-a-code')).toThrow(MoneyError);
  });
});

describe('decimal strings', () => {
  it('converts minor units to exact decimal strings', () => {
    expect(minorToDecimalString(1230, 2)).toBe('12.30');
    expect(minorToDecimalString(5, 2)).toBe('0.05');
    expect(minorToDecimalString(-5, 2)).toBe('-0.05');
    expect(minorToDecimalString(0, 2)).toBe('0.00');
    expect(minorToDecimalString(1500, 0)).toBe('1500');
    expect(minorToDecimalString(MAX, 2)).toBe('90071992547409.91');
  });

  it('parses decimal strings without floats', () => {
    expect(parseDecimalToMinor('12.30', 2)).toBe(1230);
    expect(parseDecimalToMinor('12.3', 2)).toBe(1230);
    expect(parseDecimalToMinor('12', 2)).toBe(1200);
    expect(parseDecimalToMinor('0.01', 2)).toBe(1);
    expect(parseDecimalToMinor('-0.05', 2)).toBe(-5);
    expect(parseDecimalToMinor(' 7 ', 2)).toBe(700);
    // Classic float traps parse exactly.
    expect(parseDecimalToMinor('1.15', 2)).toBe(115);
    expect(parseDecimalToMinor('4.35', 2)).toBe(435);
    expect(parseDecimalToMinor('90071992547409.91', 2)).toBe(MAX);
  });

  it('rejects malformed, over-precise or too-large input', () => {
    for (const bad of ['', 'abc', '1,000', '1.2.3', '1e5', '.5', '+1']) {
      expect(() => parseDecimalToMinor(bad, 2), bad).toThrow(MoneyError);
    }
    expect(() => parseDecimalToMinor('1.234', 2)).toThrow(MoneyError);
    expect(() => parseDecimalToMinor('1.5', 0)).toThrow(MoneyError);
    expect(() => parseDecimalToMinor('90071992547409.92', 2)).toThrow(MoneyError);
  });

  it('round-trips every value', () => {
    for (const minor of [0, 1, 9, 10, 99, 100, 101, 123456789, -1, -100, MAX, -MAX]) {
      expect(parseDecimalToMinor(minorToDecimalString(minor, 2), 2)).toBe(minor);
    }
  });
});

describe('formatMinor', () => {
  it('formats ringgit with the RM symbol and grouping', () => {
    expect(formatMinor(123450, 'MYR')).toBe('RM\u00a01,234.50');
    expect(formatMinor(5, 'MYR')).toBe('RM\u00a00.05');
    expect(formatMinor(0, 'MYR')).toBe('RM\u00a00.00');
  });

  it('is exact at the largest safe integer', () => {
    expect(formatMinor(MAX, 'MYR')).toBe('RM\u00a090,071,992,547,409.91');
    expect(formatMinor(-MAX, 'MYR')).toBe('\u2212RM\u00a090,071,992,547,409.91');
  });

  it('shows the sign as text so meaning never depends on colour', () => {
    expect(formatMinor(-1230, 'MYR')).toBe('\u2212RM\u00a012.30');
    expect(formatMinor(1230, 'MYR', { sign: 'always' })).toBe('+RM\u00a012.30');
    expect(formatMinor(-1230, 'MYR', { sign: 'always' })).toBe('\u2212RM\u00a012.30');
    expect(formatMinor(-1230, 'MYR', { sign: 'never' })).toBe('RM\u00a012.30');
    expect(formatMinor(0, 'MYR', { sign: 'always' })).toBe('RM\u00a00.00');
  });

  it('splits symbol and number exactly for large-figure layouts', () => {
    expect(formatMinorParts(341265, 'MYR')).toEqual({ sign: '', symbol: 'RM', number: '3,412.65' });
    expect(formatMinorParts(-124530, 'MYR')).toEqual({ sign: '−', symbol: 'RM', number: '1,245.30' });
    expect(formatMinorParts(950, 'MYR', { sign: 'always' })).toEqual({ sign: '+', symbol: 'RM', number: '9.50' });
    expect(formatMinorParts(0, 'MYR', { sign: 'always' })).toEqual({ sign: '', symbol: 'RM', number: '0.00' });
    expect(formatMinorParts(MAX, 'MYR').number).toBe('90,071,992,547,409.91');
  });

  it('handles currencies without minor units', () => {
    expect(formatMinor(1500, 'JPY', { locale: 'en-US' })).toBe('¥1,500');
  });
});
