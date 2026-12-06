import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, MessageSquare, X, Send, ShieldCheck, Trash2, CheckCircle2, UserCheck, AlertCircle } from 'lucide-react';
import { useReviews } from '../contexts/ReviewsContext';
import { useAuthModal, useAuthSession } from '../contexts/AuthContext';
import { Language } from '../types';
import { showAppToast } from './common/Toast';

interface ProductReviewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productTitle: string;
  sellerId: string;
  sellerName?: string;
  language: Language;
}

export default function ProductReviewsModal({
  isOpen,
  onClose,
  productId,
  productTitle,
  sellerId,
  sellerName,
  language
}: ProductReviewsModalProps) {
  const isFa = language === 'fa';
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const { getProductRating, addReview, deleteReview, loadProductReviews } = useReviews();

  const [newRating, setNewRating] = useState<number>(5);
  const [newComment, setNewComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen && productId) {
      loadProductReviews(productId);
    }
  }, [isOpen, productId, loadProductReviews]);

  if (!isOpen) return null;

  const { avgRating, reviewCount, reviews } = getProductRating(productId);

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

    setSubmitting(true);
    setErrorMsg('');
    try {
      await addReview({
        productId,
        productTitle,
        sellerId,
        sellerName,
        rating: newRating,
        comment: newComment,
      });
      setNewComment('');
      setNewRating(5);
      setSuccessMsg(
        isFa
          ? 'نظر شما ثبت شد و پس از تایید مدیریت در صفحه محصول منتشر می‌شود (وضعیت در بخش «نظرات من» قابل پیگیری است).'
          : 'Your review was saved and awaits admin approval.'
      );
      setTimeout(() => setSuccessMsg(''), 5000);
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
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Rating Summary Bar */}
          <div className="p-4 bg-slate-950/40 border-b border-slate-800/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="text-3xl font-black text-amber-400">{avgRating}</div>
              <div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        star <= Math.round(avgRating)
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  {isFa ? `بر اساس ${reviewCount} نظر ثبت‌شده` : `Based on ${reviewCount} reviews`}
                </div>
              </div>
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
                      className="flex h-11 w-11 items-center justify-center hover:scale-110 transition-transform"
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

              <div>
                <textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder={isFa ? 'تجربه خود را از کیفیت، بافت یا تست آنلاین این محصول بنویسید...' : 'Share your experience with this product...'}
                  rows={3}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl focus:outline-none focus:border-amber-500/50 text-slate-100 placeholder-slate-500 resize-none"
                />
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 text-xs text-rose-400 bg-rose-500/10 p-2.5 rounded-lg border border-rose-500/20">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/20">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-11 items-center gap-2 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-white font-bold text-xs transition-colors disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? (isFa ? 'در حال ثبت...' : 'Submitting...') : (isFa ? 'ثبت نظر و امتیاز' : 'Submit Review')}
                </button>
              </div>
            </form>

            {/* Reviews List */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-300 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-amber-400" />
                {isFa ? 'نظرات خریداران' : 'Reviews List'}
              </h4>

              {reviews.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  {isFa ? 'هنوز نظری برای این محصول ثبت نشده است. اولین نفری باشید که نظر می‌دهید!' : 'No reviews yet. Be the first to leave a review!'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/80 space-y-2 relative group"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-amber-400 border border-slate-700">
                            {rev.userName ? rev.userName[0].toUpperCase() : 'U'}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-200">{rev.userName}</span>
                            <span className="text-[10px] text-slate-500 block">
                              {new Date(rev.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= rev.rating
                                    ? 'text-amber-400 fill-amber-400'
                                    : 'text-slate-800'
                                }`}
                              />
                            ))}
                          </div>

                          {canDeleteReview(rev.sellerId, rev.userId) && (
                            <button
                              onClick={() => handleDelete(rev.id)}
                              className="p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded transition-colors"
                              title={isFa ? 'حذف این نظر' : 'Delete review'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed pr-9">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
