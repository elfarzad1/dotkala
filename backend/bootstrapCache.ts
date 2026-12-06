export interface PublicBootstrapCacheEntry {
  json: string;
  etag: string;
  expiresAt: number;
}

export interface TimedCacheEntry<T> {
  value: T;
  expiresAt: number;
}

const BOOTSTRAP_TTL_MS = 20_000;
const SITEMAP_TTL_MS = 5 * 60_000;
const SSR_SNAPSHOT_TTL_MS = 30_000;
const SSR_HTML_TTL_MS = 60_000;

const MAX_SITEMAP_CACHE_ENTRIES = 40;
const MAX_SSR_HTML_CACHE_ENTRIES = 300;

let cachedEntry: PublicBootstrapCacheEntry | null = null;
let inFlightLoad: Promise<PublicBootstrapCacheEntry> | null = null;

const sitemapCache = new Map<string, TimedCacheEntry<string>>();
const sitemapInFlight = new Map<string, Promise<string>>();

let ssrSnapshotCache: TimedCacheEntry<unknown> | null = null;
let ssrSnapshotInFlight: Promise<unknown> | null = null;

const ssrHtmlCache = new Map<string, TimedCacheEntry<{ html: string; statusCode: number }>>();

export function invalidatePublicBootstrapCache(): void {
  cachedEntry = null;
  sitemapCache.clear();
  ssrSnapshotCache = null;
  ssrHtmlCache.clear();
}

export async function getOrLoadPublicBootstrap(
  loader: () => Promise<{ json: string; etag: string }>
): Promise<PublicBootstrapCacheEntry> {
  const now = Date.now();
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return cachedEntry;
  }
  if (!inFlightLoad) {
    inFlightLoad = loader()
      .then((fresh) => {
        const entry: PublicBootstrapCacheEntry = {
          json: fresh.json,
          etag: fresh.etag,
          expiresAt: Date.now() + BOOTSTRAP_TTL_MS,
        };
        cachedEntry = entry;
        return entry;
      })
      .finally(() => {
        inFlightLoad = null;
      });
  }
  return inFlightLoad;
}

export async function getOrLoadSitemapXml(
  cacheKey: string,
  loader: () => Promise<string | null>
): Promise<string | null> {
  const now = Date.now();
  const hit = sitemapCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }
  const existing = sitemapInFlight.get(cacheKey);
  if (existing) {
    return existing;
  }
  const promise = loader()
    .then((xml) => {
      if (xml != null) {
        if (sitemapCache.size >= MAX_SITEMAP_CACHE_ENTRIES) {
          const oldestKey = sitemapCache.keys().next().value;
          if (oldestKey) sitemapCache.delete(oldestKey);
        }
        sitemapCache.set(cacheKey, { value: xml, expiresAt: Date.now() + SITEMAP_TTL_MS });
      }
      return xml || '';
    })
    .finally(() => {
      sitemapInFlight.delete(cacheKey);
    });
  sitemapInFlight.set(cacheKey, promise);
  const resolved = await promise;
  return resolved || null;
}

export async function getOrLoadSsrSnapshot<T>(loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  if (ssrSnapshotCache && ssrSnapshotCache.expiresAt > now) {
    return ssrSnapshotCache.value as T;
  }
  if (!ssrSnapshotInFlight) {
    ssrSnapshotInFlight = loader()
      .then((snapshot) => {
        ssrSnapshotCache = { value: snapshot, expiresAt: Date.now() + SSR_SNAPSHOT_TTL_MS };
        return snapshot;
      })
      .finally(() => {
        ssrSnapshotInFlight = null;
      });
  }
  return (await ssrSnapshotInFlight) as T;
}

export function getCachedSsrHtml(cacheKey: string): { html: string; statusCode: number } | null {
  const hit = ssrHtmlCache.get(cacheKey);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    ssrHtmlCache.delete(cacheKey);
    return null;
  }
  return hit.value;
}

export function setCachedSsrHtml(cacheKey: string, html: string, statusCode: number): void {
  if (ssrHtmlCache.size >= MAX_SSR_HTML_CACHE_ENTRIES) {
    const oldestKey = ssrHtmlCache.keys().next().value;
    if (oldestKey) ssrHtmlCache.delete(oldestKey);
  }
  const ttl = statusCode === 404 ? 15_000 : SSR_HTML_TTL_MS;
  ssrHtmlCache.set(cacheKey, {
    value: { html, statusCode },
    expiresAt: Date.now() + ttl,
  });
}
