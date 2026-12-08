import React, { useEffect, useState, useCallback } from 'react';
import { HelpCircle, MessageCircle, Send, ShieldCheck, Trash2, Store, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuthModal, useAuthSession, useCatalog } from '../contexts/AuthContext';
import { ProductQuestion } from '../types/database';
import { localAuthMode } from '../lib/localAuth';
import { secureGetItem, secureSetItem } from '../utils/secureStorage';
import { showAppToast, requestAppConfirm } from './common/Toast';
import { INPUT_LIMITS, sanitizeTypedInput, hasDisruptivePattern } from '../utils/inputSanitizer';

interface ProductQASectionProps {
  productId: string;
  sellerId?: string | null;
  language: 'fa' | 'en';
}

export default function ProductQASection({ productId, sellerId, language }: ProductQASectionProps) {
  const isFa = language === 'fa';
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const { allProducts } = useCatalog();
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [newQuestion, setNewQuestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState('');
  const [submitError, setSubmitError] = useState('');

  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState('');
  const [savingAnswer, setSavingAnswer] = useState(false);

  const canAnswer =
    user?.role === 'admin' || (user?.role === 'seller' && Boolean(sellerId) && user.uid === sellerId);

  const loadQuestions = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-questions/product/${encodeURIComponent(productId)}`);
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        // Server returns strictly approved questions; double-filter defensively on client
        const list = (Array.isArray(data.questions) ? data.questions : []).filter(
          (q: ProductQuestion) => q.moderationStatus === 'approved'
        );
        setQuestions(list);
      } else {
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        // Strict publication policy matching product reviews:
        // Never display pending or rejected questions under the product post until Admin approves.
        const list = (Array.isArray(all) ? all : []).filter(
          (q) => q.productId === productId && q.moderationStatus === 'approved'
        );
        setQuestions(list);
      }
    } catch {
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitNotice('');

    if (!user) {
      openAuthModal?.(isFa ? 'برای ثبت پرسش، لطفاً وارد حساب کاربری خود شوید.' : 'Sign in to ask a question.');
      return;
    }

    if (user.isSuspended) {
      const suspendedText = user.banReason?.trim()
        ? isFa
          ? `حساب کاربری شما مسدود شده است و امکان ثبت پرسش ندارید. دلیل: ${user.banReason.trim()}`
          : `Account suspended: ${user.banReason.trim()}`
        : isFa
        ? 'حساب کاربری شما مسدود شده است و امکان ثبت پرسش ندارید.'
        : 'Your account is suspended and cannot submit questions.';
      setSubmitError(suspendedText);
      return;
    }

    const text = sanitizeTypedInput(newQuestion, INPUT_LIMITS.question).trim();
    if (hasDisruptivePattern(newQuestion)) {
      setSubmitError(isFa ? 'کاراکترها یا الگوهای غیرمجاز در متن پرسش وجود دارد.' : 'Invalid characters in question.');
      return;
    }
    if (text.length < 4) {
      setSubmitError(
        isFa ? 'لطفاً پرسش خود را با حداقل ۴ کاراکتر وارد کنید.' : 'Enter at least 4 characters.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId, question: text }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed');
      } else {
        const matchedProd = allProducts.find((p) => p.id === productId);
        const created: ProductQuestion = {
          id: `qa-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          productId,
          productTitle: matchedProd?.titleFa || matchedProd?.nameFa || '',
          productImageUrl: matchedProd?.imageUrl || null,
          sellerId: matchedProd?.sellerId || sellerId || null,
          userId: user.uid,
          userName: user.displayName || user.email,
          userEmail: user.email || null,
          question: text,
          moderationStatus: 'pending',
          createdAt: Date.now(),
        };
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const next = [created, ...(Array.isArray(all) ? all : [])];
        await secureSetItem('npv_product_questions', next, 'persistent');
      }

      setNewQuestion('');
      window.dispatchEvent(new Event('npv-questions-updated'));
      const pendingNotice = isFa
        ? 'پرسش شما ثبت شد و پس از تایید مدیریت در زیر محصول منتشر می‌شود (وضعیت در حساب کاربری قابل پیگیری است).'
        : 'Your question was submitted and will appear publicly after Admin approval.';
      setSubmitNotice(pendingNotice);
      showAppToast({
        type: 'success',
        title: isFa ? 'پرسش شما ثبت شد (در انتظار تایید مدیریت)' : 'Question submitted for review',
        message: isFa
          ? 'پس از تایید ادمین، پرسش شما زیر کالا نمایش داده خواهد شد.'
          : 'It will appear publicly once approved by Admin.',
      });
    } catch (err: any) {
      const msg = err?.message || (isFa ? 'خطا در ثبت پرسش' : 'Could not post question');
      setSubmitError(msg);
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ثبت پرسش' : 'Could not post question',
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAnswer = async (id: string) => {
    if (hasDisruptivePattern(answerDraft)) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'کاراکترهای غیرمجاز در پاسخ' : 'Invalid characters in answer',
      });
      return;
    }
    const trimmed = sanitizeTypedInput(answerDraft, INPUT_LIMITS.answer, { multiline: true }).trim();
    if (trimmed.length < 2 || !user) return;
    setSavingAnswer(true);
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-questions/${encodeURIComponent(id)}/answer`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer: trimmed }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed');
        setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...data.question } : q)));
      } else {
        const patch: Partial<ProductQuestion> = {
          answer: trimmed,
          answeredById: user.uid,
          answeredByName: user.displayName || user.email,
          answeredByRole: user.role,
          answeredAt: Date.now(),
          ...(user.role === 'admin' ? { moderationStatus: 'approved' as const } : {}),
        };
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const next = (Array.isArray(all) ? all : []).map((q) => (q.id === id ? { ...q, ...patch } : q));
        await secureSetItem('npv_product_questions', next, 'persistent');
        setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
      }
      setAnsweringId(null);
      setAnswerDraft('');
      showAppToast({ type: 'success', title: isFa ? 'پاسخ ثبت شد' : 'Answer posted' });
    } catch (err: any) {
      showAppToast({ type: 'error', title: isFa ? 'ثبت پاسخ ناموفق بود' : 'Failed', message: err?.message || '' });
    } finally {
      setSavingAnswer(false);
    }
  };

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
      showAppToast({ type: 'success', title: isFa ? 'پرسش حذف شد' : 'Question deleted' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'حذف ناموفق بود' : 'Delete failed' });
    }
  };

  return (
    <section className="mt-12 border-t border-[#e3e9e1] pt-8" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-[#1e2a24] flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#304b3d]" />
            <span>{isFa ? 'پرسش و پاسخ خریداران' : 'Buyer Q&A'}</span>
          </h2>
          <p className="mt-1 text-xs text-[#78877e] tabular-nums">
            {questions.length > 0
              ? isFa
                ? `${questions.length.toLocaleString('fa-IR')} پرسش تاییدشده درباره این کالا`
                : `${questions.length} approved question(s) about this product`
              : isFa
              ? 'اولین نفری باشید که درباره جنس، ابعاد یا نحوه نگهداری این محصول سوال می‌پرسد.'
              : 'Be the first to ask about material, sizing, or care.'}
          </p>
        </div>
      </div>

      {/* Ask Form */}
      <div className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-4 sm:p-5 space-y-3">
        {user ? (
          <form onSubmit={handleAsk} className="space-y-3">
            <label className="block text-xs font-bold text-[#304b3d]">
              {isFa
                ? 'پرسش خود را درباره این محصول مطرح کنید (پس از تایید مدیریت منتشر می‌شود):'
                : 'Ask a public question about this product (published after Admin review):'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={INPUT_LIMITS.question}
                value={newQuestion}
                onChange={(e) => {
                  setNewQuestion(sanitizeTypedInput(e.target.value, INPUT_LIMITS.question));
                  if (submitError) setSubmitError('');
                }}
                placeholder={
                  isFa
                    ? 'مثلاً: آیا این طرح قابل شستشو است یا ابعاد سفارشی دارد؟'
                    : 'e.g. Is this washable or available in custom size?'
                }
                className="flex-1 min-h-11 rounded-xl border border-[#dce4db] bg-[#f8faf7] px-3.5 py-2 text-xs text-[#25332d] outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
              />
              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#304b3d] px-5 py-2 text-xs font-bold text-white hover:bg-[#24392e] disabled:opacity-50 transition cursor-pointer shrink-0"
              >
                <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                <span>{submitting ? (isFa ? 'در حال ثبت...' : 'Posting...') : isFa ? 'ثبت پرسش' : 'Post Question'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#64756d]">
              {isFa
                ? 'برای ثبت پرسش عمومی و دریافت پاسخ از فروشنده، وارد حساب کاربری خود شوید.'
                : 'Sign in to ask a public question to the seller.'}
            </p>
            <button
              type="button"
              onClick={() => openAuthModal?.()}
              className="min-h-10 rounded-xl border border-[#304b3d] bg-[#f8faf7] px-4 py-2 text-xs font-bold text-[#304b3d] hover:bg-[#edf2eb] transition cursor-pointer"
            >
              {isFa ? 'ورود و ثبت پرسش' : 'Sign In to Ask'}
            </button>
          </div>
        )}

        {submitNotice && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 mt-0.5" />
            <span className="leading-relaxed">{submitNotice}</span>
          </div>
        )}

        {submitError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <span className="leading-relaxed">{submitError}</span>
          </div>
        )}
      </div>

      {/* Approved Public Questions List */}
      <div className="mt-5 space-y-3">
        {loading ? (
          <p className="text-xs text-[#78877e]">{isFa ? 'در حال بارگذاری پرسش‌ها...' : 'Loading Q&A...'}</p>
        ) : (
          questions.map((q) => {
            const canDelete =
              user && (user.role === 'admin' || q.userId === user.uid || canAnswer);
            return (
              <article key={q.id} className="rounded-2xl border border-[#e3e9e1] bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#edf2eb] text-[#304b3d] mt-0.5">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-bold text-[#1e2a24] leading-relaxed">{q.question}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#78877e] tabular-nums">
                        <span>{q.userName}</span>
                        <span>·</span>
                        <span>{new Date(q.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canAnswer && (
                      <button
                        type="button"
                        onClick={() => {
                          setAnsweringId(answeringId === q.id ? null : q.id);
                          setAnswerDraft(q.answer || '');
                        }}
                        className="min-h-8 rounded-lg border border-[#dce4db] bg-[#f8faf7] px-2.5 py-1 text-[11px] font-bold text-[#304b3d] hover:bg-[#edf2eb] cursor-pointer"
                      >
                        {q.answer ? (isFa ? 'ویرایش پاسخ' : 'Edit Reply') : isFa ? 'پاسخ دادن' : 'Reply'}
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(q.id)}
                        aria-label={isFa ? 'حذف پرسش' : 'Delete question'}
                        className="flex h-10 w-10 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {q.answer ? (
                  <div className="rounded-xl border border-[#dce4db] bg-[#f4f8f3] p-3.5 space-y-1.5 ms-0 sm:ms-9">
                    <div className="flex items-center gap-1.5 text-[11px] font-black text-[#304b3d]">
                      {q.answeredByRole === 'admin' ? (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      ) : (
                        <Store className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {q.answeredByRole === 'admin'
                          ? isFa
                            ? 'پاسخ پشتیبانی رسمی'
                            : 'Official Support'
                          : isFa
                          ? `پاسخ فروشنده (${q.answeredByName || ''})`
                          : `Seller (${q.answeredByName || ''})`}
                      </span>
                    </div>
                    <p className="text-xs leading-7 text-[#25332d]">{q.answer}</p>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#8c9c91] ms-0 sm:ms-9">
                    {isFa ? 'در انتظار پاسخ فروشنده یا تیم پشتیبانی...' : 'Awaiting reply from seller or support...'}
                  </p>
                )}

                {canAnswer && answeringId === q.id && (
                  <div className="ms-0 sm:ms-9 flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={INPUT_LIMITS.answer}
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(sanitizeTypedInput(e.target.value, INPUT_LIMITS.answer))}
                      placeholder={isFa ? 'پاسخ رسمی خود را بنویسید...' : 'Write your official reply...'}
                      className="flex-1 min-h-10 rounded-xl border border-[#dce4db] bg-[#f8faf7] px-3 py-1.5 text-xs outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
                    />
                    <button
                      type="button"
                      disabled={savingAnswer}
                      onClick={() => void handleSaveAnswer(q.id)}
                      className="min-h-9 rounded-xl bg-[#304b3d] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#24392e] disabled:opacity-50 cursor-pointer"
                    >
                      {savingAnswer ? (isFa ? 'در حال ثبت...' : 'Saving...') : isFa ? 'ثبت پاسخ' : 'Save'}
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
