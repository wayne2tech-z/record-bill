import {
  airplaneOutline,
  bagHandleOutline,
  barbellOutline,
  basketOutline,
  beerOutline,
  bookOutline,
  busOutline,
  cafeOutline,
  cardOutline,
  carOutline,
  cashOutline,
  constructOutline,
  ellipsisHorizontalCircleOutline,
  filmOutline,
  flashOutline,
  gameControllerOutline,
  giftOutline,
  heartOutline,
  homeOutline,
  medkitOutline,
  pawOutline,
  peopleOutline,
  phonePortraitOutline,
  restaurantOutline,
  schoolOutline,
  shieldCheckmarkOutline,
  shirtOutline,
  sparklesOutline,
  trendingUpOutline,
  walletOutline,
  wifiOutline,
} from 'ionicons/icons';
import type { AccountType } from '../domain/types';

/**
 * Line icons for category icon keys (stored on Category.icon). The first block are
 * the presets' keys; the rest are extra choices for user-made categories. Keys are
 * stored in the database, so never rename one; unknown keys fall back to "other".
 */
export const CATEGORY_ICONS: Readonly<Record<string, string>> = {
  dining: restaurantOutline,
  groceries: basketOutline,
  transport: carOutline,
  shopping: bagHandleOutline,
  housing: homeOutline,
  utilities: flashOutline,
  entertainment: filmOutline,
  medical: medkitOutline,
  education: schoolOutline,
  telecom: wifiOutline,
  salary: cashOutline,
  bonus: giftOutline,
  investment: trendingUpOutline,
  other: ellipsisHorizontalCircleOutline,
  coffee: cafeOutline,
  drinks: beerOutline,
  bus: busOutline,
  travel: airplaneOutline,
  clothing: shirtOutline,
  beauty: sparklesOutline,
  fitness: barbellOutline,
  health: heartOutline,
  pets: pawOutline,
  family: peopleOutline,
  books: bookOutline,
  games: gameControllerOutline,
  repair: constructOutline,
  insurance: shieldCheckmarkOutline,
  phone: phonePortraitOutline,
};

/** Order of the icon picker. */
export const CATEGORY_ICON_KEYS: readonly string[] = Object.keys(CATEGORY_ICONS);

export function categoryIcon(key: string): string {
  return CATEGORY_ICONS[key] ?? ellipsisHorizontalCircleOutline;
}

const ACCOUNT_ICONS: Readonly<Record<AccountType, string>> = {
  cash: cashOutline,
  debitCard: cardOutline,
  creditCard: cardOutline,
  eWallet: phonePortraitOutline,
};

export function accountIcon(type: AccountType | undefined): string {
  return type ? ACCOUNT_ICONS[type] : walletOutline;
}

/**
 * Colour family for a category's round icon in lists (theme.css .tone-*). Like icons,
 * keyed by Category.icon; unknown keys fall back to slate. Amounts keep the money
 * colours (orange spent, mint in); the tone only helps tell rows apart at a glance.
 */
export type CategoryTone = 'orange' | 'green' | 'blue' | 'pink' | 'slate' | 'amber' | 'purple' | 'red' | 'indigo' | 'teal' | 'mint';

const CATEGORY_TONES: Readonly<Record<string, CategoryTone>> = {
  dining: 'orange',
  coffee: 'orange',
  drinks: 'orange',
  groceries: 'green',
  transport: 'blue',
  bus: 'blue',
  travel: 'blue',
  shopping: 'pink',
  clothing: 'pink',
  beauty: 'pink',
  housing: 'slate',
  family: 'slate',
  insurance: 'slate',
  other: 'slate',
  utilities: 'amber',
  repair: 'amber',
  pets: 'amber',
  entertainment: 'purple',
  games: 'purple',
  medical: 'red',
  health: 'red',
  fitness: 'red',
  education: 'indigo',
  books: 'indigo',
  telecom: 'teal',
  phone: 'teal',
  salary: 'mint',
  bonus: 'mint',
  investment: 'mint',
};

export function categoryTone(key: string): CategoryTone {
  return CATEGORY_TONES[key] ?? 'slate';
}
