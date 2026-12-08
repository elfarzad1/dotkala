const GUEST_WISHLIST_STORAGE_KEY = 'npv_favorites';
const MAX_GUEST_FAVORITES = 100;
const SAFE_PRODUCT_ID_RE = /^[a-zA-Z0-9_-]{1,120}$/;
const FORBIDDEN_IDS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf']);

export function isValidProductId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value) return false;
  if (FORBIDDEN_IDS.has(trimmed)) return false;
  return SAFE_PRODUCT_ID_RE.test(trimmed);
}

export function sanitizeWishlistIds(raw: unknown, allowedIds?: Set<string> | null): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (!isValidProductId(item)) continue;
    if (allowedIds && allowedIds.size > 0 && !allowedIds.has(item)) continue;
    if (seen.has(item)) continue;
    seen.add(item);
    clean.push(item);
    if (clean.length >= MAX_GUEST_FAVORITES) break;
  }
  return clean;
}

export function parseGuestWishlistRaw(rawJson: string | null | undefined): string[] {
  if (!rawJson || typeof rawJson !== 'string') return [];
  if (rawJson.length > 32_768) return [];
  try {
    const parsed: unknown = JSON.parse(rawJson);
    return sanitizeWishlistIds(parsed);
  } catch {
    return [];
  }
}

export function loadGuestFavorites(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    return parseGuestWishlistRaw(window.localStorage.getItem(GUEST_WISHLIST_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveGuestFavorites(ids: string[]): string[] {
  const clean = sanitizeWishlistIds(ids);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (clean.length === 0) {
        window.localStorage.removeItem(GUEST_WISHLIST_STORAGE_KEY);
      } else {
        window.localStorage.setItem(GUEST_WISHLIST_STORAGE_KEY, JSON.stringify(clean));
      }
    } catch {
      // Ignore quota / private mode storage errors safely
    }
  }
  return clean;
}

export function clearGuestFavorites(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(GUEST_WISHLIST_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function toggleGuestFavoriteId(current: string[], productId: string): string[] {
  if (!isValidProductId(productId)) {
    return sanitizeWishlistIds(current);
  }
  const cleanCurrent = sanitizeWishlistIds(current);
  const next = cleanCurrent.includes(productId)
    ? cleanCurrent.filter((id) => id !== productId)
    : [...cleanCurrent, productId];
  return saveGuestFavorites(next);
}

/**
 * Merges guest wishlist IDs into authenticated account favorites.
 * Validates against the known catalog product ID set (if non-empty) so tampered localStorage values cannot inject fake IDs.
 */
export function mergeGuestAndAccountFavorites(
  accountFavorites: unknown,
  guestFavorites: unknown,
  validCatalogIds?: Set<string> | null
): { merged: string[]; addedCount: number } {
  const safeAccount = sanitizeWishlistIds(accountFavorites);
  const safeGuest = sanitizeWishlistIds(guestFavorites, validCatalogIds);
  const seen = new Set(safeAccount);
  const merged = [...safeAccount];
  let addedCount = 0;

  for (const id of safeGuest) {
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
    addedCount += 1;
    if (merged.length >= 200) break;
  }

  return { merged, addedCount };
}
