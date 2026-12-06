import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Phone, Mail, MapPin, X, BookOpen, Sparkles, Send, CheckCircle2, ShieldCheck, Heart, Layers, Eye, Lock, UserCheck, AlertCircle } from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';

interface AboutAndContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

export default function AboutAndContactModal({ isOpen, onClose, language }: AboutAndContactModalProps) {
  const isFa = language === 'fa';
  const { user, openAuthModal, magazineArticles } = useAuth();
  const { sendMessage } = useContactMessages();

  const [activeTab, setActiveTab] = useState<'about' | 'contact' | 'blog'>('about');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [blogCategoryFilter, setBlogCategoryFilter] = useState<string>('همه');
  const [blogSearchQuery, setBlogSearchQuery] = useState<string>('');

  // Lazy Loading & Pagination state (3 articles per page)
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalArticles, setTotalArticles] = useState<number>(0);
  const [loadingArticles, setLoadingArticles] = useState<boolean>(false);
  const [paginatedArticles, setPaginatedArticles] = useState<any[]>([]);

  React.useEffect(() => {
    if (activeTab === 'blog') {
      setLoadingArticles(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '3',
        category: blogCategoryFilter,
        search: blogSearchQuery
      });
      fetch(`/api/articles?${params.toString()}`)
        .then(res => res.json())
        .then(data => {
          if (data && data.status === 'success') {
            setPaginatedArticles(data.articles || []);
            setTotalPages(data.totalPages || 1);
            setTotalArticles(data.total || 0);
          }
        })
        .catch(err => console.warn('Error lazy loading articles:', err))
        .finally(() => setLoadingArticles(false));
    }
  }, [activeTab, page, blogCategoryFilter, blogSearchQuery, magazineArticles.length]);

  const handleCategoryChange = (cat: string) => {
    setBlogCategoryFilter(cat);
    setPage(1);
  };

  const handleSearchChange = (q: string) => {
    setBlogSearchQuery(q);
    setPage(1);
  };

  const [formSent, setFormSent] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [formData, setFormData] = useState({ name: user?.displayName || '', phone: '', email: user?.email || '', message: '' });

  if (!isOpen) return null;

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal(isFa ? 'برای ارسال پیام به پشتیبانی، ابتدا باید وارد حساب کاربری شوید.' : 'Please sign in to send support messages.');
      return;
    }

    if (!formData.message.trim()) {
      setErrorMsg(isFa ? 'لطفاً متن پیام خود را وارد کنید.' : 'Please enter your message.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await sendMessage({
        name: formData.name || user.displayName || 'کاربر',
        phone: formData.phone,
        email: formData.email || user.email,
        message: formData.message,
      });
      setFormSent(true);
      setFormData({ name: user.displayName || '', phone: '', email: user.email || '', message: '' });
      setTimeout(() => {
        setFormSent(false);
      }, 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'خطا در ارسال پیام');
    } finally {
      setIsSubmitting(false);
    }
  };

  const articles = [
    {
      id: 1,
      titleFa: 'راهنمای کامل انتخاب کاغذدیواری و پارکت با واقعیت افزوده (AR)',
      titleEn: 'Complete Guide to Wallpapers & Parquet with AR',
      categoryFa: 'راهنمای چیدمان',
      readTimeFa: '۵ دقیقه مطالعه',
      summaryFa: 'چگونه قبل از خرید کاغذدیواری و پارکت، با دوربین گوشی طرح و بافت دقیق آن را روی دیوار و کف خانه شبیه‌سازی کنیم؟',
      contentFa: `انتخاب پوشش مناسب برای دیوار و کف یکی از حساس‌ترین مراحل دکوراسیون داخلی است. با توسعه فناوری واقعیت افزوده (AR) و شبیه‌ساز سه‌بعدی dotVisionX، دیگر نیازی به حدس زدن نتیجه یا نگرانی از عدم هماهنگی رنگ‌ها نیست.

۱. اندازه‌گیری دقیق ابعاد با خط‌کش هوشمند AR
شبیه‌ساز dotVisionX به شما اجازه می‌دهد ابعاد فیزیکی هر محصول را به سانتی‌متر تنظیم کنید و بافت کاغذدیواری یا کاشی را با بندکشی دقیق مشاهده نمایید.

۲. تست نورپردازی روز، غروب و شب
یکی از برتری‌های پلتفرم dotVisionX، امکان تغییر نورپردازی محیط از روز به غروب و شب است تا تاثیر نور محیط روی جلوه بافت مشخص شود.

۳. پرو آنلاین با دوربین موبایل
با کلیک روی گزینه AR، می‌توانید طرح مورد نظر را مستقیماً روی دیوار واقعی منزل خود قرار داده و تصویر آن را با دوستان و طراح دکوراسیون به اشتراک بگذارید.`
    },
    {
      id: 2,
      titleFa: 'چگونه فرش مناسب دکوراسیون پذیرایی را آنلاین پرو کنیم؟',
      titleEn: 'How to Online Try-On the Perfect Rug for Living Room',
      categoryFa: 'خرید هوشمند فرش',
      readTimeFa: '۴ دقیقه مطالعه',
      summaryFa: 'تکنیک‌های سنجش ابعاد و رنگ فرش دستباف و ماشینی در سالن پذیرایی با شبیه‌ساز سه‌بعدی.',
      contentFa: `فرش به عنوان نقطه عطف دکوراسیون خانه‌های ایرانی محسوب می‌شود. تناسب ابعاد فرش با مبلمان و رنگ کف‌پوش اهمیت فوق‌العاده‌ای دارد.

تکنیک‌های کلیدی:
• رعایت فاصله حداقل ۳۰ سانتی‌متری فرش از پایه‌های مبل جهت ایجاد تعادل بصری.
• تست طرح‌های افشان و ترنج‌دار: فرش‌های ترنج‌دار مرکزیت بصری ایجاد می‌کنند و فرش‌های افشان محیط را بزرگتر نشان می‌دهند.
• استفاده از پرو هوشمند dotVisionX: بدون جابجا کردن وسایل، فرش مورد نظر را زیر پایه مبلمان شبیه‌سازی کنید.`
    },
    {
      id: 3,
      titleFa: 'مزایای دیوارپوش بتن اکسپوز و سنگ اسلب در دکوراسیون مدرن',
      titleEn: 'Exposed Concrete & Slab Stone Wall Panels Benefits',
      categoryFa: 'معماری مدرن',
      readTimeFa: '۶ دقیقه مطالعه',
      summaryFa: 'بررسی مقاومت، انعکاس نور و نحوه اجرای دیوارپوش‌های سنگی و بتنی با شبیه‌ساز سه بعدی.',
      contentFa: `دیوارپوش‌های بتن اکسپوز و اسلب‌های مرمر بزرگ، حس لوکس و مدرن به فضاهای اداری و مسکونی می‌بخشند.

ویژگی‌های برجسته:
• طول عمر بالا و نگهداری آسان
• قابلیت شبیه‌سازی رگه‌های سنگ و جلاپذیری صیقلی در آتلیه dotVisionX
• قابلیت بندکشی اختصاصی و چیدمان پترن‌های متنوع`
    }
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          dir={isFa ? 'rtl' : 'ltr'}
          className="npv-dialog relative w-full max-w-3xl bg-[#f7f6f2] border border-[#dce4db] rounded-3xl shadow-2xl overflow-hidden text-[#25332d] flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/80">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  {isFa ? 'مرکز اطلاعات dotVisionX | درباره ما، تماس و مجله' : 'dotVisionX Info Center | About, Contact & Blog'}
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-normal">
                    {isFa ? 'پلاتفرم واقعیت افزوده دکوراسیون' : 'AR Decor Platform'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isFa ? 'شبیه‌ساز تخصصی سه‌بعدی دیوارپوش، کفپوش و فرش' : 'Specialized 3D & AR Wall & Floor Visualizer'}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-800 bg-slate-950/40 text-xs font-semibold">
            <button
              onClick={() => { setActiveTab('about'); setSelectedArticleId(null); }}
              className={`px-4 py-2.5 rounded-t-xl border-b-2 transition-all flex items-center gap-2 ${
                activeTab === 'about'
                  ? 'border-amber-400 text-amber-400 bg-slate-800/60 font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Heart className="w-4 h-4 text-amber-400" />
              {isFa ? 'درباره ما (dotVisionX)' : 'About Us'}
            </button>

            <button
              onClick={() => { setActiveTab('contact'); setSelectedArticleId(null); }}
              className={`px-4 py-2.5 rounded-t-xl border-b-2 transition-all flex items-center gap-2 ${
                activeTab === 'contact'
                  ? 'border-amber-400 text-amber-400 bg-slate-800/60 font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Phone className="w-4 h-4 text-amber-400" />
              {isFa ? 'ارتباط با ما و پشتیبانی' : 'Contact Us'}
            </button>

            <button
              onClick={() => setActiveTab('blog')}
              className={`px-4 py-2.5 rounded-t-xl border-b-2 transition-all flex items-center gap-2 ${
                activeTab === 'blog'
                  ? 'border-amber-400 text-amber-400 bg-slate-800/60 font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              {isFa ? 'مجله راهنمای خرید و چیدمان' : 'Buyer Guides & Articles'}
            </button>
          </div>

          {/* Content Body */}
          <div className="p-6 overflow-y-auto flex-1 space-y-6">
            {/* ABOUT US TAB */}
            {activeTab === 'about' && (
              <div className="space-y-6">
                <div className="p-5 rounded-2xl bg-[#e8efe6] border border-[#dce4db] space-y-3">
                  <h4 className="text-sm font-black text-amber-400 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-400" />
                    {isFa ? 'داستان شکل‌گیری dotVisionX' : 'The dotVisionX Story'}
                  </h4>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {isFa
                      ? 'مجموعه تخصصی dotVisionX پیشگام در ارائه جدیدترین زیرساخت‌های هوشمند واقعیت افزوده (AR) و شبیه‌سازی سه‌بعدی آنلاین برای صنعت فرش، تابلوفرش، کاغذ دیواری، سنگ و کف‌پوش است. ما خلاء بین انتخاب انتزاعی محصول و جلوه واقعی آن در منزل خریدار را پر کرده‌ایم.'
                      : 'dotVisionX Visualizer is a pioneer in Augmented Reality (AR) and 3D simulation for carpets, tableau rugs, wallpapers, marble, and flooring.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <Layers className="w-6 h-6 text-amber-400" />
                    <h5 className="text-xs font-bold text-white">{isFa ? 'دقت فیزیکی بالا' : 'High Physical Precision'}</h5>
                    <p className="text-[11px] text-slate-400 leading-normal">
                      {isFa ? 'تنظیم دقیق ابعاد به سانتی‌متر، عرض بندکشی، چیدمان پترن و جلاپذیری بافت.' : 'Millimeter precision for grout widths, patterns, and surface glossiness.'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <Eye className="w-6 h-6 text-emerald-400" />
                    <h5 className="text-xs font-bold text-white">{isFa ? 'واقعیت افزوده (AR)' : 'Mobile Augmented Reality'}</h5>
                    <p className="text-[11px] text-slate-400 leading-normal">
                      {isFa ? 'پرو مستقیم محصول روی دیوار و کف خانه با دوربین گوشی بدون نیاز به نصب اپلیکیشن.' : 'Instant mobile AR camera projection on walls and floors.'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <ShieldCheck className="w-6 h-6 text-sky-400" />
                    <h5 className="text-xs font-bold text-white">{isFa ? 'زیرساخت سئو هوشمند' : 'Smart SEO Engine'}</h5>
                    <p className="text-[11px] text-slate-400 leading-normal">
                      {isFa ? 'سازگاری کامل با داده‌های ساختاریافته Schema.org، متاتگ‌های زنده و موتورهای جستجوی AI.' : 'Full Schema.org integration with live AI search engine crawling.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* CONTACT US TAB */}
            {activeTab === 'contact' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                    <Phone className="w-4 h-4" />
                    {isFa ? 'اطلاعات تماس و دفتر مرکزی' : 'Contact Details'}
                  </h4>

                  <div className="space-y-3 text-xs text-slate-300">
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-white">{isFa ? 'آدرس دفتر مرکزی:' : 'Address:'}</div>
                        <div className="text-slate-400 text-[11px] mt-0.5">
                          {isFa ? 'پارک علم و فناوری البرز، ساختمان شهدای دانشگاهی، طبقه ۴، dotVisionX' : 'Alborz Science & Technology Park, Building 4, dotVisionX'}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
                      <Phone className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-white">{isFa ? 'تلفن‌های پشتیبانی:' : 'Phone Numbers:'}</div>
                        <div className="text-slate-400 text-[11px] mt-0.5 font-mono dir-ltr">
                          09120630266 - | 09124991451
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-start gap-3">
                      <Mail className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-white">{isFa ? 'پست الکترونیک:' : 'Email Address:'}</div>
                        <div className="text-slate-400 text-[11px] mt-0.5 font-mono">
                          neginpardisvira@gmail.com 
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contact Form */}
                <form onSubmit={handleContactSubmit} className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3 relative">
                  <h4 className="text-xs font-bold text-white flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Send className="w-4 h-4 text-amber-400" />
                      {isFa ? 'ارسال پیام به تیم فنی و فروش' : 'Send us a Message'}
                    </span>
                    {user && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-normal flex items-center gap-1">
                        <UserCheck className="w-3 h-3" />
                        {user.displayName || user.email}
                      </span>
                    )}
                  </h4>

                  {!user ? (
                    <div className="p-6 rounded-xl bg-amber-500/10 border border-amber-500/30 text-center space-y-3 my-2">
                      <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/30">
                        <Lock className="w-5 h-5" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-amber-300">
                          {isFa ? 'نیاز به ورود به حساب کاربری' : 'Sign In Required'}
                        </h5>
                        <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                          {isFa
                            ? 'جهت ثبت و پیگیری هوشمند پیام پشتیبانی و احراز هویت فرستنده، ابتدا باید وارد حساب کاربری خود شوید.'
                            : 'To submit a support message and track responses, please sign in to your account first.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAuthModal(isFa ? 'برای ارسال پیام به پشتیبانی، ابتدا وارد حساب کاربری شوید.' : 'Please sign in to send messages.')}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow-lg shadow-amber-500/20"
                      >
                        {isFa ? 'ورود / ثبت‌نام در پلاتفرم' : 'Sign In / Register'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="text-[11px] text-slate-400 bg-slate-900/90 p-2 rounded-lg border border-slate-800">
                        {isFa
                          ? `فرستنده: ${user.displayName || 'کاربر همکار'} (${user.email})`
                          : `Sender: ${user.displayName || 'Partner User'} (${user.email})`}
                      </div>

                      <div>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          placeholder={isFa ? 'نام و نام خانوادگی' : 'Full Name'}
                          className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl focus:outline-none focus:border-amber-500/50 text-slate-100 placeholder-slate-500"
                        />
                      </div>

                      <div>
                        <input
                          type="text"
                          required
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                          placeholder={isFa ? 'شماره تماس / واتساپ' : 'Phone Number'}
                          className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl focus:outline-none focus:border-amber-500/50 text-slate-100 placeholder-slate-500"
                        />
                      </div>

                      <div>
                        <textarea
                          required
                          rows={3}
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          placeholder={isFa ? 'متن پیام یا سوال خود را بنویسید...' : 'Your message...'}
                          className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl focus:outline-none focus:border-amber-500/50 text-slate-100 placeholder-slate-500 resize-none"
                        />
                      </div>

                      {errorMsg && (
                        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      {formSent && (
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>{isFa ? 'پیام شما با موفقیت ثبت گردید و برای مدیر سیستم ارسال شد.' : 'Message sent successfully to admin!'}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors disabled:opacity-50"
                      >
                        {isSubmitting ? (isFa ? 'در حال ثبت...' : 'Sending...') : (isFa ? 'ارسال پیام پشتیبانی' : 'Send Message')}
                      </button>
                    </>
                  )}
                </form>
              </div>
            )}

            {/* BLOG & BUYER GUIDES TAB */}
            {activeTab === 'blog' && (
              <div className="space-y-4">
                {selectedArticleId === null ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <span className="font-bold text-amber-400 flex items-center gap-2">
                        <BookOpen className="w-4 h-4" />
                        {isFa ? 'مجله راهنمای خرید و چیدمان دکوراسیون (سرور DB & Lazy Load)' : 'Decoration Buyer Magazine (Server DB & Lazy Loaded)'}
                      </span>
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="bg-amber-500/10 text-amber-300 px-2 py-0.5 rounded border border-amber-500/20 font-mono">
                          {totalArticles} {isFa ? 'مقاله در دیتابیس' : 'Articles'}
                        </span>
                        <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                          {isFa ? '۳ مقاله در صفحه' : '3 / page'}
                        </span>
                      </div>
                    </div>

                    {/* Category Filter Pills & Search */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                        {['همه', 'راهنمای چیدمان', 'خرید هوشمند فرش', 'معماری مدرن', 'تکنولوژی و AR'].map((cat) => (
                          <button
                            key={cat}
                            onClick={() => handleCategoryChange(cat)}
                            className={`px-3 py-1.5 rounded-xl font-medium shrink-0 transition-colors ${
                              blogCategoryFilter === cat
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      <input
                        type="text"
                        value={blogSearchQuery}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder={isFa ? 'جستجو در مقالات سرور...' : 'Search server articles...'}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400 sm:w-48 placeholder-slate-500"
                      />
                    </div>

                    {/* Lazy Loaded Articles Grid (3 items per page) */}
                    {loadingArticles ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 min-h-[180px]">
                        {[1, 2, 3].map((n) => (
                          <div key={n} className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/80 animate-pulse space-y-3">
                            <div className="w-full h-24 bg-slate-800 rounded-lg"></div>
                            <div className="w-3/4 h-3 bg-slate-800 rounded"></div>
                            <div className="w-1/2 h-2 bg-slate-800 rounded"></div>
                          </div>
                        ))}
                      </div>
                    ) : paginatedArticles.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-xs bg-slate-950/50 rounded-xl border border-slate-800">
                        {isFa ? 'هیچ مقاله‌ای یافت نشد.' : 'No articles found.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {paginatedArticles.map((art) => (
                          <div
                            key={art.id}
                            onClick={() => setSelectedArticleId(art.id)}
                            className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-amber-500/40 transition-all cursor-pointer space-y-2.5 flex flex-col justify-between group"
                          >
                            <div className="space-y-2">
                              <div className="relative h-28 rounded-lg overflow-hidden bg-slate-900 border border-slate-800">
                                <img
                                  src={art.coverImage || 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=600'}
                                  alt={art.titleFa}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                                {art.isAiGenerated && (
                                  <span className="absolute top-2 left-2 text-[9px] bg-amber-500/90 text-slate-950 font-bold px-1.5 py-0.5 rounded shadow flex items-center gap-1">
                                    <Sparkles className="w-2.5 h-2.5" />
                                    Gemini AI
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span className="text-amber-400 font-semibold">{art.categoryFa}</span>
                                <span>{art.readTimeFa || '۵ دقیقه'}</span>
                              </div>

                              <h5 className="text-xs font-bold text-white leading-snug group-hover:text-amber-300 transition-colors">
                                {art.titleFa}
                              </h5>

                              <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                                {art.summaryFa}
                              </p>
                            </div>

                            <div className="text-[11px] text-amber-400 font-bold flex items-center justify-between pt-2 border-t border-slate-800/60">
                              <span>{isFa ? 'مطالعه مقاله کامل' : 'Read Article'}</span>
                              <span className="text-[10px] text-slate-500 font-mono">{art.publishedAt}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Pagination Controls (3 per page) */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                        <button
                          onClick={() => setPage(p => Math.max(1, p - 1))}
                          disabled={page <= 1 || loadingArticles}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 hover:bg-slate-800 disabled:opacity-40 font-medium"
                        >
                          {isFa ? '← صفحه قبل' : '← Previous'}
                        </button>

                        <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
                          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                            <button
                              key={pNum}
                              onClick={() => setPage(pNum)}
                              className={`w-7 h-7 rounded-lg transition-colors font-bold ${
                                page === pNum
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              {pNum}
                            </button>
                          ))}
                        </div>

                        <button
                          onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                          disabled={page >= totalPages || loadingArticles}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 hover:bg-slate-800 disabled:opacity-40 font-medium"
                        >
                          {isFa ? 'صفحه بعد →' : 'Next →'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <button
                      onClick={() => setSelectedArticleId(null)}
                      className="text-xs text-amber-400 font-bold hover:underline flex items-center gap-1"
                    >
                      ← {isFa ? 'بازگشت به مجله و لیست مقالات' : 'Back to Magazine'}
                    </button>

                    {(() => {
                      const art = paginatedArticles.find(a => a.id === selectedArticleId) || magazineArticles.find(a => a.id === selectedArticleId);
                      if (!art) return null;
                      return (
                        <div className="p-5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-4 max-h-[420px] overflow-y-auto">
                          <div className="border-b border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                                  {art.categoryFa}
                                </span>
                                {art.isAiGenerated && (
                                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                                    <Sparkles className="w-3 h-3" />
                                    تولیدشده توسط Gemini AI
                                  </span>
                                )}
                              </div>
                              <h3 className="text-sm font-bold text-white mt-2 leading-snug">{art.titleFa}</h3>
                            </div>

                            <div className="text-[10px] text-slate-400 font-mono shrink-0">
                              {art.publishedAt}
                            </div>
                          </div>

                          <img
                            src={art.coverImage || 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=800'}
                            alt={art.titleFa}
                            className="w-full h-48 object-cover rounded-xl border border-slate-800"
                          />

                          {art.targetKeywords && art.targetKeywords.length > 0 && (
                            <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-amber-300 flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-400">{isFa ? 'کلمات کلیدی سئو:' : 'SEO Keywords:'}</span>
                              {art.targetKeywords.map((kw: string, i: number) => (
                                <span key={i} className="bg-amber-500/10 px-2 py-0.5 rounded text-[10px]">
                                  #{kw}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                            {art.contentFa}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
