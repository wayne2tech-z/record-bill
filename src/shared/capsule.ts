import type { Minor } from '../domain/money';

/**
 * Capsule height for an amount (the design's signature): grows with the logarithm
 * of the amount, so RM 1,500 rent does not flatten a RM 6.50 breakfast. Every ten
 * times the money adds 30px; capped at 120px. (The prototype used 46px per decade;
 * in the real list that made rows so tall that a screen held only four or five.) The exact amount is always printed
 * beside the capsule, the shape only gives a feel.
 *
 * Float maths here is fine: this is a pixel height, never stored or summed as money.
 */
export const CAPSULE_MIN = 6;
export const CAPSULE_MAX = 120;

export function capsuleHeight(amountMinor: Minor, minorDigits = 2): number {
  if (amountMinor <= 0) return CAPSULE_MIN;
  const major = amountMinor / 10 ** minorDigits;
  const height = 6 + 30 * Math.log10(major);
  return Math.round(Math.min(CAPSULE_MAX, Math.max(CAPSULE_MIN, height)));
}
