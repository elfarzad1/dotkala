import React, { useState, useEffect } from 'react';
import {
  Bot,
  Trash2,
  UserX,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Filter,
  ShieldAlert,
  Search,
  Check,
  XCircle,
  Clock,
  Star,
  Camera,
  ShieldCheck,
  ImageOff,
} from 'lucide-react';
import { useReviews } from '../contexts/ReviewsContext';
import { useAuth } from '../contexts/AuthContext';
import { Language } from '../types';
import { showAppToast, requestAppConfirm } from './common/Toast';
import { buildMediaWidthUrl } from '../utils/responsiveImage';
import { ProductImageZoomModal } from './product/ProductImageZoomModal';

interface ReviewManagementPanelProps {
  language: Language;
}

export default function ReviewManagementPanel({ language }: ReviewManagementPanelProps) {
  const isFa = language === 'fa';
  const { user, allProducts, updateUserProfileAdmin } = useAuth();
  const {
    reviews,
    loadAllReviews,
    updateReviewStatus,
    deleteReview,
    deleteOldReviews,
    runAiModeration,
    deleteFlaggedReviews,
  } = useReviews();

  useEffect(() => {
    loadAllReviews(false, true);
  }, [loadAllReviews]);

  const [loadingAi, setLoadingAi] = useState<boolean>(false);
  const [aiReport, setAiReport] = useState<string>('');
  const [filterSellerOnly, setFilterSellerOnly] = useState<boolean>(user?.role === 'seller');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [zoomState, setZoomState] = useState<{ images: string[]; index: number; title: string } | null>(null);

  const isAdmin = user?.role === 'admin';
  const isSeller = user?.role === 'seller';

  const sellerProductIds = new Set(allProducts.filter((p) => p.sellerId === user?.uid).map((p) => p.id));

  const roleFilteredReviews = reviews.filter((r) => {
    if (isSeller && !isAdmin) {
      if (!sellerProductIds.has(r.productId) && r.sellerId !== user?.uid) {
        return false;
      }
    } else if (isAdmin && filterSellerOnly) {
      if (!sellerProductIds.has(r.productId) && r.sellerId !== user?.uid) {
        return false;
      }
    }
    return true;
  });

  const statusCounts = {
    all: roleFilteredReviews.length,
    pending: roleFilteredReviews.filter((r) => (r.moderationStatus || 'approved') === 'pending').length,
    approved: roleFilteredReviews.filter((r) => (r.moderationStatus || 'approved') === 'approved').length,
    rejected: roleFilteredReviews.filter((r) => (r.moderationStatus || 'approved') === 'rejected').length,
  };

  const displayedReviews = roleFilteredReviews.filter((r) => {
    const revStatus = r.moderationStatus || 'approved';
    if (statusFilter !== 'all' && revStatus !== statusFilter) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        r.comment.toLowerCase().includes(q) ||
        r.userName.toLowerCase().includes(q) ||
        (r.userEmail || '').toLowerCase().includes(q) ||
        r.productTitle.toLowerCase().includes(q)
      );
    }

    return true;
  });

  const handleChangeStatus = async (
    reviewId: string,
    status: 'pending' | 'approved' | 'rejected',
    options?: { stripPhotos?: boolean }
  ) => {
    if (!isAdmin || updatingStatusId) return;
    setUpdatingStatusId(reviewId);
    try {
      await updateReviewStatus(reviewId, status, options);
      showAppToast({
        type: 'success',
        title: options?.stripPhotos
          ? isFa
            ? 'تصاویر حذف و نظر بدون عکس منتشر شد'
            : 'Photos removed and review approved'
          : status === 'approved'
          ? isFa
            ? 'نظر تایید و منتشر شد'
            : 'Review approved and published'
          : status === 'rejected'
          ? isFa
            ? 'نظر عدم تایید شد و منتشر نمی‌شود'
            : 'Review rejected'
          : isFa
          ? 'وضعیت نظر به در انتظار تایید تغییر یافت'
          : 'Review moved to pending',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در تغییر وضعیت نظر' : 'Status update failed',
        message: err.message,
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleRunAiAudit = async () => {
    setLoadingAi(true);
    setAiReport('');
    try {
      const res = await runAiModeration();
      setAiReport(res.summaryFa);
      showAppToast({
        type: 'success',
        title: isFa ? 'پالایش هوشمند نظرات انجام شد' : 'AI review audit completed',
        message: res.summaryFa,
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در اجرای پالایش هوشمند' : 'AI moderation error',
        message: err.message || (isFa ? 'لطفاً دوباره تلاش کنید.' : 'Please try again.'),
      });
    } finally {
      setLoadingAi(false);
    }
  };

  const handleDeleteFlagged = async () => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'پاکسازی نظرات متخلف' : 'Purge Flagged Reviews',
      message: isFa
        ? 'آیا از حذف تمامی نظرات متخلف و شناسایی‌شده توسط هوش مصنوعی اطمینان دارید؟'
        : 'Are you sure you want to delete all AI-flagged reviews?',
      confirmLabel: isFa ? 'حذف نظرات متخلف' : 'Delete Flagged',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;

    try {
      const count = await deleteFlaggedReviews();
      showAppToast({
        type: 'success',
        title: isFa
          ? `تعداد ${count} نظر متخلف با موفقیت پاکسازی شد.`
          : `Deleted ${count} flagged reviews.`,
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در پاکسازی گروهی' : 'Bulk purge failed',
        message: err.message,
      });
    }
  };

  const handleDeleteOld = async () => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف نظرات قدیمی' : 'Delete Old Reviews',
      message: isFa
        ? 'آیا از حذف نظرات قدیمی‌تر از ۶ ماه اطمینان دارید؟'
        : 'Are you sure you want to purge reviews older than 6 months?',
      confirmLabel: isFa ? 'حذف نظرات قدیمی' : 'Delete Old',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;

    try {
      const { deletedCount } = await deleteOldReviews(6);
      showAppToast({
        type: 'success',
        title: isFa
          ? `تعداد ${deletedCount} نظر قدیمی‌تر از ۶ ماه پاکسازی شد.`
          : `Deleted ${deletedCount} reviews older than 6 months.`,
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در پاکسازی نظرات قدیمی' : 'Failed to purge old reviews',
        message: err.message,
      });
    }
  };

  const handleBlockUser = async (targetUid: string, targetName: string) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'مسدودسازی حساب کاربر' : 'Suspend User Account',
      message: isFa
        ? `آیا از مسدودسازی حساب کاربری «${targetName}» اطمینان دارید؟`
        : `Are you sure you want to suspend account "${targetName}"?`,
      confirmLabel: isFa ? 'مسدودسازی' : 'Suspend',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;

    try {
      await updateUserProfileAdmin(targetUid, { isSuspended: true });
      showAppToast({
        type: 'success',
        title: isFa
          ? `حساب کاربری «${targetName}» با موفقیت مسدود شد.`
          : `Account "${targetName}" suspended.`,
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در مسدودسازی کاربر' : 'Failed to suspend user',
        message: err.message,
      });
    }
  };

  const handleDeleteSingle = async (reviewId: string) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف نظر' : 'Delete Review',
      message: isFa ? 'آیا از حذف این نظر اطمینان دارید؟' : 'Are you sure you want to delete this review?',
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;

    try {
      await deleteReview(reviewId);
      showAppToast({
        type: 'success',
        title: isFa ? 'نظر با موفقیت حذف شد.' : 'Review deleted.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در حذف نظر' : 'Failed to delete review',
        message: err.message,
      });
    }
  };

  const flaggedCount = reviews.filter((r) => r.isFlaggedByAI).length;

  return (
    <div className="space-y-5" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Toolbar & Moderation Controls */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#edf2eb] border border-[#dce4db] text-[#304b3d]">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-[#25332d]">
                  {isAdmin
                    ? isFa
                      ? 'مدیریت و پالایش نظرات خریداران'
                      : 'Reviews Moderation Hub'
                    : isFa
                    ? 'نظرات مشتریان درباره محصولات غرفه من'
                    : 'Customer Reviews on My Store Products'}
                </h3>
                <span className="text-xs text-[#64756d] tabular-nums">
                  · {isFa ? `${displayedReviews.length} نظر` : `${displayedReviews.length} reviews`}
                </span>
              </div>
              <p className="text-xs text-[#64756d] mt-0.5">
                {isAdmin
                  ? isFa
                    ? 'نظارت بر تمام دیدگاه‌ها، پالایش هوشمند محتوا و مدیریت کاربران متخلف'
                    : 'Moderate customer reviews, run AI checks, and manage retention'
                  : isFa
                  ? 'مشاهده و حذف دیدگاه‌های ثبت‌شده روی محصولات غرفه شما'
                  : 'View and manage customer reviews posted on your products'}
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRunAiAudit}
                disabled={loadingAi}
                className="min-h-10 inline-flex items-center gap-2 rounded-xl bg-[#304b3d] px-4 py-2 text-xs font-bold text-white hover:bg-[#24392e] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Bot className={`w-4 h-4 ${loadingAi ? 'animate-spin' : ''}`} />
                <span>
                  {loadingAi
                    ? isFa
                      ? 'در حال پالایش...'
                      : 'Auditing...'
                    : isFa
                    ? 'پالایش هوشمند نظرات'
                    : 'AI Review Audit'}
                </span>
              </button>

              {flaggedCount > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteFlagged}
                  className="min-h-10 inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>{isFa ? `حذف ${flaggedCount} نظر متخلف` : `Purge ${flaggedCount} Flagged`}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDeleteOld}
                className="min-h-10 inline-flex items-center gap-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2 text-xs font-bold text-[#25332d] hover:bg-[#edf2eb] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Calendar className="w-4 h-4 text-[#526e5c]" />
                <span>{isFa ? 'پاکسازی > ۶ ماه' : 'Purge > 6 Months'}</span>
              </button>
            </div>
          )}
        </div>

        {aiReport && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#bdd1c3] bg-[#edf5ef] p-3.5 text-xs text-[#25332d]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#285e3c] mt-0.5" />
            <span className="leading-relaxed">{aiReport}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#eceee9]">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'all', label: isFa ? 'همه' : 'All', count: statusCounts.all },
              { id: 'pending', label: isFa ? 'در انتظار تایید' : 'Pending', count: statusCounts.pending },
              { id: 'approved', label: isFa ? 'تایید شده' : 'Approved', count: statusCounts.approved },
              { id: 'rejected', label: isFa ? 'تایید نشده' : 'Rejected', count: statusCounts.rejected },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                  statusFilter === tab.id
                    ? 'border-[#304b3d] bg-[#304b3d] text-white'
                    : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56] hover:text-[#25332d]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                    statusFilter === tab.id
                      ? 'bg-white/20 text-white'
                      : tab.id === 'pending' && tab.count > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-[#e6ece5] text-[#4c5e56]'
                  }`}
                >
                  {tab.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFa ? 'جستجو در نام کاربر، متن نظر یا محصول...' : 'Search author, comment, or product...'}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 py-2 text-xs text-[#25332d] placeholder:text-[#84958c] focus:outline-none focus:border-[#304b3d]"
              />
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setFilterSellerOnly(!filterSellerOnly)}
                aria-pressed={filterSellerOnly}
                className={`min-h-10 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  filterSellerOnly
                    ? 'border-[#304b3d] bg-[#304b3d] text-white'
                    : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56] hover:text-[#25332d]'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>{isFa ? 'فقط نظرات محصولات خودم' : 'Only My Products'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Reviews List */}
      <div className="space-y-3">
        {displayedReviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#dce4db] bg-white py-12 text-center text-xs text-[#64756d]">
            {isFa ? 'هیچ نظری با این مشخصات یافت نشد.' : 'No reviews match your filter.'}
          </div>
        ) : (
          displayedReviews.map((rev) => {
            const revStatus = rev.moderationStatus || 'approved';
            const isUpdating = updatingStatusId === rev.id;
            return (
              <div
                key={rev.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  rev.isFlaggedByAI
                    ? 'border-rose-300 bg-rose-50/60 text-[#25332d]'
                    : revStatus === 'pending'
                    ? 'border-amber-200 bg-amber-50/35 text-[#25332d]'
                    : 'border-[#dce4db] bg-white text-[#25332d]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#eceee9]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#dce4db] bg-[#edf2eb] text-xs font-black text-[#304b3d]">
                      {rev.userName ? rev.userName[0].toUpperCase() : 'U'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#25332d]">{rev.userName}</span>
                        {rev.isVerifiedBuyer && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <ShieldCheck className="w-3 h-3" />
                            {isFa ? 'خریدار واقعی' : 'Verified Buyer'}
                          </span>
                        )}
                        {rev.userEmail && (
                          <span className="text-[11px] text-[#64756d] font-mono">· {rev.userEmail}</span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            revStatus === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : revStatus === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {revStatus === 'approved' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : revStatus === 'rejected' ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>
                            {revStatus === 'approved'
                              ? isFa
                                ? 'تایید شده'
                                : 'Approved'
                              : revStatus === 'rejected'
                              ? isFa
                                ? 'تایید نشده'
                                : 'Rejected'
                              : isFa
                              ? 'در انتظار تایید'
                              : 'Pending'}
                          </span>
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64756d]">
                        <span className="font-bold text-[#304b3d]">
                          {isFa ? `محصول: ${rev.productTitle}` : `Product: ${rev.productTitle}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {isFa ? `فروشگاه: ${rev.sellerName || 'dotVisionX'}` : `Store: ${rev.sellerName || 'dotVisionX'}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold tabular-nums">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {rev.rating.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#73847b] tabular-nums">
                      {new Date(rev.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isAdmin && revStatus !== 'approved' && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleChangeStatus(rev.id, 'approved')}
                          className="min-h-9 inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isFa ? 'تایید انتشار' : 'Approve'}</span>
                        </button>
                      )}

                      {isAdmin && revStatus !== 'rejected' && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleChangeStatus(rev.id, 'rejected')}
                          className="min-h-9 inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-600 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{isFa ? 'عدم تایید' : 'Reject'}</span>
                        </button>
                      )}

                      {isAdmin && Array.isArray(rev.photos) && rev.photos.length > 0 && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleChangeStatus(rev.id, 'approved', { stripPhotos: true })}
                          className="min-h-9 inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-600 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                          title={isFa ? 'حذف تصاویر پیوست‌شده و انتشار متن نظر' : 'Strip photos & approve comment'}
                        >
                          <ImageOff className="w-3.5 h-3.5" />
                          <span>{isFa ? 'تایید بدون تصویر' : 'Strip Photos'}</span>
                        </button>
                      )}

                      {isAdmin && rev.userId && (
                        <button
                          type="button"
                          onClick={() => handleBlockUser(rev.userId, rev.userName)}
                          className="min-h-9 inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                          title={isFa ? 'مسدودسازی حساب کاربر' : 'Block user account'}
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{isFa ? 'مسدودسازی' : 'Suspend'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteSingle(rev.id)}
                        className="min-h-9 inline-flex items-center justify-center rounded-lg border border-[#dce4db] bg-[#f7f6f2] p-2 text-[#64756d] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                        title={isFa ? 'حذف این نظر' : 'Delete review'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-3 space-y-2.5">
                  {rev.isFlaggedByAI && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-100/70 px-3 py-2 text-[11px] font-bold text-rose-800">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>
                        {isFa
                          ? `هشدار پالایش هوشمند: ${rev.aiModerationReason || 'محتوای نامناسب'}`
                          : `AI Flagged: ${rev.aiModerationReason || 'Inappropriate content'}`}
                      </span>
                    </div>
                  )}

                  <p className="text-xs text-[#25332d] leading-relaxed">{rev.comment}</p>

                  {Array.isArray(rev.photos) && rev.photos.length > 0 && (
                    <div className="rounded-xl border border-[#dce4db] bg-[#fafbf8] p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#304b3d]">
                        <Camera className="w-3.5 h-3.5" />
                        <span>
                          {isFa
                            ? `تصاویر پیوست‌شده مشتری (${rev.photos.length.toLocaleString('fa-IR')})`
                            : `Customer Attached Photos (${rev.photos.length})`}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {rev.photos.map((photoUrl, pIdx) => (
                          <button
                            key={`${photoUrl}-${pIdx}`}
                            type="button"
                            onClick={() =>
                              setZoomState({
                                images: rev.photos || [],
                                index: pIdx,
                                title: isFa
                                  ? `بازبینی تصویر ${rev.userName} — ${rev.productTitle}`
                                  : `Inspect photo from ${rev.userName}`,
                              })
                            }
                            className="h-20 w-20 overflow-hidden rounded-xl border border-[#dce4db] bg-white cursor-zoom-in"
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
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <ProductImageZoomModal
        isOpen={Boolean(zoomState)}
        onClose={() => setZoomState(null)}
        images={zoomState?.images || []}
        initialIndex={zoomState?.index || 0}
        title={zoomState?.title}
        isFa={isFa}
      />
    </div>
  );
}
