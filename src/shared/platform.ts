/**
 * True when running from the home screen (installed PWA) rather than a Safari tab.
 * On iPhone the two keep SEPARATE storage, which is why the app tells people to
 * install first and not to keep records in the browser.
 */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
}

/**
 * Asks the browser not to evict our data when the phone runs low on space.
 * Best effort: older Safari has no StorageManager, and a refusal changes nothing we do.
 */
export function requestPersistentStorage(): void {
  if (!('storage' in navigator) || !('persist' in navigator.storage)) return;
  navigator.storage.persist().catch(() => undefined);
}
