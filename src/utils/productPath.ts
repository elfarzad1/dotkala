import { ProductItem, UserProfile } from '../types/database';
import { createSlug } from './seo';

const reserved = new Set(['dotvisionx', 'npv', 'best-products', 'studio', 'cart', 'about', 'contact', 'blog', '404']);
function sellerBase(s: UserProfile): string { return createSlug(s.displayNameEn || s.displayName || 'store'); }
function productBase(p: ProductItem): string { return createSlug(p.titleEn || p.titleFa || 'product'); }

// Numbered suffixes resolve matching names without exposing account or product IDs.
function assignSlug<T>(items: T[], id: (item: T) => string, base: (item: T) => string, blocked: Set<string> = new Set()): Map<string, string> {
  const result = new Map<string, string>();
  const used = new Set(blocked);
  const ordered = items.length <= 1
    ? items
    : [...items].sort((a, b) => {
        const idA = id(a);
        const idB = id(b);
        return idA < idB ? -1 : idA > idB ? 1 : 0;
      });
  for (const item of ordered) {
    const root = base(item) || 'item';
    let slug = root, number = 2;
    while (used.has(slug)) slug = root + '-' + number++;
    used.add(slug);
    result.set(id(item), slug);
  }
  return result;
}

interface StoreIndex {
  slugByUid: Map<string, string>;
  sellerByPrefix: Map<string, UserProfile>;
}

const storeIndexCache = new WeakMap<UserProfile[], StoreIndex>();

function getStoreIndex(profiles: UserProfile[]): StoreIndex {
  const cached = storeIndexCache.get(profiles);
  if (cached) return cached;

  const sellers = profiles.filter((p) => p.role === 'seller');
  const slugByUid = assignSlug(sellers, (p) => p.uid, sellerBase, reserved);
  const sellerByPrefix = new Map<string, UserProfile>();
  for (const s of sellers) {
    const slug = slugByUid.get(s.uid);
    if (slug) {
      sellerByPrefix.set('/dotkala/' + slug, s);
    }
  }
  const index = { slugByUid, sellerByPrefix };
  storeIndexCache.set(profiles, index);
  return index;
}

interface ProductPathIndex {
  pathById: Map<string, string>;
  productByPath: Map<string, ProductItem>;
}

const productPathIndexCache = new WeakMap<ProductItem[], WeakMap<UserProfile[], ProductPathIndex>>();

function getProductPathIndex(products: ProductItem[], profiles: UserProfile[]): ProductPathIndex {
  let byProfiles = productPathIndexCache.get(products);
  if (byProfiles) {
    const cached = byProfiles.get(profiles);
    if (cached) return cached;
  }

  const storeIdx = getStoreIndex(profiles);
  const profileByUid = new Map<string, UserProfile>();
  for (const p of profiles) {
    profileByUid.set(p.uid, p);
  }

  // Group siblings by sellerId + effectiveCat in a single O(N) pass
  const siblingBuckets = new Map<string, ProductItem[]>();
  for (const p of products) {
    const effectiveCat = p.categorySlug || p.category || 'rug';
    const key = `${p.sellerId || ''}\u0000${effectiveCat}`;
    let bucket = siblingBuckets.get(key);
    if (!bucket) {
      bucket = [];
      siblingBuckets.set(key, bucket);
    }
    bucket.push(p);
  }

  const pathById = new Map<string, string>();
  const productByPath = new Map<string, ProductItem>();

  for (const bucket of siblingBuckets.values()) {
    const slugMap = assignSlug(bucket, (item) => item.id, productBase);
    for (const item of bucket) {
      const seller = item.sellerId ? profileByUid.get(item.sellerId) : undefined;
      const store =
        !item.sellerId || seller?.role === 'admin'
          ? '/dotkala/dotvisionx'
          : seller
          ? '/dotkala/' + (storeIdx.slugByUid.get(seller.uid) || createSlug(seller.displayNameEn || seller.displayName || 'store'))
          : '/dotkala/' + createSlug(item.sellerNameEn || item.sellerName || 'store');
      const effectiveCat = item.categorySlug || item.category || 'rug';
      const category = encodeURIComponent(effectiveCat);
      const slug = slugMap.get(item.id) || productBase(item);
      const fullPath = `${store}/${category}/${slug}`;
      pathById.set(item.id, fullPath);
      if (!productByPath.has(fullPath)) {
        productByPath.set(fullPath, item);
      }
    }
  }

  const result = { pathById, productByPath };
  if (!byProfiles) {
    byProfiles = new WeakMap<UserProfile[], ProductPathIndex>();
    productPathIndexCache.set(products, byProfiles);
  }
  byProfiles.set(profiles, result);
  return result;
}

export function storePath(seller: UserProfile, profiles: UserProfile[] = []): string {
  if (profiles.length > 0) {
    const idx = getStoreIndex(profiles);
    const cached = idx.slugByUid.get(seller.uid);
    if (cached) return '/dotkala/' + cached;
  }
  const sellers = profiles.filter((p) => p.role === 'seller');
  if (!sellers.some((p) => p.uid === seller.uid)) sellers.push(seller);
  return '/dotkala/' + assignSlug(sellers, (p) => p.uid, sellerBase, reserved).get(seller.uid);
}

export function productPath(product: ProductItem, profiles: UserProfile[], products: ProductItem[] = []): string {
  if (products.length > 0) {
    const idx = getProductPathIndex(products, profiles);
    const cached = idx.pathById.get(product.id);
    if (cached) return cached;
  }
  const seller = profiles.find((p) => p.uid === product.sellerId);
  const store =
    !product.sellerId || seller?.role === 'admin'
      ? '/dotkala/dotvisionx'
      : seller
      ? storePath(seller, profiles)
      : '/dotkala/' + createSlug(product.sellerNameEn || product.sellerName || 'store');
  const effectiveCat = product.categorySlug || product.category || 'rug';
  const category = encodeURIComponent(effectiveCat);
  const siblings = products.filter(
    (p) => p.sellerId === product.sellerId && (p.categorySlug || p.category || 'rug') === effectiveCat
  );
  if (!siblings.some((p) => p.id === product.id)) siblings.push(product);
  const slug = assignSlug(siblings, (p) => p.id, productBase).get(product.id);
  return `${store}/${category}/${slug}`;
}

export function productIdFromPath(path: string): string | null {
  const match = path.match(/^\/(?:dotkala|decor)\/[^/]+\/[^/]+\/[^/]+--([^/]+)\/?$/);
  if (!match) return null;
  try { return decodeURIComponent(match[1]); } catch { return null; }
}

export function resolveProductPath(path: string, products: ProductItem[], profiles: UserProfile[]): ProductItem | undefined {
  const normalized = path
    .replace(/^\/decor(?=\/|$)/, '/dotkala')
    .replace(/^\/dotkala\/npv(?=\/|$)/, '/dotkala/dotvisionx')
    .replace(/\/$/, '');
  if (products.length === 0) return undefined;
  return getProductPathIndex(products, profiles).productByPath.get(normalized);
}

export function resolveStorePath(path: string, profiles: UserProfile[]): UserProfile | undefined {
  const match = path.match(/^(\/(?:dotkala|decor)\/[^/]+)(?:\/([^/]+))?\/?$/);
  if (!match) return undefined;
  const canonicalPrefix = match[1].replace(/^\/decor(?=\/|$)/, '/dotkala');
  if (profiles.length === 0) return undefined;
  return getStoreIndex(profiles).sellerByPrefix.get(canonicalPrefix);
}
