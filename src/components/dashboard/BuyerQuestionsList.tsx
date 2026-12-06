import React, { useEffect, useState, useCallback } from 'react';
import { HelpCircle, Clock, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ProductItem, ProductQuestion } from '../../types/database';
import { localAuthMode } from '../../lib/localAuth';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast, requestAppConfirm } from '../common/Toast';

interface BuyerQuestionsListProps {
  language: 'fa' | 'en';
  onOpenProduct?: (product: ProductItem) => void;
}

export default function BuyerQuestionsList({ language, onOpenProduct }: BuyerQuestionsListProps) {
  const isFa = language === 'fa';
  const { user, allProducts } = useAuth();
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMyQuestions = useCallback(async () => {
    if (!user) {
      setQuestions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-questions/my');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setQuestions(Array.isArray(data.questions) ? data.questions : []);
      } else {
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const mine = (Array.isArray(all) ? all : []).filter((q) => q.userId === user.uid);
        setQuestions(mine);
      }
    } catch {
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMyQuestions();
  }, [loadMyQuestions]);

  const handleDelete = async (id: string) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف پرسش' : 'Delete Question',
      message: isFa ? 'آیا از حذف این پرسش اطمینان دارید؟' : 'Delete this question?',
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed');
      } else {
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const next = (Array.isArray(all) ? all : []).filter((q) => q.id !== id);
        await secureSetItem('npv_product_questions', next, 'persistent');
      }
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      showAppToast({ type: 'success', title: isFa ? 'پرسش شما حذف شد.' : 'Question deleted.' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'حذف پرسش ناموفق بود.' : 'Delete failed.' });
    }
  };

  if (!user) return null;

  return (
    <div className="pt-6 border-t border-[#dce4db] space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-black flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#304b3d]" />
          <span>{isFa ? 'پرسش‌های ثبت‌شده من' : 'My Submitted Questions'}</span>
        </h3>
        <p className="text-xs text-[#64756d]">
          {isFa
            ? 'مشاهده وضعیت تایید ادمین و پاسخ فروشنده یا پشتیبانی به پرسش‌های شما.'
            : 'Track approval status and official replies on your submitted product questions.'}
        </p>
      </div>

      {loading ? (
        <p className="text-xs text-[#64756d]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</p>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dce4db] bg-white py-8 text-center text-xs text-[#64756d]">
          {isFa ? 'شما هنوز پرسشی برای محصولات ثبت نکرده‌اید.' : 'You have not asked any product questions yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => {
            const st = q.moderationStatus || 'pending';
            const matchedProd = allProducts.find((p) => p.id === q.productId);
            return (
              <div key={q.id} className="rounded-2xl border border-[#dce4db] bg-white p-4 space-y-2.5 text-[#25332d]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => matchedProd && onOpenProduct?.(matchedProd)}
                      className={`text-start text-sm font-black text-[#25332d] truncate block max-w-full ${
                        matchedProd ? 'hover:text-[#304b3d] hover:underline cursor-pointer' : ''
                      }`}
                    >
                      {q.productTitle || matchedProd?.titleFa || (isFa ? 'محصول' : 'Product')}
                    </button>
                    <span className="text-[11px] text-[#64756d] tabular-nums">
                      {new Date(q.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        st === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : st === 'rejected'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {st === 'approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : st === 'rejected' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {st === 'approved'
                          ? isFa
                            ? 'تایید و منتشر شده'
                            : 'Approved'
                          : st === 'rejected'
                          ? isFa
                            ? 'تایید نشده'
                            : 'Rejected'
                          : isFa
                          ? 'در انتظار تایید مدیریت'
                          : 'Pending Approval'}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => void handleDelete(q.id)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isFa ? 'حذف' : 'Delete'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-[#3b4d44] leading-relaxed bg-[#f8faf7] rounded-xl p-3 border border-[#e8eee6]">
                  {q.question}
                </p>

                {q.answer && (
                  <div className="rounded-xl border border-[#dce4db] bg-[#edf5ef]/75 p-3 text-xs space-y-1">
                    <div className="font-black text-[#304b3d] text-[11px]">
                      {q.answeredByRole === 'admin'
                        ? isFa
                          ? 'پاسخ پشتیبانی رسمی'
                          : 'Official Support'
                        : isFa
                        ? `پاسخ فروشنده (${q.answeredByName || ''})`
                        : `Seller (${q.answeredByName || ''})`}
                    </div>
                    <p className="text-[#25332d] leading-relaxed">{q.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
