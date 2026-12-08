import React, { useMemo, useState } from 'react';
import { Camera, CheckCircle2, ImagePlus, MessageSquare, ShieldCheck, Star } from 'lucide-react';
import type { ProductReview } from '../../types/database';
import type { Language } from '../../types';
import { computeReviewStats, filterProductReviews } from '../../utils/reviewAnalytics';
import { buildMediaWidthUrl } from '../../utils/responsiveImage';
import { ProductImageZoomModal } from './ProductImageZoomModal';

interface ProductReviewsSectionProps {
  reviews: ProductReview[];
  language: Language;
  productTitle: string;
  onOpenReviewModal: () => void;
}

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  reviews,
  language,
  productTitle,
  onOpenReviewModal,
}) => {
  const isFa = language === 'fa';
  const [selectedStar, setSelectedStar] = useState<number | null>(null);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [zoomState, setZoomState] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);

  const stats = useMemo(() => computeReviewStats(reviews), [reviews]);

  const filteredReviews = useMemo(
    () =>
      filterProductReviews(reviews, {
        rating: selectedStar,
        withPhotosOnly,
        criticalOnly,
        verifiedOnly,
      }),
    [reviews, selectedStar, withPhotosOnly, criticalOnly, verifiedOnly]
  );

  const customerPhotosGallery = useMemo(() => {
    const gallery: { url: string; reviewerName: string }[] = [];
    for (const r of reviews) {
      if (!Array.isArray(r.photos) || r.photos.length === 0) continue;
      for (const url of r.photos) {
        gallery.push({ url, reviewerName: r.userName });
      }
    }
    return gallery;
  }, [reviews]);

  const hasActiveFilter =
    selectedStar !== null || withPhotosOnly || criticalOnly || verifiedOnly;

  const resetFilters = () => {
    setSelectedStar(null);
    setWithPhotosOnly(false);
    setCriticalOnly(false);
    setVerifiedOnly(false);
  };

  return (
    <section
      id="product-reviews-section"
      className="mt-10 rounded-3xl border border-[#dce4db] bg-white p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-lg font-extrabold text-[#25332d]">
            {isFa ? 'دیدگاه و امتیاز خریداران' : 'Customer Reviews & Ratings'}
          </h2>
          {stats.total > 0 && (
            <p className="text-xs text-[#64756d] mt-0.5 tabular-nums">
              {isFa
                ? `${stats.total.toLocaleString('fa-IR')} دیدگاه تاییدشده · میانگین ${stats.avgRating} از ۵`
                : `${stats.total} verified reviews · Average ${stats.avgRating} of 5`}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenReviewModal}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#304b3d]/25 bg-[#f7f6f2] px-4 py-2 text-xs font-bold text-[#304b3d] hover:bg-[#304b3d] hover:text-white transition-colors cursor-pointer"
        >
          <ImagePlus className="w-4 h-4" />
          <span>{isFa ? 'ثبت دیدگاه و تصویر' : 'Write Review & Add Photo'}</span>
        </button>
      </div>

      {stats.total === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dce4db] bg-[#fafbf8] py-8 px-4 text-center space-y-3">
          <p className="text-sm text-[#64756d]">
            {isFa
              ? 'هنوز دیدگاهی برای این محصول ثبت نشده است. اولین نفری باشید که تجربه و تصویر خود را به اشتراک می‌گذارد.'
              : 'No approved reviews yet. Be the first to share your experience.'}
          </p>
          <button
            type="button"
            onClick={onOpenReviewModal}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#304b3d] px-4 py-2 text-xs font-bold text-white hover:bg-[#405f4d] transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>{isFa ? 'ثبت اولین دیدگاه' : 'Write First Review'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Rating Breakdown + Customer Photo Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5 rounded-2xl border border-[#dce4db] bg-[#f7f6f2] p-4 flex flex-col justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex flex-col items-center justify-center rounded-2xl bg-white border border-[#dce4db] px-4 py-3 min-w-[92px]">
                  <span className="text-3xl font-black text-[#25332d] tabular-nums">
                    {stats.avgRating}
                  </span>
                  <span className="text-[10px] text-[#64756d] mt-0.5">
                    {isFa ? 'از ۵ امتیاز' : 'out of 5'}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        size={16}
                        className={
                          star <= Math.round(stats.avgRating)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-[#dce4db]'
                        }
                      />
                    ))}
                  </div>
                  <p className="text-xs font-semibold text-[#4c5e56] tabular-nums">
                    {isFa
                      ? `مجموعاً ${stats.total.toLocaleString('fa-IR')} نظر`
                      : `${stats.total} total reviews`}
                  </p>
                  {stats.verifiedCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <ShieldCheck className="w-3 h-3" />
                      {isFa
                        ? `${stats.verifiedCount.toLocaleString('fa-IR')} خریدار واقعی`
                        : `${stats.verifiedCount} verified buyers`}
                    </span>
                  )}
                </div>
              </div>

              {/* 5★ to 1★ clickable distribution bars */}
              <div className="space-y-1.5">
                {stats.breakdown.map((row) => {
                  const isActive = selectedStar === row.star;
                  return (
                    <button
                      key={row.star}
                      type="button"
                      onClick={() =>
                        setSelectedStar((prev) => (prev === row.star ? null : row.star))
                      }
                      aria-pressed={isActive}
                      className={`w-full flex items-center gap-2.5 rounded-lg px-2 py-1 text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#304b3d]/10 ring-1 ring-[#304b3d]'
                          : 'hover:bg-white/80'
                      }`}
                    >
                      <span className="flex items-center gap-0.5 w-10 shrink-0 font-bold text-[#25332d] tabular-nums">
                        {isFa ? row.star.toLocaleString('fa-IR') : row.star}
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[#e4ebe3] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400 transition-all duration-300"
                          style={{ width: `${row.percent}%` }}
                        />
                      </div>
                      <span className="w-12 text-end text-[11px] font-semibold text-[#5a6d62] tabular-nums">
                        {row.count > 0
                          ? isFa
                            ? `${row.percent.toLocaleString('fa-IR')}٪`
                            : `${row.percent}%`
                          : '۰٪'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Customer Photos Gallery Frame */}
            <div className="lg:col-span-7 rounded-2xl border border-[#dce4db] bg-[#fafbf8] p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#25332d]">
                  <Camera className="w-4 h-4 text-[#304b3d]" />
                  <span>
                    {isFa
                      ? 'تصاویر ارسالی خریداران (تایید شده)'
                      : 'Verified Customer Photos'}
                  </span>
                  <span className="rounded-md bg-[#edf2eb] px-1.5 py-0.5 text-[10px] font-bold text-[#304b3d] tabular-nums">
                    {customerPhotosGallery.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                  </span>
                </div>
              </div>

              {customerPhotosGallery.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#dce4db] bg-white/60 py-6 px-4 text-center">
                  <Camera className="w-6 h-6 text-[#83958a] mb-2" />
                  <p className="text-xs text-[#64756d]">
                    {isFa
                      ? 'هنوز تصویر تاییدشده‌ای از مشتریان ثبت نشده است. با ارسال عکس محصول در منزل خود به انتخاب بهتر دیگران کمک کنید.'
                      : 'No approved customer photos yet. Upload a photo of this item in your space.'}
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                  {customerPhotosGallery.map((item, idx) => (
                    <button
                      key={`${item.url}-${idx}`}
                      type="button"
                      onClick={() =>
                        setZoomState({
                          images: customerPhotosGallery.map((g) => g.url),
                          index: idx,
                          title: isFa
                            ? `تصویر ارسالی ${item.reviewerName} — ${productTitle}`
                            : `Photo by ${item.reviewerName}`,
                        })
                      }
                      className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[#dce4db] bg-white cursor-zoom-in"
                    >
                      <img
                        src={buildMediaWidthUrl(item.url, 320)}
                        alt={item.reviewerName}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* One-click Review Filter Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#eceee9]">
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                    !hasActiveFilter
                      ? 'border-[#304b3d] bg-[#304b3d] text-white'
                      : 'border-[#dce4db] bg-white text-[#4c5e56] hover:border-[#304b3d]'
                  }`}
                >
                  {isFa
                    ? `همه (${stats.total.toLocaleString('fa-IR')})`
                    : `All (${stats.total})`}
                </button>

                <button
                  type="button"
                  onClick={() => setVerifiedOnly((v) => !v)}
                  aria-pressed={verifiedOnly}
                  className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                    verifiedOnly
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-[#dce4db] bg-white text-[#4c5e56] hover:border-emerald-600'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {isFa
                      ? `خریدار واقعی (${stats.verifiedCount.toLocaleString('fa-IR')})`
                      : `Verified Buyers (${stats.verifiedCount})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWithPhotosOnly((v) => !v)}
                  aria-pressed={withPhotosOnly}
                  className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                    withPhotosOnly
                      ? 'border-[#304b3d] bg-[#304b3d] text-white'
                      : 'border-[#dce4db] bg-white text-[#4c5e56] hover:border-[#304b3d]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>
                    {isFa
                      ? `دارای تصویر (${stats.withPhotosCount.toLocaleString('fa-IR')})`
                      : `With Photos (${stats.withPhotosCount})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCriticalOnly((v) => !v)}
                  aria-pressed={criticalOnly}
                  className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                    criticalOnly
                      ? 'border-amber-700 bg-amber-700 text-white'
                      : 'border-[#dce4db] bg-white text-[#4c5e56] hover:border-amber-600'
                  }`}
                >
                  {isFa
                    ? `نظرات انتقادی (${stats.criticalCount.toLocaleString('fa-IR')})`
                    : `Critical <=3★ (${stats.criticalCount})`}
                </button>
              </div>
            </div>
          </div>

          {/* Filtered Reviews Grid */}
          {filteredReviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#dce4db] bg-[#fafbf8] py-8 px-4 text-center space-y-2">
              <p className="text-xs font-bold text-[#4c5e56]">
                {isFa
                  ? 'نظری مطابق فیلتر انتخاب‌شده یافت نشد.'
                  : 'No reviews match the selected filter.'}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-9 items-center rounded-xl border border-[#dce4db] bg-white px-3 py-1.5 text-xs font-bold text-[#304b3d] hover:bg-[#edf2eb] cursor-pointer"
              >
                {isFa ? 'نمایش همه دیدگاه‌ها' : 'Show all reviews'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-[#dce4db] bg-[#f7f6f2] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-sm font-bold text-[#25332d] truncate">
                          {rev.userName}
                        </span>
                        {rev.isVerifiedBuyer && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            {isFa ? 'خریدار واقعی' : 'Verified Buyer'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={13}
                            className={
                              s <= rev.rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-[#dce4db]'
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <p className="text-xs text-[#4c5e56] leading-relaxed whitespace-pre-line">
                      {rev.comment}
                    </p>

                    {Array.isArray(rev.photos) && rev.photos.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {rev.photos.map((photoUrl, pIdx) => (
                          <button
                            key={`${photoUrl}-${pIdx}`}
                            type="button"
                            onClick={() =>
                              setZoomState({
                                images: rev.photos || [],
                                index: pIdx,
                                title: isFa
                                  ? `تصویر ارسالی ${rev.userName}`
                                  : `Customer photo by ${rev.userName}`,
                              })
                            }
                            className="group relative h-16 w-16 overflow-hidden rounded-xl border border-[#dce4db] bg-white cursor-zoom-in"
                          >
                            <img
                              src={buildMediaWidthUrl(photoUrl, 320)}
                              alt=""
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="text-[10px] text-[#73847b] tabular-nums">
                    {new Date(rev.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <ProductImageZoomModal
        isOpen={Boolean(zoomState)}
        onClose={() => setZoomState(null)}
        images={zoomState?.images || []}
        initialIndex={zoomState?.index || 0}
        title={zoomState?.title}
        isFa={isFa}
      />
    </section>
  );
};
