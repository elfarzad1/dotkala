import React, { useEffect, useState, useCallback } from 'react';
import {
  HelpCircle,
  Send,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  MessageCircle,
  Check,
  Search,
  Mail,
  UserX,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useContactMessages } from '../../contexts/ContactMessagesContext';
import { ProductQuestion } from '../../types/database';
import { localAuthMode } from '../../lib/localAuth';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast, requestAppConfirm } from '../common/Toast';

interface QuestionsManagementPanelProps {
  isFa: boolean;
  onOpenChatThread?: (userId: string) => void;
  onPendingCountChange?: (count: number) => void;
}

export default function QuestionsManagementPanel({ isFa, onOpenChatThread, onPendingCountChange }: QuestionsManagementPanelProps) {
  const { user, updateUserProfileAdmin } = useAuth();
  const { sendAdminDirectMessage } = useContactMessages();
  const isAdmin = user?.role === 'admin';

  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [answerFilter, setAnswerFilter] = useState<'all' | 'unanswered' | 'answered'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // Admin inline direct message composer per question
  const [messagingQuestionId, setMessagingQuestionId] = useState<string | null>(null);
  const [directMsgDrafts, setDirectMsgDrafts] = useState<Record<string, string>>({});
  const [sendingDirectId, setSendingDirectId] = useState<string | null>(null);
  const [sentDirectIds, setSentDirectIds] = useState<Record<string, boolean>>({});

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-questions/manage');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setQuestions(Array.isArray(data.questions) ? data.questions : []);
      } else {
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const list = (Array.isArray(all) ? all : [])
          .filter((q) => isAdmin || q.sellerId === user?.uid)
          .sort((a, b) => {
            const aPending = a.moderationStatus === 'pending' ? 1 : 0;
            const bPending = b.moderationStatus === 'pending' ? 1 : 0;
            if (aPending !== bPending) return bPending - aPending;
            return b.createdAt - a.createdAt;
          });
        setQuestions(list);
      }
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در بارگذاری پرسش‌ها' : 'Could not load questions',
      });
    } finally {
      setLoading(false);
    }
  }, [isFa, isAdmin, user?.uid]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    const pendingCount = questions.filter((q) => (q.moderationStatus || 'pending') === 'pending').length;
    onPendingCountChange?.(pendingCount);
  }, [questions, onPendingCountChange]);

  const handleSaveAnswer = async (id: string) => {
    const answerText = (replyDrafts[id] || '').trim();
    if (answerText.length < 2 || !user) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'لطفاً متن پاسخ را وارد کنید' : 'Please enter an answer',
      });
      return;
    }
    setSavingId(id);
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-questions/${encodeURIComponent(id)}/answer`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer: answerText }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed');
        setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...data.question } : q)));
      } else {
        const patch: Partial<ProductQuestion> = {
          answer: answerText,
          answeredById: user.uid,
          answeredByName: user.displayName || user.email,
          answeredByRole: user.role,
          answeredAt: Date.now(),
          ...(isAdmin ? { moderationStatus: 'approved' as const } : {}),
        };
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const next = (Array.isArray(all) ? all : []).map((q) => (q.id === id ? { ...q, ...patch } : q));
        await secureSetItem('npv_product_questions', next, 'persistent');
        setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
      }
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
      window.dispatchEvent(new Event('npv-questions-updated'));
      showAppToast({
        type: 'success',
        title: isAdmin
          ? isFa
            ? 'پاسخ ثبت و پرسش منتشر شد'
            : 'Answer saved and question published'
          : isFa
          ? 'پاسخ ثبت شد (در صورت نیاز به تایید، پس از تایید ادمین منتشر می‌شود)'
          : 'Answer saved',
      });
    } catch (err: any) {
      showAppToast({ type: 'error', title: isFa ? 'ثبت پاسخ ناموفق بود' : 'Failed', message: err?.message || '' });
    } finally {
      setSavingId(null);
    }
  };

  const handleModerate = async (id: string, status: 'pending' | 'approved' | 'rejected') => {
    if (!isAdmin || updatingStatusId) return;
    setUpdatingStatusId(id);
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-questions/${encodeURIComponent(id)}/moderate`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error('Failed');
        setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...data.question } : q)));
      } else {
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const next = (Array.isArray(all) ? all : []).map((q) =>
          q.id === id ? { ...q, moderationStatus: status } : q
        );
        await secureSetItem('npv_product_questions', next, 'persistent');
        setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, moderationStatus: status } : q)));
      }
      window.dispatchEvent(new Event('npv-questions-updated'));
      showAppToast({
        type: 'success',
        title:
          status === 'approved'
            ? isFa
              ? 'پرسش تایید و زیر محصول منتشر شد'
              : 'Question approved & published'
            : status === 'rejected'
            ? isFa
              ? 'پرسش عدم تایید شد و منتشر نمی‌شود'
              : 'Question rejected'
            : isFa
            ? 'وضعیت پرسش به در انتظار تایید تغییر یافت'
            : 'Moved to pending',
      });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'تغییر وضعیت ناموفق بود' : 'Failed' });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await requestAppConfirm({
      title: isFa ? 'حذف پرسش' : 'Delete Question',
      message: isFa ? 'آیا از حذف این پرسش مطمئن هستید؟' : 'Delete this question?',
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!ok) return;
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
      window.dispatchEvent(new Event('npv-questions-updated'));
      showAppToast({ type: 'success', title: isFa ? 'پرسش با موفقیت حذف شد.' : 'Deleted' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'حذف ناموفق بود' : 'Delete failed' });
    }
  };

  const handleBlockUser = async (targetUid: string, targetName: string) => {
    if (!isAdmin || !targetUid) return;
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
        title: isFa ? `حساب کاربری «${targetName}» مسدود شد.` : `Account "${targetName}" suspended.`,
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در مسدودسازی کاربر' : 'Failed to suspend user',
        message: err?.message || '',
      });
    }
  };

  const handleOpenMessageComposer = (q: ProductQuestion) => {
    if (messagingQuestionId === q.id) {
      setMessagingQuestionId(null);
      return;
    }
    setMessagingQuestionId(q.id);
    if (!directMsgDrafts[q.id]) {
      const prefill = isFa
        ? `سلام ${q.userName} عزیز، درباره پرسش شما در محصول «${q.productTitle}»:\n`
        : `Hello ${q.userName}, regarding your question on "${q.productTitle}":\n`;
      setDirectMsgDrafts((prev) => ({ ...prev, [q.id]: prefill }));
    }
  };

  const handleSendDirectMessageToAsker = async (q: ProductQuestion) => {
    const text = (directMsgDrafts[q.id] || '').trim();
    if (!isAdmin || !q.userId || text.length < 2) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'متن پیام را وارد کنید' : 'Enter a message',
      });
      return;
    }
    setSendingDirectId(q.id);
    try {
      const ok = await sendAdminDirectMessage({
        targetUserId: q.userId,
        targetUserName: q.userName,
        targetUserEmail: q.userEmail || undefined,
        text,
      });
      if (!ok) {
        throw new Error(isFa ? 'ارسال پیام انجام نشد.' : 'Failed to send message.');
      }
      setSentDirectIds((prev) => ({ ...prev, [q.id]: true }));
      setDirectMsgDrafts((prev) => ({ ...prev, [q.id]: '' }));
      setMessagingQuestionId(null);
      showAppToast({
        type: 'success',
        title: isFa ? `پیام مستقیم برای «${q.userName}» ارسال شد` : `Message sent to ${q.userName}`,
        message: isFa ? 'پیام در چت پشتیبانی کاربر نمایش داده می‌شود.' : 'Visible in user chat inbox.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ارسال پیام' : 'Message failed',
        message: err?.message || '',
      });
    } finally {
      setSendingDirectId(null);
    }
  };

  const statusCounts = {
    all: questions.length,
    pending: questions.filter((q) => (q.moderationStatus || 'pending') === 'pending').length,
    approved: questions.filter((q) => q.moderationStatus === 'approved').length,
    rejected: questions.filter((q) => q.moderationStatus === 'rejected').length,
  };

  const displayed = questions.filter((q) => {
    const st = q.moderationStatus || 'pending';
    if (statusFilter !== 'all' && st !== statusFilter) return false;
    if (answerFilter === 'unanswered' && q.answer) return false;
    if (answerFilter === 'answered' && !q.answer) return false;
    if (searchQuery.trim()) {
      const needle = searchQuery.trim().toLowerCase();
      return (
        q.question.toLowerCase().includes(needle) ||
        q.userName.toLowerCase().includes(needle) ||
        (q.userEmail || '').toLowerCase().includes(needle) ||
        q.productTitle.toLowerCase().includes(needle)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4 text-[#25332d]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Header & Moderation Policy Controls */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#edf2eb] border border-[#dce4db] text-[#304b3d]">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black">
                {isAdmin
                  ? isFa
                    ? 'مدیریت و تایید پرسش و پاسخ خریداران'
                    : 'Buyer Q&A Moderation Hub'
                  : isFa
                  ? 'پرسش‌های خریداران درباره محصولات غرفه شما'
                  : 'Customer Questions on Your Products'}
              </h3>
              <p className="text-xs text-[#64756d] mt-0.5">
                {isAdmin
                  ? isFa
                    ? 'پرسش‌های جدید تا قبل از تایید شما زیر محصول منتشر نمی‌شوند؛ می‌توانید آن‌ها را تایید، رد یا حذف کنید و مستقیم به کاربر پیام دهید.'
                    : 'New questions await Admin approval before publishing under product pages; approve, reject, delete, or message askers directly.'
                  : isFa
                  ? 'پاسخ‌دهی سریع به سوالات مشتریان (انتشار عمومی پس از تایید مدیریت انجام می‌شود)'
                  : 'Reply to buyer questions (published publicly after Admin approval)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: isFa ? 'همه' : 'All', count: questions.length },
                {
                  id: 'unanswered',
                  label: isFa ? 'بی‌پاسخ' : 'Unanswered',
                  count: questions.filter((q) => !q.answer).length,
                },
                {
                  id: 'answered',
                  label: isFa ? 'پاسخ‌داده‌شده' : 'Answered',
                  count: questions.filter((q) => Boolean(q.answer)).length,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAnswerFilter(tab.id)}
                className={`min-h-8 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer tabular-nums ${
                  answerFilter === tab.id
                    ? 'border-[#304b3d] bg-[#edf2eb] text-[#304b3d]'
                    : 'border-[#dce4db] bg-[#f7f6f2] text-[#64756d]'
                }`}
              >
                {tab.label} ({tab.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#eceee9]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: isFa ? 'همه' : 'All', count: statusCounts.all },
                { id: 'pending', label: isFa ? 'در انتظار تایید' : 'Pending', count: statusCounts.pending },
                { id: 'approved', label: isFa ? 'تایید شده' : 'Approved', count: statusCounts.approved },
                { id: 'rejected', label: isFa ? 'تایید نشده' : 'Rejected', count: statusCounts.rejected },
              ] as const
            ).map((tab) => (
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

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isFa ? 'جستجو در نام کاربر، ایمیل، پرسش یا کالا...' : 'Search user, question, or product...'}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 py-2 text-xs text-[#25332d] placeholder:text-[#84958c] focus:outline-none focus:border-[#304b3d]"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#dce4db] bg-white p-10 text-center text-xs text-[#64756d]">
          {isFa ? 'در حال بارگذاری پرسش‌ها...' : 'Loading questions...'}
        </div>
      ) : displayed.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dce4db] bg-white p-10 text-center text-xs text-[#64756d]">
          {isFa ? 'پرسشی با این فیلتر یافت نشد.' : 'No questions match your filter.'}
        </div>
      ) : (
        <div className="space-y-3">
          {displayed.map((q) => {
            const st = q.moderationStatus || 'pending';
            const isUpdating = updatingStatusId === q.id;
            const isMsgOpen = messagingQuestionId === q.id;
            return (
              <article
                key={q.id}
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  st === 'pending'
                    ? 'border-amber-200 bg-amber-50/35'
                    : st === 'rejected'
                    ? 'border-rose-200 bg-rose-50/35'
                    : 'border-[#dce4db] bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eceee9] pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {q.productImageUrl && (
                      <img
                        src={q.productImageUrl}
                        alt={q.productTitle}
                        className="w-10 h-10 rounded-xl object-cover border border-[#dce4db] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-black text-[#1e2a24]">{q.userName}</span>
                        {isAdmin && q.userEmail && (
                          <span className="text-[11px] text-[#64756d] font-mono" dir="ltr">
                            · {q.userEmail}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            st === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : st === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {st === 'approved' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : st === 'rejected' ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>
                            {st === 'approved'
                              ? isFa
                                ? 'تایید و منتشرشده'
                                : 'Approved'
                              : st === 'rejected'
                              ? isFa
                                ? 'تایید نشده'
                                : 'Rejected'
                              : isFa
                              ? 'در انتظار تایید'
                              : 'Pending Approval'}
                          </span>
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64756d]">
                        <span className="font-bold text-[#304b3d] truncate">
                          {isFa ? `محصول: ${q.productTitle}` : `Product: ${q.productTitle}`}
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {new Date(q.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Admin Moderation & Direct Message Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isAdmin && st !== 'approved' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => void handleModerate(q.id, 'approved')}
                        className="min-h-8 inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isFa ? 'تایید انتشار' : 'Approve'}</span>
                      </button>
                    )}

                    {isAdmin && st !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => void handleModerate(q.id, 'rejected')}
                        className="min-h-8 inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-600 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{isFa ? 'عدم تایید' : 'Reject'}</span>
                      </button>
                    )}

                    {isAdmin && q.userId && (
                      <button
                        type="button"
                        onClick={() => handleOpenMessageComposer(q)}
                        className={`min-h-8 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          isMsgOpen
                            ? 'border-[#304b3d] bg-[#304b3d] text-white'
                            : 'border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c] hover:bg-[#304b3d] hover:text-white'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{isFa ? 'پیام به کاربر' : 'Message User'}</span>
                      </button>
                    )}

                    {isAdmin && q.userId && (
                      <button
                        type="button"
                        onClick={() => void handleBlockUser(q.userId, q.userName)}
                        title={isFa ? 'مسدودسازی حساب کاربر' : 'Suspend user'}
                        className="min-h-8 inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDelete(q.id)}
                      aria-label={isFa ? 'حذف پرسش' : 'Delete'}
                      title={isFa ? 'حذف پرسش' : 'Delete'}
                      className="min-h-8 inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Question Body */}
                <p className="text-xs font-bold text-[#25332d] leading-relaxed flex items-start gap-2">
                  <MessageCircle className="w-4 h-4 text-[#304b3d] shrink-0 mt-0.5" />
                  <span>{q.question}</span>
                </p>

                {/* Inline Admin Direct Message Composer */}
                {isAdmin && isMsgOpen && (
                  <div className="rounded-xl border border-[#bdd1c3] bg-[#edf5ef]/75 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-[#285e3c]">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-4 h-4" />
                        <span>
                          {isFa
                            ? `ارسال پیام مستقیم به «${q.userName}» (در چت پشتیبانی کاربر نمایش داده می‌شود)`
                            : `Send direct chat message to "${q.userName}"`}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setMessagingQuestionId(null)}
                        className="text-[11px] font-bold text-[#64756d] hover:text-[#25332d] cursor-pointer"
                      >
                        {isFa ? 'بستن' : 'Close'}
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={directMsgDrafts[q.id] ?? ''}
                      onChange={(e) => setDirectMsgDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder={
                        isFa
                          ? 'پیام مستقیم خود را برای کاربر بنویسید...'
                          : 'Write your direct message to the user...'
                      }
                      className="w-full rounded-xl border border-[#dce4db] bg-white p-2.5 text-xs outline-none focus:border-[#304b3d]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {onOpenChatThread && (
                        <button
                          type="button"
                          onClick={() => onOpenChatThread(q.userId)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{isFa ? 'باز کردن تاریخچه چت این کاربر' : 'Open full chat history'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={sendingDirectId === q.id}
                        onClick={() => void handleSendDirectMessageToAsker(q)}
                        className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-[#304b3d] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#24392e] disabled:opacity-50 cursor-pointer ms-auto"
                      >
                        <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                        <span>
                          {sendingDirectId === q.id
                            ? isFa
                              ? 'در حال ارسال...'
                              : 'Sending...'
                            : isFa
                            ? 'ارسال پیام به کاربر'
                            : 'Send Message'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {sentDirectIds[q.id] && !isMsgOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] font-bold text-emerald-800">
                    <span>
                      {isFa
                        ? `پیام مستقیم شما برای «${q.userName}» ارسال شد.`
                        : `Direct message sent to ${q.userName}.`}
                    </span>
                    {onOpenChatThread && (
                      <button
                        type="button"
                        onClick={() => onOpenChatThread(q.userId)}
                        className="underline hover:text-emerald-950 cursor-pointer"
                      >
                        {isFa ? 'مشاهده در چت‌ها' : 'View in Chats'}
                      </button>
                    )}
                  </div>
                )}

                {/* Official Reply Display */}
                {q.answer && (
                  <div className="rounded-xl border border-[#dce4db] bg-[#f3f7f1] p-3 text-xs space-y-1">
                    <div className="text-[11px] font-black text-[#304b3d]">
                      {q.answeredByName || (isFa ? 'پاسخ رسمی' : 'Official Reply')}
                      {q.answeredAt && (
                        <span className="font-normal text-[#73847b] ms-2 tabular-nums">
                          {new Date(q.answeredAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      )}
                    </div>
                    <p className="text-[#25332d] leading-relaxed">{q.answer}</p>
                  </div>
                )}

                {/* Official Public Answer Composer */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[q.id] ?? ''}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder={
                      q.answer
                        ? isFa
                          ? 'ویرایش پاسخ عمومی ثبت‌شده...'
                          : 'Edit existing public answer...'
                        : isFa
                        ? isAdmin
                          ? 'پاسخ عمومی خود را بنویسید (با ثبت پاسخ، پرسش نیز منتشر می‌شود)...'
                          : 'پاسخ رسمی خود را بنویسید...'
                        : 'Write an official answer...'
                    }
                    className="flex-1 min-h-9 rounded-xl border border-[#dce4db] bg-[#f8faf7] px-3 py-1.5 text-xs outline-none focus:border-[#304b3d]"
                  />
                  <button
                    type="button"
                    disabled={savingId === q.id}
                    onClick={() => void handleSaveAnswer(q.id)}
                    className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-[#304b3d] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#24392e] disabled:opacity-50 cursor-pointer"
                  >
                    <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                    <span>{q.answer ? (isFa ? 'بروزرسانی پاسخ' : 'Update') : isFa ? 'ثبت پاسخ' : 'Reply'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
