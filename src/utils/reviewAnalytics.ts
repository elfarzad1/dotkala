import type { ProductReview } from '../types/database';

export type StarBucket = 1 | 2 | 3 | 4 | 5;

export interface ReviewBreakdownRow {
  star: StarBucket;
  count: number;
  percent: number;
}

export interface ReviewAnalyticsSummary {
  total: number;
  avgRating: number;
  breakdown: ReviewBreakdownRow[];
  withPhotosCount: number;
  criticalCount: number;
  verifiedCount: number;
}

export interface ReviewFilterOptions {
  rating?: number | null;
  withPhotosOnly?: boolean;
  criticalOnly?: boolean;
  verifiedOnly?: boolean;
}

const SAFE_REVIEW_PHOTO_SRC_RE = /^(?:\/media\/[a-zA-Z0-9_-]{1,100}\/[0-9a-f-]{16,80}\.(?:jpg|jpeg|png|webp)|https:\/\/[^\s"'<>]+)$/i;

export function sanitizeReviewPhotos(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || !SAFE_REVIEW_PHOTO_SRC_RE.test(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= 2) break;
  }
  return out;
}

export function computeReviewStats(approvedReviews: ProductReview[]): ReviewAnalyticsSummary {
  const counts: Record<StarBucket, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  let withPhotosCount = 0;
  let criticalCount = 0;
  let verifiedCount = 0;

  for (const r of approvedReviews) {
    const rawRating = Math.round(Number(r.rating || 5));
    const bucket = Math.min(5, Math.max(1, rawRating)) as StarBucket;
    counts[bucket] += 1;
    sum += bucket;
    if (Array.isArray(r.photos) && r.photos.length > 0) withPhotosCount += 1;
    if (bucket <= 3) criticalCount += 1;
    if (r.isVerifiedBuyer) verifiedCount += 1;
  }

  const total = approvedReviews.length;
  const avgRating = total > 0 ? Number((sum / total).toFixed(1)) : 5.0;
  const breakdown: ReviewBreakdownRow[] = ([5, 4, 3, 2, 1] as StarBucket[]).map((star) => ({
    star,
    count: counts[star],
    percent: total > 0 ? Math.round((counts[star] / total) * 100) : 0,
  }));

  return {
    total,
    avgRating,
    breakdown,
    withPhotosCount,
    criticalCount,
    verifiedCount,
  };
}

export function filterProductReviews(
  approvedReviews: ProductReview[],
  filters: ReviewFilterOptions
): ProductReview[] {
  return approvedReviews.filter((r) => {
    const star = Math.min(5, Math.max(1, Math.round(Number(r.rating || 5))));
    if (filters.rating && star !== filters.rating) return false;
    if (filters.withPhotosOnly && (!Array.isArray(r.photos) || r.photos.length === 0)) return false;
    if (filters.criticalOnly && star > 3) return false;
    if (filters.verifiedOnly && !r.isVerifiedBuyer) return false;
    return true;
  });
}
