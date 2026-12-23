/**
 * Money is always an integer count of the currency's minor unit (sen for MYR).
 *
 * JavaScript has no Int64, so amounts are `number`s that must stay safe integers
 * (|n| <= 2^53 - 1, about 90 trillion ringgit). Every operation here checks that.
 * Floats never enter: input is parsed from strings and display splits the integer
 * exactly with BigInt, so there is no division and no rounding anywhere.
 */
export type Minor = number;

export class MoneyError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function isMinor(value: unknown): value is Minor {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function assertMinor(value: unknown, what = 'amount'): Minor {
  if (!isMinor(value)) throw new MoneyError(`${what} must be a safe integer of minor units, got ${String(value)}`);
  return value;
}

/** Positive amount as stored on an entry: direction comes from the entry type, never the sign. */
export function assertPositiveMinor(value: unknown, what = 'amount'): Minor {
  const minor = assertMinor(value, what);
  if (minor <= 0) throw new MoneyError(`${what} must be greater than zero, got ${minor}`);
  return minor;
}

export function addMinor(a: Minor, b: Minor): Minor {
  return assertMinor(assertMinor(a) + assertMinor(b), 'sum');
}

export function subtractMinor(a: Minor, b: Minor): Minor {
  return assertMinor(assertMinor(a) - assertMinor(b), 'difference');
}

export function sumMinor(values: Iterable<Minor>): Minor {
  let total = 0;
  for (const value of values) total = addMinor(total, value);
  return total;
}

// ---------------------------------------------------------------------------
// Currency minor-unit digits

/** ISO 4217 minor-unit digits for currencies we expect to meet; others ask Intl. */
const KNOWN_DIGITS: Readonly<Record<string, number>> = {
  MYR: 2,
  SGD: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  CNY: 2,
  HKD: 2,
  TWD: 2,
  THB: 2,
  AUD: 2,
  IDR: 2,
  PHP: 2,
  INR: 2,
  JPY: 0,
  KRW: 0,
  VND: 0,
  BHD: 3,
  KWD: 3,
};

export function currencyDigits(currency: string): number {
  const known = KNOWN_DIGITS[currency];
  if (known !== undefined) return known;
  try {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
    return digits ?? 2;
  } catch {
    throw new MoneyError(`unknown currency code ${currency}`);
  }
}

// ---------------------------------------------------------------------------
// Exact conversion between minor units and decimal strings

/** Exact decimal string, e.g. (-1230, 2) -> "-12.30". Used by CSV export and inputs. */
export function minorToDecimalString(minor: Minor, digits: number): string {
  const { negative, whole, fraction } = splitMinor(minor, digits);
  const body = digits === 0 ? whole.toString() : `${whole.toString()}.${fraction}`;
  return negative ? `-${body}` : body;
}

/**
 * Parses a plain decimal string ("12", "12.3", "-0.05") into minor units.
 * Rejects more fraction digits than the currency has, rather than rounding.
 */
export function parseDecimalToMinor(text: string, digits: number): Minor {
  const match = /^(-)?(\d+)(?:\.(\d*))?$/.exec(text.trim());
  if (!match) throw new MoneyError(`not a decimal amount: "${text}"`);
  const [, sign, wholeText = '0', fractionText = ''] = match;
  if (fractionText.length > digits) throw new MoneyError(`"${text}" has more than ${digits} decimal places`);
  const scaled = BigInt(wholeText) * 10n ** BigInt(digits) + BigInt(fractionText.padEnd(digits, '0') || '0');
  const signed = sign ? -scaled : scaled;
  if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new MoneyError(`"${text}" is too large`);
  }
  return Number(signed);
}

interface SplitMinor {
  negative: boolean;
  whole: bigint;
  /** Exactly `digits` characters, zero-padded. */
  fraction: string;
}

function splitMinor(minor: Minor, digits: number): SplitMinor {
  const value = BigInt(assertMinor(minor));
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const scale = 10n ** BigInt(digits);
  return {
    negative,
    whole: abs / scale,
    fraction: digits === 0 ? '' : (abs % scale).toString().padStart(digits, '0'),
  };
}

// ---------------------------------------------------------------------------
// Display

export type SignStyle =
  /** "-RM 5.00" for negatives only. Balances and totals. */
  | 'auto'
  /** "+RM 5.00" / "-RM 5.00". Income and expense rows, so sign never relies on colour. */
  | 'always'
  /** "RM 5.00" regardless of sign. */
  | 'never';

export interface FormatOptions {
  locale?: string;
  sign?: SignStyle;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatterFor(locale: string, currency: string, digits: number): Intl.NumberFormat {
  const key = `${locale}|${currency}|${digits}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export interface MoneyParts {
  /** "−" for negatives, "+" for positives when asked, else "". Uses U+2212 MINUS SIGN for typography. */
  sign: '' | '+' | '−';
  /** "RM" */
  symbol: string;
  /** "3,412.65" */
  number: string;
}

/**
 * The same exact formatting as formatMinor, split so the UI can set the symbol
 * and the number at different sizes (the big "本月已花" figure).
 */
export function formatMinorParts(minor: Minor, currency: string, options: FormatOptions = {}): MoneyParts {
  const { locale = 'zh-CN', sign = 'auto' } = options;
  const digits = currencyDigits(currency);
  const { negative, whole, fraction } = splitMinor(minor, digits);
  const parts = formatterFor(locale, currency, digits).formatToParts(whole);
  const symbol = parts.find((p) => p.type === 'currency')?.value ?? currency;
  const number = parts
    .filter((p) => ['integer', 'group', 'decimal', 'fraction'].includes(p.type))
    .map((p) => (p.type === 'fraction' ? fraction : p.value))
    .join('');
  const isZero = whole === 0n && /^0*$/.test(fraction);
  const signText = sign === 'never' || isZero ? '' : negative ? '−' : sign === 'always' ? '+' : '';
  return { sign: signText, symbol, number };
}

/**
 * Formats minor units as currency, e.g. 123450 MYR -> "RM 1,234.50".
 * The whole part is formatted from a BigInt and the fraction digits are spliced in
 * from the exact remainder, so the result is exact for every safe integer.
 */
export function formatMinor(minor: Minor, currency: string, options: FormatOptions = {}): string {
  const { locale = 'zh-CN', sign = 'auto' } = options;
  const digits = currencyDigits(currency);
  const { negative, whole, fraction } = splitMinor(minor, digits);
  const body = formatterFor(locale, currency, digits)
    .formatToParts(whole)
    .map((part) => (part.type === 'fraction' ? fraction : part.value))
    .join('');
  const isZero = whole === 0n && /^0*$/.test(fraction);
  if (sign === 'never' || isZero) return body;
  if (negative) return `\u2212${body}`; // typographic minus, matching formatMinorParts
  return sign === 'always' ? `+${body}` : body;
}
