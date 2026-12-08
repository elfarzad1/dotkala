import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Star,
  MessageSquare,
  X,
  Send,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Camera,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { useReviews } from '../contexts/ReviewsContext';
import { useAuthModal, useAuthSession } from '../contexts/AuthContext';
import { Language } from '../types';
import { showAppToast } from './common/Toast';
import { INPUT_LIMITS, sanitizeTypedInput, hasDisruptivePattern } from '../utils/inputSanitizer';
import { uploadImageToStorage } from '../utils/storageUploader';
import { buildMediaWidthUrl } from '../utils/responsiveImage';
import { computeReviewStats, filterProductReviews } from '../utils/reviewAnalytics';
import { ProductImageZoomModal } from './product/ProductImageZoomModal';

interface ProductReviewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productTitle: string;
  sellerId: string;
  sellerName?: string;
  language: Language;
}

const MAX_REVIEW_PHOTOS = 2;
const MAX_REVIEW_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function ProductReviewsModal({
  isOpen,
  onClose,
  productId,
  productTitle,
  sellerId,
  sellerName,
  language,
}: ProductReviewsModalProps) {
  const isFa = language === 'fa';
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const { getProductRating, addReview, deleteReview, loadProductReviews } = useReviews();

  const [newRating, setNewRating] = useState<number>(5);
  const [newComment, setNewComment] = useState<string>('');
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [selectedStar, setSelectedStar] = useState<number | null>(null);
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [zoomState, setZoomState] = useState<{ images: string[]; index: number; title: string } | null>(null);

  useEffect(() => {
    if (isOpen && productId) {
      loadProductReviews(productId);
    }
  }, [isOpen, productId, loadProductReviews]);

  const { reviews } = getProductRating(productId);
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

  if (!isOpen) return null;

  const handlePhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای ثبت نظر و بارگذاری تصویر محصول، ابتدا وارد حساب کاربری شوید.'
          : 'Please sign in to upload review photos.'
      );
      return;
    }

    const remainingSlots = MAX_REVIEW_PHOTOS - uploadedPhotos.length;
    if (remainingSlots <= 0) {
      setErrorMsg(
        isFa
          ? `حداکثر ${MAX_REVIEW_PHOTOS} تصویر برای هر نظر قابل ثبت است.`
          : `Maximum ${MAX_REVIEW_PHOTOS} photos allowed per review.`
      );
      return;
    }

    const selected = Array.from(files).slice(0, remainingSlots);
    setErrorMsg('');
    setUploadingPhoto(true);
    try {
      for (const file of selected) {
        if (!ALLOWED_MIME.has(file.type)) {
          throw new Error(
            isFa ? 'فقط فرمت‌های تصویری JPG، PNG و WebP مجاز هستند.' : 'Only JPG, PNG, and WebP images are allowed.'
          );
        }
        const uploadedUrl = await uploadImageToStorage(file, file.name, {
          category: 'review-attachment',
          maxBytes: MAX_REVIEW_PHOTO_BYTES,
          maxDimension: 1280,
          quality: 0.82,
        });
        setUploadedPhotos((prev) =>
          prev.includes(uploadedUrl) || prev.length >= MAX_REVIEW_PHOTOS
            ? prev
            : [...prev, uploadedUrl]
        );
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || (isFa ? 'خطا در آپلود تصویر دیدگاه.' : 'Failed to upload review photo.')
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('برای ثبت نظر و امتیازدهی، لطفاً وارد حساب کاربری خود شوید.');
      return;
    }
    if (user.isSuspended) {
      setErrorMsg(
        user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود شده است و امکان ثبت نظر ندارید. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود شده است و امکان ثبت نظر ندارید.'
          : 'Your account is suspended and cannot submit reviews.'
      );
      return;
    }

    if (!newComment.trim()) {
      setErrorMsg(isFa ? 'لطفاً متن نظر خود را وارد کنید.' : 'Please enter your review comment.');
      return;
    }
    if (hasDisruptivePattern(newComment)) {
      setErrorMsg(
        isFa
          ? 'کاراکترها یا الگوهای غیرمجاز در متن نظر وجود دارد.'
          : 'Invalid characters detected in review comment.'
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await addReview({
        productId,
        productTitle,
        sellerId,
        sellerName,
        rating: newRating,
        comment: sanitizeTypedInput(newComment, INPUT_LIMITS.review, { multiline: true }),
        photos: uploadedPhotos,
      });
      setNewComment('');
      setNewRating(5);
      setUploadedPhotos([]);
      setSuccessMsg(
        isFa
          ? 'دیدگاه و تصاویر شما ثبت شد و پس از تایید مدیریت در صفحه محصول نمایش داده می‌شوند.'
          : 'Your review and photos were saved and await admin approval.'
      );
      setTimeout(() => setSuccessMsg(''), 5500);
    } catch (err: any) {
      setErrorMsg(err.message || 'خطا در ثبت نظر');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    try {
      await deleteReview(reviewId);
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در حذف نظر' : 'Delete error',
        message: err.message,
      });
    }
  };

  const canDeleteReview = (revSellerId: string, revUserId?: string) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (revUserId && user.uid === revUserId) return true;
    if (user.role === 'seller' && (user.uid === sellerId || user.uid === revSellerId)) return true;
    return false;
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          dir={isFa ? 'rtl' : 'ltr'}
          className="npv-dialog relative w-full max-w-2xl bg-[#f7f6f2] border border-[#dce4db] rounded-3xl shadow-2xl overflow-hidden text-[#25332d] flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/80">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  {isFa ? 'نظرات و امتیاز خریداران' : 'Customer Reviews & Ratings'}
                </h3>
                <p className="text-xs text-slate-400 truncate max-w-sm mt-0.5">{productTitle}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Rating Summary + Distribution */}
          <div className="p-4 bg-slate-950/40 border-b border-slate-800/80 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 flex items-center gap-3">
              <div className="text-3xl font-black text-amber-400 tabular-nums">{stats.avgRating}</div>
              <div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        star <= Math.round(stats.avgRating)
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <div className="text-xs text-slate-400 mt-1 tabular-nums">
                  {isFa ? `بر اساس ${stats.total} نظر تاییدشده` : `Based on ${stats.total} reviews`}
                </div>
              </div>
            </div>

            <div className="sm:col-span-7 space-y-1">
              {stats.breakdown.map((row) => (
                <button
                  key={row.star}
                  type="button"
                  onClick={() => setSelectedStar((prev) => (prev === row.star ? null : row.star))}
                  className={`w-full flex items-center gap-2 rounded-md px-1.5 py-0.5 text-[11px] cursor-pointer ${
                    selectedStar === row.star ? 'bg-[#304b3d]/15 font-bold' : ''
                  }`}
                >
                  <span className="w-7 text-start font-bold tabular-nums">{row.star}★</span>
                  <div className="flex-1 h-1.5 rounded-full bg-[#dce4db] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                  <span className="w-8 text-end text-[#627569] tabular-nums">{row.count}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Body Content */}
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {/* Submit Form */}
            <form onSubmit={handleSubmit} className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-200">
                  {isFa ? 'امتیاز شما به این محصول:' : 'Your Rating:'}
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewRating(star)}
                      aria-label={isFa ? `امتیاز ${star} از ۵` : `${star} out of 5 stars`}
                      aria-pressed={star === newRating}
                      className="flex h-11 w-11 items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= newRating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-700 hover:text-amber-400/50'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <textarea
                  value={newComment}
                  maxLength={INPUT_LIMITS.review}
                  onChange={(e) =>
                    setNewComment(sanitizeTypedInput(e.target.value, INPUT_LIMITS.review, { multiline: true }))
                  }
                  placeholder={
                    isFa
                      ? 'تجربه خود را از کیفیت، بافت یا تست آنلاین این محصول بنویسید...'
                      : 'Share your experience with this product...'
                  }
                  rows={3}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 text-slate-100 placeholder-slate-500 resize-none"
                />
                <div className="flex justify-end text-[10px] font-mono text-slate-400 tabular-nums">
                  {newComment.length}/{INPUT_LIMITS.review}
                </div>
              </div>

              {/* Customer Photo Upload (Moderated, max 2 photos, max 2MB WebP) */}
              <div className="rounded-xl border border-[#dce4db] bg-white p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#25332d] flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-[#304b3d]" />
                      <span>
                        {isFa
                          ? `افزودن تصویر محصول (اختیاری، حداکثر ${MAX_REVIEW_PHOTOS} عکس)`
                          : `Add customer photos (optional, max ${MAX_REVIEW_PHOTOS})`}
                      </span>
                    </p>
                    <p className="text-[10px] text-[#64756d] mt-0.5">
                      {isFa
                        ? 'فشرده‌سازی خودکار به فرمت WebP (حداکثر ۲ مگابایت) · انتشار فقط پس از تایید ادمین'
                        : 'Auto-compressed WebP (max 2MB) · Shown only after Admin approval'}
                    </p>
                  </div>

                  {uploadedPhotos.length < MAX_REVIEW_PHOTOS && (
                    <label className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#dce4db] bg-[#edf2eb] px-3 py-1.5 text-xs font-bold text-[#304b3d] hover:bg-[#304b3d] hover:text-white transition-colors cursor-pointer">
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploadingPhoto
                          ? isFa
                            ? 'در حال فشرده‌سازی...'
                            : 'Uploading...'
                          : isFa
                          ? 'انتخاب تصویر'
                          : 'Choose Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={uploadingPhoto}
                        onChange={(e) => {
                          void handlePhotoFiles(e.target.files);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>

                {uploadedPhotos.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {uploadedPhotos.map((photoUrl, idx) => (
                      <div
                        key={`${photoUrl}-${idx}`}
                        className="relative h-16 w-16 rounded-xl overflow-hidden border border-[#dce4db]"
                      >
                        <img
                          src={buildMediaWidthUrl(photoUrl, 320)}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setUploadedPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={isFa ? 'حذف تصویر' : 'Remove photo'}
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting || uploadingPhoto}
                  className="flex min-h-11 items-center gap-2 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting
                    ? isFa
                      ? 'در حال ثبت...'
                      : 'Submitting...'
                    : isFa
                    ? 'ثبت نظر و امتیاز'
                    : 'Submit Review'}
                </button>
              </div>
            </form>

            {/* Filter Chips + Reviews List */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                  {isFa ? 'نظرات خریداران' : 'Reviews List'}
                </h4>

                {stats.total > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStar(null);
                        setWithPhotosOnly(false);
                        setCriticalOnly(false);
                        setVerifiedOnly(false);
                      }}
                      className={`min-h-8 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        !selectedStar && !withPhotosOnly && !criticalOnly && !verifiedOnly
                          ? 'border-[#304b3d] bg-[#304b3d] text-white'
                          : 'border-[#dce4db] bg-white text-[#4c5e56]'
                      }`}
                    >
                      {isFa ? 'همه' : 'All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerifiedOnly((v) => !v)}
                      className={`min-h-8 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        verifiedOnly
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-[#dce4db] bg-white text-[#4c5e56]'
                      }`}
                    >
                      {isFa ? `خریدار واقعی (${stats.verifiedCount})` : `Verified (${stats.verifiedCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWithPhotosOnly((v) => !v)}
                      className={`min-h-8 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        withPhotosOnly
                          ? 'border-[#304b3d] bg-[#304b3d] text-white'
                          : 'border-[#dce4db] bg-white text-[#4c5e56]'
                      }`}
                    >
                      {isFa ? `عکس‌دار (${stats.withPhotosCount})` : `Photos (${stats.withPhotosCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCriticalOnly((v) => !v)}
                      className={`min-h-8 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        criticalOnly
                          ? 'border-amber-700 bg-amber-700 text-white'
                          : 'border-[#dce4db] bg-white text-[#4c5e56]'
                      }`}
                    >
                      {isFa ? `انتقادی (${stats.criticalCount})` : `Critical (${stats.criticalCount})`}
                    </button>
                  </div>
                )}
              </div>

              {filteredReviews.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  {reviews.length === 0
                    ? isFa
                      ? 'هنوز نظری برای این محصول ثبت نشده است. اولین نفری باشید که نظر می‌دهید!'
                      : 'No reviews yet. Be the first to leave a review!'
                    : isFa
                    ? 'نظری با فیلتر انتخاب‌شده یافت نشد.'
                    : 'No reviews match this filter.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/80 space-y-2 relative group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-amber-400 border border-slate-700 shrink-0">
                            {rev.userName ? rev.userName[0].toUpperCase() : 'U'}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-[#25332d]">{rev.userName}</span>
                              {rev.isVerifiedBuyer && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                  <ShieldCheck className="w-3 h-3" />
                                  {isFa ? 'خریدار واقعی' : 'Verified Buyer'}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-500 block">
                              {new Date(rev.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= rev.rating
                                    ? 'text-amber-400 fill-amber-400'
                                    : 'text-[#dce4db]'
                                }`}
                              />
                            ))}
                          </div>

                          {canDeleteReview(rev.sellerId, rev.userId) && (
                            <button
                              type="button"
                              onClick={() => handleDelete(rev.id)}
                              aria-label={isFa ? 'حذف این نظر' : 'Delete review'}
                              className="flex h-10 w-10 items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title={isFa ? 'حذف این نظر' : 'Delete review'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-[#3b4d43] leading-relaxed pr-9">{rev.comment}</p>

                      {Array.isArray(rev.photos) && rev.photos.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pr-9 pt-1">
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
                                    : `Photo by ${rev.userName}`,
                                })
                              }
                              className="h-14 w-14 overflow-hidden rounded-lg border border-[#dce4db] bg-white cursor-zoom-in"
                            >
                              <img
                                src={buildMediaWidthUrl(photoUrl, 320)}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>

        <ProductImageZoomModal
          isOpen={Boolean(zoomState)}
          onClose={() => setZoomState(null)}
          images={zoomState?.images || []}
          initialIndex={zoomState?.index || 0}
          title={zoomState?.title}
          isFa={isFa}
        />
      </div>
    </AnimatePresence>
  );
}
