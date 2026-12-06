export interface PublicBootstrapCacheEntry {
  json: string;
  etag: string;
  expiresAt: number;
}

const BOOTSTRAP_TTL_MS = 20_000;
let cachedEntry: PublicBootstrapCacheEntry | null = null;
let inFlightLoad: Promise<PublicBootstrapCacheEntry> | null = null;

export function invalidatePublicBootstrapCache(): void {
  cachedEntry = null;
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
