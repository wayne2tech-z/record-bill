import { cardOutline, cashOutline, phonePortraitOutline, walletOutline } from 'ionicons/icons';
import type { AccountType } from '../domain/types';

/**
 * Emoji for category icon keys (stored on Category.icon), drawn by CategoryIcon. The first
 * block are the presets' keys; the rest are extra choices for user-made categories. Keys
 * are stored in the database, so never rename one; unknown keys fall back to "other".
 */
export const CATEGORY_ICONS: Readonly<Record<string, string>> = {
  dining: '🍜',
  groceries: '🥬',
  transport: '🚗',
  shopping: '🛍️',
  housing: '🏠',
  utilities: '💡',
  entertainment: '🎬',
  medical: '💊',
  education: '🎓',
  telecom: '📶',
  salary: '💰',
  bonus: '🎁',
  investment: '📈',
  other: '📦',
  coffee: '☕',
  drinks: '🍺',
  bus: '🚌',
  travel: '✈️',
  clothing: '👕',
  beauty: '💄',
  fitness: '🏋️',
  health: '❤️',
  pets: '🐾',
  family: '👪',
  books: '📚',
  games: '🎮',
  repair: '🔧',
  insurance: '🛡️',
  phone: '📱',
};

/** Order of the icon picker. */
export const CATEGORY_ICON_KEYS: readonly string[] = Object.keys(CATEGORY_ICONS);

export function categoryEmoji(key: string): string {
  return CATEGORY_ICONS[key] ?? '📦';
}

/** A transfer has no category. */
export const TRANSFER_EMOJI = '🔁';

const ACCOUNT_ICONS: Readonly<Record<AccountType, string>> = {
  cash: cashOutline,
  debitCard: cardOutline,
  creditCard: cardOutline,
  eWallet: phonePortraitOutline,
};

export function accountIcon(type: AccountType | undefined): string {
  return type ? ACCOUNT_ICONS[type] : walletOutline;
}
