import React, { useState, useEffect } from 'react';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import { useAuth } from '../contexts/AuthContext';
import {
  Mail,
  Phone,
  User,
  Calendar,
  CheckCircle2,
  Trash2,
  Search,
  ShieldAlert,
  MessageSquare,
  Tag,
  Package,
  Send,
  CornerDownLeft,
  Sliders,
  Store,
  Eye,
  Megaphone,
  Users,
  ExternalLink,
} from 'lucide-react';
import { BroadcastScope, ChatMessage } from '../types/database';
import { showAppToast, requestAppConfirm } from './common/Toast';
import ChatAttachmentImage from './chat/ChatAttachmentImage';

interface ContactMessagesPanelProps {
  language: 'fa' | 'en';
  initialThreadId?: string | null;
}

export default function ContactMessagesPanel({ language, initialThreadId }: ContactMessagesPanelProps) {
  const isFa = language === 'fa';
  const { user } = useAuth();
  const {
    messages,
    loading,
    markAsRead,
    deleteMessage,
    replyToMessage,
    unreadCount,
    chatSettings,
    updateChatSettings,
    adminConversations,
    loadThreadMessages,
    sendAdminReply,
    markChatAsRead,
    unreadAdminChatCount,
    broadcastMessages,
    sendAdminBroadcast,
    loadMessages,
    registerChatActivity,
  } = useContactMessages();

  const [activeTab, setActiveTab] = useState<'liveChat' | 'messages' | 'broadcast'>('liveChat');
  const [chatScopeFilter, setChatScopeFilter] = useState<'all' | 'seller' | 'admin'>('all');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'inquiries' | 'unread' | 'read'>('all');
  const [savingSettingKey, setSavingSettingKey] = useState<string | null>(null);

  // Broadcast composer state
  const [broadcastScope, setBroadcastScope] = useState<BroadcastScope>('sellers');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastText, setBroadcastText] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Inline reply state for contact messages
  const [replyingMessageId, setReplyingMessageId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  // Live Chat thread viewer state
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId || null);
  const [threadMessages, setThreadMessages] = useState<ChatMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [adminChatInput, setAdminChatInput] = useState('');
  const [isSendingChatReply, setIsSendingChatReply] = useState(false);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    loadMessages(true);
    registerChatActivity('contact-messages-panel', true);
    return () => {
      registerChatActivity('contact-messages-panel', false);
    };
  }, [user?.role, loadMessages, registerChatActivity]);

  useEffect(() => {
    if (initialThreadId) {
      setActiveTab('liveChat');
      setSelectedThreadId(initialThreadId);
    }
  }, [initialThreadId]);

  // Load selected chat thread messages with silent admin mark-read (never alters seller/user read status)
  useEffect(() => {
    if (!selectedThreadId) return;
    let active = true;
    setThreadLoading(true);
    loadThreadMessages(selectedThreadId, 'admin')
      .then((msgs) => {
        if (active) setThreadMessages(msgs);
      })
      .finally(() => {
        if (active) setThreadLoading(false);
      });
    markChatAsRead(selectedThreadId, 'admin').catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedThreadId]);

  if (user?.role !== 'admin') {
    return (
      <div className="rounded-2xl border border-[#dce4db] bg-white p-8 text-center text-[#25332d]">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto mb-3" />
        <h3 className="text-sm font-black">
          {isFa ? 'دسترسی محدود به مدیریت کل سیستم' : 'Access Restricted - Admin Only'}
        </h3>
        <p className="text-xs text-[#64756d] mt-1">
          {isFa
            ? 'مشاهده و کنترل گفت‌وگوها فقط برای مدیر کل سیستم مجاز است.'
            : 'Only system administrators can access communications control.'}
        </p>
      </div>
    );
  }

  const handleToggleSetting = async () => {
    const nextValue = !chatSettings.ccSellerChatsToAdmin;
    setSavingSettingKey('ccSellerChatsToAdmin');
    const ok = await updateChatSettings({ ccSellerChatsToAdmin: nextValue });
    setSavingSettingKey(null);
    showAppToast({
      type: ok ? 'success' : 'warning',
      title: nextValue
        ? isFa
          ? 'رونوشت گفت‌وگوهای فروشندگان به مدیریت فعال شد'
          : 'Seller chat CC to Admin enabled'
        : isFa
        ? 'رونوشت گفت‌وگوها خاموش شد (نظارت بی‌صدا همچنان در این پنل در دسترس است)'
        : 'Seller chat CC toggled off (silent monitoring remains available)',
    });
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastText.trim() || sendingBroadcast) return;
    const targetLabel =
      broadcastScope === 'sellers'
        ? isFa
          ? 'همه فروشندگان'
          : 'All Sellers'
        : broadcastScope === 'customers'
        ? isFa
          ? 'همه مشتریان'
          : 'All Customers'
        : isFa
        ? 'همه فروشندگان و مشتریان'
        : 'Both Sellers & Customers';

    const confirmed = await requestAppConfirm({
      title: isFa ? 'ارسال پیام همگانی (Broadcast)' : 'Send Broadcast Announcement',
      message: isFa
        ? `آیا از ارسال این پیام همگانی به «${targetLabel}» اطمینان دارید؟`
        : `Are you sure you want to send this announcement to "${targetLabel}"?`,
      confirmLabel: isFa ? 'تایید و ارسال همگانی' : 'Send Broadcast',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isFa,
    });
    if (!confirmed) return;

    setSendingBroadcast(true);
    try {
      const sent = await sendAdminBroadcast({
        scope: broadcastScope,
        title: broadcastTitle.trim() || undefined,
        text: broadcastText.trim(),
      });
      if (sent) {
        setBroadcastTitle('');
        setBroadcastText('');
        showAppToast({
          type: 'success',
          title: isFa ? `پیام همگانی برای «${targetLabel}» ارسال شد.` : `Broadcast sent to ${targetLabel}.`,
        });
      } else {
        showAppToast({
          type: 'error',
          title: isFa ? 'ارسال پیام همگانی انجام نشد.' : 'Failed to send broadcast.',
        });
      }
    } finally {
      setSendingBroadcast(false);
    }
  };

  const filteredConversations = adminConversations.filter((conv) => {
    if (chatScopeFilter === 'seller') return conv.targetRole === 'seller';
    if (chatScopeFilter === 'admin') return conv.targetRole !== 'seller';
    return true;
  });

  const selectedConversation = adminConversations.find((c) => c.threadId === selectedThreadId);

  const filteredMessages = messages.filter((m) => {
    const matchSearch =
      m.userName.toLowerCase().includes(search.toLowerCase()) ||
      m.userEmail.toLowerCase().includes(search.toLowerCase()) ||
      m.senderName.toLowerCase().includes(search.toLowerCase()) ||
      m.senderPhone.toLowerCase().includes(search.toLowerCase()) ||
      m.message.toLowerCase().includes(search.toLowerCase());

    const isInquiry = m.type === 'price_inquiry' || m.message.includes('استعلام قیمت');

    if (filter === 'inquiries') return matchSearch && isInquiry;
    if (filter === 'unread') return matchSearch && m.status === 'unread';
    if (filter === 'read') return matchSearch && m.status === 'read';
    return matchSearch;
  });

  const handleSendInlineReply = async (messageId: string) => {
    if (!replyText.trim() || isSubmittingReply) return;
    setIsSubmittingReply(true);
    try {
      await replyToMessage(messageId, replyText.trim());
      setReplyingMessageId(null);
      setReplyText('');
      showAppToast({
        type: 'success',
        title: isFa ? 'پاسخ با موفقیت ثبت و برای کاربر ارسال شد.' : 'Reply sent to user.',
      });
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ارسال پاسخ' : 'Failed to send reply',
      });
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleDeleteContactMessage = async (messageId: string) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف پیام پشتیبانی' : 'Delete Support Message',
      message: isFa ? 'آیا از حذف این پیام اطمینان دارید؟' : 'Are you sure you want to delete this message?',
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;
    await deleteMessage(messageId);
    showAppToast({
      type: 'success',
      title: isFa ? 'پیام حذف شد.' : 'Message deleted.',
    });
  };

  const handleSendAdminChatReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedThreadId || !adminChatInput.trim() || isSendingChatReply) return;

    setIsSendingChatReply(true);
    const text = adminChatInput.trim();
    setAdminChatInput('');

    try {
      await sendAdminReply(selectedThreadId, text);
      const updated = await loadThreadMessages(selectedThreadId, 'admin');
      setThreadMessages(updated);
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'ارسال پاسخ انجام نشد.' : 'Failed to send chat reply.',
      });
    } finally {
      setIsSendingChatReply(false);
    }
  };

  const inquiriesCount = messages.filter(
    (m) => m.type === 'price_inquiry' || m.message.includes('استعلام قیمت')
  ).length;

  return (
    <div className="space-y-5 text-[#25332d]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Admin Chat Routing & Silent Oversight Controls */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#dce4db] bg-[#edf2eb] text-[#304b3d]">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#25332d]">
                {isFa ? 'نظارت بی‌صدا بر گفت‌وگوها و ارسال پیام همگانی' : 'Silent Chat Oversight & Broadcasts'}
              </h3>
              <p className="text-xs text-[#64756d] mt-0.5 leading-relaxed">
                {isFa
                  ? 'اجازه گفتگوی مستقیم برای هر فروشنده به صورت مستقل در تب «فروشگاه‌ها و غرفه‌ها» تنظیم می‌شود؛ شما در این بخش همه گفت‌وگوها را بدون اطلاع فروشنده و مشتری رصد می‌کنید.'
                  : 'Direct chat access is configured per store in Partner Stores; silently monitor all conversations and send targeted announcements here.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-1 text-xs font-bold shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('liveChat')}
              className={`min-h-9 rounded-lg px-3.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                activeTab === 'liveChat'
                  ? 'bg-[#304b3d] text-white'
                  : 'text-[#4c5e56] hover:text-[#25332d]'
              }`}
            >
              {isFa ? `چت‌های زنده (${adminConversations.length})` : `Live Chats (${adminConversations.length})`}
              {unreadAdminChatCount > 0 && ` · ${unreadAdminChatCount} ${isFa ? 'جدید' : 'new'}`}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`min-h-9 rounded-lg px-3.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                activeTab === 'messages'
                  ? 'bg-[#304b3d] text-white'
                  : 'text-[#4c5e56] hover:text-[#25332d]'
              }`}
            >
              {isFa ? `فرم تماس و استعلام‌ها (${messages.length})` : `Inquiries (${messages.length})`}
              {unreadCount > 0 && ` · ${unreadCount} ${isFa ? 'جدید' : 'new'}`}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('broadcast')}
              className={`min-h-9 rounded-lg px-3.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums flex items-center gap-1.5 ${
                activeTab === 'broadcast'
                  ? 'bg-[#304b3d] text-white'
                  : 'text-[#4c5e56] hover:text-[#25332d]'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{isFa ? `پیام همگانی (${broadcastMessages.length})` : `Broadcast (${broadcastMessages.length})`}</span>
            </button>
          </div>
        </div>

        {/* Control Switches & Per-Seller Policy Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#eceee9]">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#25332d] flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-[#304b3d]" />
                <span>
                  {isFa ? 'کنترل چت مستقیم در سطح هر فروشنده' : 'Per-Seller Direct Chat Policy'}
                </span>
              </div>
              <p className="text-[11px] text-[#64756d] mt-0.5 leading-relaxed">
                {isFa
                  ? 'کلید اجازه چت مستقیم به پروفایل هر غرفه منتقل شده است. استعلام‌های غرفه‌هایی که چت مستقیم ندارند خودکار به مدیریت هدایت می‌شوند.'
                  : 'Direct chat is controlled independently per seller card in Partner Stores. Disabled stores route automatically to Admin.'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-3.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#25332d]">
                {isFa ? 'ارسال رونوشت گفت‌وگوهای فروشنده برای مدیریت' : 'Copy Seller Conversations to Admin'}
              </div>
              <p className="text-[11px] text-[#64756d] mt-0.5 leading-relaxed">
                {isFa
                  ? 'رونوشت استعلام‌ها و پیام‌های فروشنده هم‌زمان برای کنترل عملکرد به بخش نظارت مدیریت می‌آید.'
                  : 'Routes seller inquiries and messages into the Admin oversight feed for quality review.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={chatSettings.ccSellerChatsToAdmin}
              disabled={savingSettingKey === 'ccSellerChatsToAdmin'}
              onClick={handleToggleSetting}
              className={`min-h-9 shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                chatSettings.ccSellerChatsToAdmin
                  ? 'border-[#304b3d] bg-[#304b3d] text-white'
                  : 'border-[#dce4db] bg-white text-[#64756d] hover:text-[#25332d]'
              }`}
            >
              {chatSettings.ccSellerChatsToAdmin ? (isFa ? 'فعال' : 'Enabled') : isFa ? 'غیرفعال' : 'Disabled'}
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: LIVE USER & SELLER CONVERSATIONS (SILENT ADMIN VIEW) */}
      {activeTab === 'liveChat' && (
        <div className="space-y-3">
          {/* Scope filter bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce4db] bg-white px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-[#4c5e56]">
              <Eye className="w-4 h-4 text-[#304b3d]" />
              <span>
                {isFa
                  ? 'حالت نظارت بی‌صدا فعال است: خواندن پیام‌ها هیچ نشانه‌ای برای فروشنده یا خریدار ارسال نمی‌کند.'
                  : 'Silent observation active: reading threads does not alert sellers or customers.'}
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-1 text-xs font-bold">
              {[
                { id: 'all', fa: 'همه گفتگوها', en: 'All Threads' },
                { id: 'seller', fa: 'فروشندگان و مشتریان', en: 'Seller Chats' },
                { id: 'admin', fa: 'پشتیبانی مستقیم ادمین', en: 'Direct Admin' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChatScopeFilter(item.id as 'all' | 'seller' | 'admin')}
                  className={`min-h-8 rounded-lg px-3 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                    chatScopeFilter === item.id
                      ? 'bg-[#304b3d] text-white'
                      : 'text-[#4c5e56] hover:text-[#25332d]'
                  }`}
                >
                  {isFa ? item.fa : item.en}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Conversation List */}
            <div className="rounded-2xl border border-[#dce4db] bg-white p-3 space-y-2 h-[540px] overflow-y-auto">
              <div className="flex items-center justify-between px-2 py-1.5 text-xs font-bold text-[#64756d] border-b border-[#eceee9]">
                <span>{isFa ? 'فهرست گفتگوها' : 'Conversations'}</span>
                <span className="tabular-nums">{filteredConversations.length}</span>
              </div>

              {filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-[#64756d] text-xs">
                  {isFa ? 'هیچ گفتگویی در این بخش ثبت نشده است.' : 'No active chats in this view.'}
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isSelected = selectedThreadId === conv.threadId;
                  const isSellerThread = conv.targetRole === 'seller';
                  return (
                    <button
                      key={conv.threadId}
                      type="button"
                      onClick={() => setSelectedThreadId(conv.threadId)}
                      className={`w-full text-start p-3 rounded-xl border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#edf2eb] border-[#304b3d] text-[#25332d]'
                          : 'bg-[#f7f6f2] border-[#eceee9] text-[#25332d] hover:border-[#bdd1c3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs truncate">{conv.userName}</span>
                        {conv.unreadByAdminCount > 0 && (
                          <span className="text-[11px] font-black text-rose-700 tabular-nums shrink-0">
                            {conv.unreadByAdminCount} {isFa ? 'جدید' : 'new'}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64756d]">
                        {isSellerThread ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#304b3d]">
                            <Store className="w-3 h-3 shrink-0" />
                            <span>{conv.sellerName || (isFa ? 'فروشنده همکار' : 'Seller')}</span>
                          </span>
                        ) : (
                          <span>{isFa ? 'مخاطب: مدیریت dotVisionX' : 'Target: Admin'}</span>
                        )}
                        {conv.hasPriceInquiry && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-bold">
                              {isFa ? 'استعلام قیمت' : 'Price Inquiry'}
                            </span>
                          </>
                        )}
                      </div>

                      <p className="mt-1.5 text-[11px] text-[#4c5e56] truncate">
                        {conv.lastMessage?.text || '...'}
                      </p>

                      <span className="mt-1 block text-[10px] text-[#73847b] tabular-nums">
                        {new Date(conv.lastMessage.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Active Thread View */}
            <div className="md:col-span-2 rounded-2xl border border-[#dce4db] bg-white flex flex-col h-[540px] overflow-hidden">
              {selectedThreadId ? (
                <>
                  <div className="px-4 py-3 border-b border-[#eceee9] bg-[#f7f6f2] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-[#25332d]">
                        {selectedConversation?.userName || (isFa ? 'خریدار' : 'Customer')}
                        {selectedConversation?.targetRole === 'seller' && selectedConversation?.sellerName && (
                          <span className="font-bold text-[#304b3d]">
                            {' '}
                            ← {selectedConversation.sellerName}
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] text-[#64756d] mt-0.5">
                        {selectedConversation?.targetRole === 'seller'
                          ? isFa
                            ? 'رونوشت نظارتی گفت‌وگوی مشتری و فروشنده'
                            : 'Silent oversight of customer-seller conversation'
                          : isFa
                          ? 'گفت‌وگوی مستقیم مشتری با مدیریت'
                          : 'Direct customer support conversation'}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 p-4 space-y-3 overflow-y-auto text-xs bg-[#fbfbf9]">
                    {threadLoading ? (
                      <div className="text-center text-[#64756d] py-8">
                        {isFa ? 'در حال دریافت پیام‌ها...' : 'Loading messages...'}
                      </div>
                    ) : threadMessages.length === 0 ? (
                      <div className="text-center text-[#64756d] py-8">
                        {isFa ? 'هنوز پیامی در این گفتگو ثبت نشده است.' : 'No messages yet.'}
                      </div>
                    ) : (
                      threadMessages.map((msg) => {
                        const isAdminSender = msg.senderRole === 'admin';
                        const isSellerSender = msg.senderRole === 'seller';
                        const alignEnd = isAdminSender || isSellerSender;
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${alignEnd ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[82%] rounded-2xl p-3 border ${
                                isAdminSender
                                  ? 'bg-[#304b3d] border-[#304b3d] text-white'
                                  : isSellerSender
                                  ? 'bg-[#edf2eb] border-[#bdd1c3] text-[#25332d]'
                                  : 'bg-white border-[#dce4db] text-[#25332d]'
                              }`}
                            >
                              <div
                                className={`text-[10px] font-bold mb-1 ${
                                  isAdminSender ? 'text-white/80' : 'text-[#526e5c]'
                                }`}
                              >
                                {isAdminSender
                                  ? isFa
                                    ? 'مدیریت dotVisionX'
                                    : 'Admin'
                                  : isSellerSender
                                  ? isFa
                                    ? `فروشنده: ${msg.sellerName || msg.senderName}`
                                    : `Seller: ${msg.sellerName || msg.senderName}`
                                  : isFa
                                  ? `مشتری: ${msg.senderName}`
                                  : `Customer: ${msg.senderName}`}
                              </div>

                              {msg.productRef && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (msg.productRef?.id) {
                                      window.dispatchEvent(
                                        new CustomEvent('npv-open-product', {
                                          detail: { productId: msg.productRef.id },
                                        })
                                      );
                                    }
                                  }}
                                  className={`mb-2 w-full p-2 rounded-xl text-[11px] flex items-center gap-2 text-start transition cursor-pointer ${
                                    isAdminSender
                                      ? 'bg-white/15 text-white hover:bg-white/25'
                                      : 'bg-[#f7f6f2] border border-[#dce4db] text-[#25332d] hover:border-[#304b3d]'
                                  }`}
                                >
                                  <Package className="w-4 h-4 shrink-0" />
                                  <span className="font-bold truncate flex-1">{msg.productRef.title}</span>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />
                                </button>
                              )}

                              {(msg.attachmentUrl || msg.attachmentExpiresAt) && (
                                <ChatAttachmentImage
                                  attachmentUrl={msg.attachmentUrl}
                                  attachmentExpiresAt={msg.attachmentExpiresAt}
                                  createdAt={msg.createdAt}
                                  isFa={isFa}
                                  inverted={isAdminSender}
                                />
                              )}

                              <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                              <span
                                className={`mt-1 block text-[10px] tabular-nums ${
                                  isAdminSender ? 'text-white/75' : 'text-[#73847b]'
                                }`}
                              >
                                {new Date(msg.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form
                    onSubmit={handleSendAdminChatReply}
                    className="p-3 border-t border-[#eceee9] bg-[#f7f6f2] flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={adminChatInput}
                      onChange={(e) => setAdminChatInput(e.target.value)}
                      placeholder={
                        selectedConversation?.targetRole === 'seller'
                          ? isFa
                            ? 'ارسال پیام نظارتی یا مداخله مستقیم مدیر در این گفتگو...'
                            : 'Send admin message in this conversation...'
                          : isFa
                          ? 'پاسخ به مشتری را بنویسید...'
                          : 'Type admin reply...'
                      }
                      className="flex-1 min-h-10 rounded-xl border border-[#dce4db] bg-white px-3.5 py-2 text-xs text-[#25332d] placeholder:text-[#84958c] focus:outline-none focus:border-[#304b3d]"
                    />
                    <button
                      type="submit"
                      disabled={!adminChatInput.trim() || isSendingChatReply}
                      className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] text-white text-xs font-bold hover:bg-[#24392e] disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                      <span>{isFa ? 'ارسال' : 'Send'}</span>
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#64756d] text-xs space-y-2">
                  <MessageSquare className="w-10 h-10 text-[#91ad98]" />
                  <p>
                    {isFa
                      ? 'یک گفتگو را از فهرست کناری برای مشاهده کامل یا پاسخ‌گویی انتخاب کنید.'
                      : 'Select a conversation from the list to inspect or reply.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONTACT FORM & PRICE INQUIRY MESSAGES */}
      {activeTab === 'messages' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-[#dce4db] bg-white p-3.5">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isFa ? 'جستجو در نام، ایمیل، تلفن یا متن...' : 'Search messages...'}
                className="w-full min-h-10 pr-9 pl-3 py-2 text-xs bg-[#f7f6f2] border border-[#dce4db] rounded-xl focus:outline-none focus:border-[#304b3d] text-[#25332d] placeholder:text-[#84958c]"
              />
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto scrollbar-none text-xs font-bold">
              {[
                { id: 'all', label: `${isFa ? 'همه' : 'All'} (${messages.length})` },
                { id: 'inquiries', label: `${isFa ? 'استعلام قیمت' : 'Inquiries'} (${inquiriesCount})` },
                { id: 'unread', label: `${isFa ? 'خوانده‌نشده' : 'Unread'} (${unreadCount})` },
                { id: 'read', label: `${isFa ? 'خوانده‌شده' : 'Read'} (${Math.max(0, messages.length - unreadCount)})` },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilter(btn.id as any)}
                  className={`min-h-9 px-3 py-1.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    filter === btn.id
                      ? 'bg-[#304b3d] text-white border-[#304b3d]'
                      : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db] hover:text-[#25332d]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-[#64756d] text-xs">
              {isFa ? 'در حال بارگذاری پیام‌ها...' : 'Loading messages...'}
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="p-12 text-center bg-white border border-dashed border-[#dce4db] rounded-2xl text-[#64756d] text-xs space-y-2">
              <MessageSquare className="w-9 h-9 text-[#91ad98] mx-auto" />
              <p>{isFa ? 'هیچ پیامی در این بخش یافت نشد.' : 'No messages found.'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMessages.map((msg) => {
                const isInquiry = msg.type === 'price_inquiry' || msg.message.includes('استعلام قیمت');
                const dateStr = new Date(msg.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                });

                return (
                  <div
                    key={msg.id}
                    className={`p-4 rounded-2xl border space-y-3 bg-white ${
                      msg.status === 'unread' ? 'border-[#304b3d]' : 'border-[#dce4db]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-[#eceee9]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#edf2eb] border border-[#dce4db] text-[#304b3d] flex items-center justify-center shrink-0">
                          {isInquiry ? <Tag className="w-4 h-4" /> : <User className="w-4 h-4" />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-[#25332d]">{msg.senderName}</span>
                            <span className="text-[11px] text-[#64756d]">
                              · {isFa ? `حساب: ${msg.userName}` : `Account: ${msg.userName}`}
                            </span>
                            {isInquiry && (
                              <span className="text-[11px] font-bold text-amber-700">
                                · {isFa ? 'استعلام قیمت' : 'Price Inquiry'}
                              </span>
                            )}
                            {msg.status === 'unread' && (
                              <span className="text-[11px] font-bold text-rose-700">
                                · {isFa ? 'جدید' : 'New'}
                              </span>
                            )}
                            {msg.status === 'replied' && (
                              <span className="text-[11px] font-bold text-[#285e3c]">
                                · {isFa ? 'پاسخ داده‌شده' : 'Replied'}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-[#64756d] mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 dir-ltr">
                            {msg.senderEmail && (
                              <span className="flex items-center gap-1 font-mono">
                                <Mail className="w-3 h-3 text-[#526e5c]" />
                                {msg.senderEmail}
                              </span>
                            )}
                            {msg.senderPhone && (
                              <span className="flex items-center gap-1 font-mono tabular-nums">
                                <Phone className="w-3 h-3 text-[#526e5c]" />
                                {msg.senderPhone}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-[#73847b] flex items-center gap-1 shrink-0 tabular-nums">
                        <Calendar className="w-3 h-3" />
                        <span>{dateStr}</span>
                      </div>
                    </div>

                    {msg.productRef && (
                      <button
                        type="button"
                        onClick={() => {
                          if (msg.productRef?.id) {
                            window.dispatchEvent(
                              new CustomEvent('npv-open-product', {
                                detail: { productId: msg.productRef.id },
                              })
                            );
                          }
                        }}
                        className="w-full flex items-center gap-3 rounded-xl bg-[#f7f6f2] border border-[#dce4db] p-2.5 text-start hover:border-[#304b3d] transition cursor-pointer"
                      >
                        {msg.productRef.imageUrl ? (
                          <img
                            src={msg.productRef.imageUrl}
                            alt=""
                            className="h-12 w-12 rounded-lg object-cover border border-[#dce4db]"
                          />
                        ) : (
                          <Package className="h-6 w-6 text-[#526e5c]" />
                        )}
                        <div className="min-w-0 flex-1 text-xs">
                          <p className="font-bold text-[#25332d] truncate">{msg.productRef.title}</p>
                          <p className="text-[11px] text-[#64756d] mt-0.5 tabular-nums">
                            {msg.productRef.sellerName && `${isFa ? 'فروشگاه' : 'Store'}: ${msg.productRef.sellerName} · `}
                            {isFa ? 'کد محصول' : 'ID'}: {msg.productRef.id}
                          </p>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[#304b3d] shrink-0" />
                      </button>
                    )}

                    <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#eceee9] text-xs text-[#25332d] leading-relaxed whitespace-pre-line">
                      {msg.message}
                    </div>

                    {msg.reply && (
                      <div className="p-3 rounded-xl bg-[#edf5ef] border border-[#bdd1c3] text-xs space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-[#285e3c] font-bold">
                          <span>{isFa ? 'پاسخ مدیریت:' : 'Admin Reply:'}</span>
                          {msg.repliedAt && (
                            <span className="font-mono text-[10px] text-[#64756d] tabular-nums">
                              {new Date(msg.repliedAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US')}
                            </span>
                          )}
                        </div>
                        <p className="text-[#25332d] leading-relaxed">{msg.reply}</p>
                      </div>
                    )}

                    {replyingMessageId === msg.id && (
                      <div className="p-3 rounded-xl bg-[#f7f6f2] border border-[#dce4db] space-y-2">
                        <label className="block text-xs font-bold text-[#25332d]">
                          {isFa ? 'ارسال پاسخ مستقیم به کاربر:' : 'Reply to user:'}
                        </label>
                        <textarea
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          rows={2}
                          placeholder={isFa ? 'متن پاسخ یا اعلام قیمت را بنویسید...' : 'Write reply here...'}
                          className="w-full rounded-xl bg-white border border-[#dce4db] p-2.5 text-xs text-[#25332d] placeholder:text-[#84958c] focus:outline-none focus:border-[#304b3d]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingMessageId(null);
                              setReplyText('');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#64756d] hover:text-[#25332d] cursor-pointer"
                          >
                            {isFa ? 'انصراف' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={!replyText.trim() || isSubmittingReply}
                            onClick={() => handleSendInlineReply(msg.id)}
                            className="px-4 py-1.5 rounded-lg bg-[#304b3d] text-white text-xs font-bold hover:bg-[#24392e] disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className={`w-3.5 h-3.5 ${isFa ? '-scale-x-100' : ''}`} />
                            <span>
                              {isSubmittingReply
                                ? isFa
                                  ? 'در حال ارسال...'
                                  : 'Sending...'
                                : isFa
                                ? 'ارسال پاسخ'
                                : 'Send Reply'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {replyingMessageId !== msg.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingMessageId(msg.id);
                            setReplyText(
                              isInquiry && msg.productRef
                                ? `سلام ${msg.senderName} عزیز، در خصوص استعلام قیمت محصول «${msg.productRef.title}»:`
                                : ''
                            );
                          }}
                          className="min-h-9 px-3 py-1.5 rounded-xl bg-[#edf2eb] hover:bg-[#dceade] text-[#304b3d] border border-[#dce4db] text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <CornerDownLeft className="w-3.5 h-3.5" />
                          <span>{isFa ? 'ارسال پاسخ' : 'Reply'}</span>
                        </button>
                      )}

                      {msg.status === 'unread' && (
                        <button
                          type="button"
                          onClick={() => markAsRead(msg.id)}
                          className="min-h-9 px-3 py-1.5 rounded-xl bg-[#f7f6f2] hover:bg-[#edf2eb] text-[#25332d] border border-[#dce4db] text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#304b3d]" />
                          <span>{isFa ? 'خوانده شد' : 'Mark Read'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteContactMessage(msg.id)}
                        className="min-h-9 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isFa ? 'حذف' : 'Delete'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ADMIN TARGETED BROADCAST ANNOUNCEMENTS */}
      {activeTab === 'broadcast' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Broadcast Composer */}
          <form
            onSubmit={handleSendBroadcast}
            className="lg:col-span-5 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2.5 border-b border-[#eceee9] pb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf2eb] text-[#304b3d]">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-[#25332d]">
                  {isFa ? 'ارسال پیام همگانی (Broadcast)' : 'Send Broadcast Announcement'}
                </h4>
                <p className="text-[11px] text-[#64756d]">
                  {isFa
                    ? 'اطلاعیه به‌صورت آنی در پنل گروه انتخاب‌شده نمایش داده می‌شود.'
                    : 'Announcement appears immediately for the selected audience.'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#4c5e56] block">
                {isFa ? 'گروه هدف دریافت‌کننده پیام:' : 'Target Audience:'}
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      id: 'sellers',
                      fa: 'فقط همه فروشندگان',
                      en: 'All Sellers Only',
                      descFa: 'نمایش در بخش اطلاعیه و گفتگوی پنل تمام غرفه‌ها',
                    },
                    {
                      id: 'customers',
                      fa: 'فقط همه مشتریان',
                      en: 'All Customers Only',
                      descFa: 'نمایش در پنجره چت و پشتیبانی مشتریان (ویجت آنلاین)',
                    },
                    {
                      id: 'all',
                      fa: 'هر دو گروه — فروشندگان و مشتریان',
                      en: 'Both Sellers & Customers',
                      descFa: 'ارسال هم‌زمان به پنل همه غرفه‌ها و ویجت پشتیبانی مشتریان',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBroadcastScope(opt.id)}
                    className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
                      broadcastScope === opt.id
                        ? 'border-[#304b3d] bg-[#edf2eb]'
                        : 'border-[#dce4db] bg-[#fbfbf9] hover:border-[#bdd1c3]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[#25332d]">
                      <span>{isFa ? opt.fa : opt.en}</span>
                      {broadcastScope === opt.id && <CheckCircle2 className="w-4 h-4 text-[#304b3d]" />}
                    </div>
                    {isFa && <p className="text-[11px] text-[#64756d] mt-0.5">{opt.descFa}</p>}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[#4c5e56] block">
                {isFa ? 'عنوان کوتاه اطلاعیه (اختیاری):' : 'Short Title (Optional):'}
              </label>
              <input
                type="text"
                value={broadcastTitle}
                onChange={(e) => setBroadcastTitle(e.target.value)}
                placeholder={isFa ? 'مثلاً: اطلاعیه مهم به‌روزرسانی سیستم یا تخفیف ویژه' : 'Announcement title...'}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-[#4c5e56] block">
                {isFa ? 'متن پیام همگانی: *' : 'Broadcast Message: *'}
              </label>
              <textarea
                rows={4}
                value={broadcastText}
                onChange={(e) => setBroadcastText(e.target.value)}
                placeholder={isFa ? 'متن اطلاعیه خود را برای ارسال به گروه انتخاب‌شده بنویسید...' : 'Write your announcement...'}
                className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2.5 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] resize-none leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={!broadcastText.trim() || sendingBroadcast}
              className="w-full min-h-11 px-5 py-2.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Megaphone className="w-4 h-4" />
              <span>
                {sendingBroadcast
                  ? isFa
                    ? 'در حال ارسال همگانی...'
                    : 'Broadcasting...'
                  : isFa
                  ? 'ارسال پیام همگانی'
                  : 'Send Broadcast'}
              </span>
            </button>
          </form>

          {/* Broadcast History */}
          <div className="lg:col-span-7 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#eceee9] pb-3">
              <h4 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#304b3d]" />
                <span>{isFa ? 'تاریخچه پیام‌های همگانی ارسال‌شده' : 'Sent Broadcast History'}</span>
              </h4>
              <span className="text-xs font-bold text-[#64756d] tabular-nums">
                {broadcastMessages.length} {isFa ? 'اطلاعیه' : 'items'}
              </span>
            </div>

            {broadcastMessages.length === 0 ? (
              <div className="py-14 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl space-y-2">
                <Megaphone className="w-8 h-8 text-[#91ad98] mx-auto" />
                <p>{isFa ? 'هنوز پیام همگانی ارسال نشده است.' : 'No broadcast announcements sent yet.'}</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {broadcastMessages.map((b) => {
                  const scopeLabel =
                    b.broadcastScope === 'sellers'
                      ? isFa
                        ? 'فقط فروشندگان'
                        : 'Sellers'
                      : b.broadcastScope === 'customers'
                      ? isFa
                        ? 'فقط مشتریان'
                        : 'Customers'
                      : isFa
                      ? 'فروشندگان و مشتریان'
                      : 'All Groups';
                  return (
                    <div
                      key={b.id}
                      className="p-4 rounded-2xl border border-[#dce4db] bg-[#fbfbf9] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-[#edf2eb] border border-[#dce4db] text-[11px] font-bold text-[#304b3d]">
                            {scopeLabel}
                          </span>
                          {b.broadcastTitle && (
                            <span className="text-xs font-black text-[#25332d]">{b.broadcastTitle}</span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#73847b] tabular-nums">
                          {new Date(b.createdAt).toLocaleString(isFa ? 'fa-IR' : 'en-US', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-[#25332d] leading-relaxed whitespace-pre-wrap">{b.text}</p>
                      <div className="text-[11px] text-[#64756d]">
                        {isFa ? `ارسال‌شده توسط: ${b.senderName}` : `Sent by: ${b.senderName}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
