import { useCallback, useEffect, useMemo, useState } from 'react';
import { ProductItem } from '../types/database';

export const RECENTLY_VIEWED_STORAGE_KEY = 'npv_recently_viewed_v1';
export const RECENTLY_VIEWED_EVENT = 'npv-recently-viewed-changed';
export const MAX_RECENTLY_VIEWED = 12;

export interface MinimalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getBrowserStorage(explicitStorage?: MinimalStorage | null): MinimalStorage | null {
  if (explicitStorage) return explicitStorage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getRecentlyViewedProductIds(storage?: MinimalStorage | null): string[] {
  const store = getBrowserStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const entry of parsed) {
      if (typeof entry !== 'string') continue;
      const trimmed = entry.trim();
      if (!trimmed || seen.has(trimmed) || trimmed.length > 160) continue;
      seen.add(trimmed);
      unique.push(trimmed);
      if (unique.length >= MAX_RECENTLY_VIEWED) break;
    }
    return unique;
  } catch {
    return [];
  }
}

export function recordRecentlyViewedProduct(
  productId: string,
  storage?: MinimalStorage | null
): string[] {
  const cleanId = typeof productId === 'string' ? productId.trim() : '';
  if (!cleanId || cleanId.length > 160) {
    return getRecentlyViewedProductIds(storage);
  }
  const existing = getRecentlyViewedProductIds(storage);
  const next = [cleanId, ...existing.filter((id) => id !== cleanId)].slice(0, MAX_RECENTLY_VIEWED);
  const store = getBrowserStorage(storage);
  if (store) {
    try {
      store.setItem(RECENTLY_VIEWED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota / privacy errors
    }
  }
  if (!storage && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent(RECENTLY_VIEWED_EVENT, { detail: { ids: next } }));
    } catch {
      // ignore custom event failure in constrained environments
    }
  }
  return next;
}

export function resolveRecentlyViewedProducts(
  recentIds: string[],
  visibleProducts: ProductItem[],
  options?: { excludeProductId?: string | null; limit?: number }
): ProductItem[] {
  const limit = Math.max(1, Math.min(options?.limit ?? 8, MAX_RECENTLY_VIEWED));
  const excludeId = options?.excludeProductId || null;
  const byId = new Map<string, ProductItem>();
  for (const product of visibleProducts) {
    if (product?.id) byId.set(product.id, product);
  }
  const resolved: ProductItem[] = [];
  for (const id of recentIds) {
    if (excludeId && id === excludeId) continue;
    const match = byId.get(id);
    if (match) {
      resolved.push(match);
      if (resolved.length >= limit) break;
    }
  }
  return resolved;
}

export function useRecentlyViewedProducts(
  visibleProducts: ProductItem[],
  options?: { excludeProductId?: string | null; limit?: number }
) {
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentlyViewedProductIds());

  const refresh = useCallback(() => {
    setRecentIds(getRecentlyViewedProductIds());
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleCustom = (event: Event) => {
      const detail = (event as CustomEvent<{ ids?: string[] }>).detail;
      if (detail && Array.isArray(detail.ids)) {
        setRecentIds(detail.ids);
      } else {
        refresh();
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === RECENTLY_VIEWED_STORAGE_KEY) {
        refresh();
      }
    };
    window.addEventListener(RECENTLY_VIEWED_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(RECENTLY_VIEWED_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refresh]);

  const excludeProductId = options?.excludeProductId || null;
  const limit = options?.limit ?? 8;

  const recentProducts = useMemo(
    () => resolveRecentlyViewedProducts(recentIds, visibleProducts, { excludeProductId, limit }),
    [recentIds, visibleProducts, excludeProductId, limit]
  );

  return { recentIds, recentProducts };
}
