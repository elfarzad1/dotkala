import { ProductItem, UserProfile } from '../types/database';
import { createSlug } from './seo';

const reserved = new Set(['dotvisionx', 'npv', 'best-products', 'studio', 'cart', 'about', 'contact', 'blog', '404']);
function sellerBase(s: UserProfile): string { return createSlug(s.displayNameEn || s.displayName || 'store'); }
function productBase(p: ProductItem): string { return createSlug(p.titleEn || p.titleFa || 'product'); }

// Numbered suffixes resolve matching names without exposing account or product IDs.
function assignSlug<T>(items: T[], id: (item: T) => string, base: (item: T) => string, blocked: Set<string> = new Set()): Map<string, string> {
  const result = new Map<string, string>();
  const used = new Set(blocked);
  for (const item of [...items].sort((a, b) => id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0)) {
    const root = base(item) || 'item';
    let slug = root, number = 2;
    while (used.has(slug)) slug = root + '-' + number++;
    used.add(slug);
    result.set(id(item), slug);
  }
  return result;
}

export function storePath(seller: UserProfile, profiles: UserProfile[] = []): string {
  const sellers = profiles.filter(p => p.role === 'seller');
  if (!sellers.some(p => p.uid === seller.uid)) sellers.push(seller);
  return '/dotkala/' + assignSlug(sellers, p => p.uid, sellerBase, reserved).get(seller.uid);
}

export function productPath(product: ProductItem, profiles: UserProfile[], products: ProductItem[] = []): string {
  const seller = profiles.find(p => p.uid === product.sellerId);
  const store = !product.sellerId || seller?.role === 'admin' ? '/dotkala/dotvisionx' : seller ? storePath(seller, profiles) : '/dotkala/' + createSlug(product.sellerNameEn || product.sellerName || 'store');
  const effectiveCat = product.categorySlug || product.category || 'rug';
  const category = encodeURIComponent(effectiveCat);
  const siblings = products.filter(p => p.sellerId === product.sellerId && (p.categorySlug || p.category || 'rug') === effectiveCat);
  if (!siblings.some(p => p.id === product.id)) siblings.push(product);
  const slug = assignSlug(siblings, p => p.id, productBase).get(product.id);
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
  return products.find(product => productPath(product, profiles, products) === normalized);
}

export function resolveStorePath(path: string, profiles: UserProfile[]): UserProfile | undefined {
  const match = path.match(/^(\/(?:dotkala|decor)\/[^/]+)(?:\/([^/]+))?\/?$/);
  if (!match) return undefined;
  const canonicalPrefix = match[1].replace(/^\/decor(?=\/|$)/, '/dotkala');
  return profiles.find(p => p.role === 'seller' && storePath(p, profiles) === canonicalPrefix);
}
