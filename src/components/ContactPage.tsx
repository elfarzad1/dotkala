import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  UserCheck,
} from 'lucide-react';
import { Language } from '../types';
import { useAuthModal, useAuthSession, useCatalog } from '../contexts/AuthContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import { resolveSiteBrandLogo } from '../utils/siteCms';
import SEO from './SEO';
import TopHeaderTools from './TopHeaderTools';
import SiteFooter from './common/SiteFooter';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { INPUT_LIMITS, sanitizeTypedInput, hasDisruptivePattern } from '../utils/inputSanitizer';

interface ContactPageProps {
  language: Language;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

export default function ContactPage({ language, onNavigate, onOpenCart }: ContactPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const { siteSettings } = useCatalog();
  const { sendMessage } = useContactMessages();
  const brandLogoSrc = resolveSiteBrandLogo(siteSettings);
  const brandName = isFa ? siteSettings.brandNameFa : siteSettings.brandNameEn;

  const [formSent, setFormSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [formData, setFormData] = useState({
    name: user?.displayName || '',
    phone: user?.phoneNumber || '',
    email: user?.email || '',
    message: '',
  });

  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        name: prev.name || user.displayName || '',
        phone: prev.phone || user.phoneNumber || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [user]);

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای ارسال پیام به پشتیبانی، ابتدا باید وارد حساب کاربری شوید.'
          : 'Please sign in to send support messages.'
      );
      return;
    }

    if (user.isSuspended) {
      setErrorMsg(
        user.banReason
          ? `حساب کاربری شما مسدود شده است: ${user.banReason}`
          : isFa
          ? 'حساب کاربری شما توسط مدیریت مسدود شده و امکان ارسال پیام ندارد.'
          : 'Your account is suspended and cannot submit messages.'
      );
      return;
    }

    if (!formData.message.trim()) {
      setErrorMsg(isFa ? 'لطفاً متن پیام خود را وارد کنید.' : 'Please enter your message.');
      return;
    }

    if (
      hasDisruptivePattern(formData.name) ||
      hasDisruptivePattern(formData.message) ||
      hasDisruptivePattern(formData.email)
    ) {
      setErrorMsg(isFa ? 'کاراکترها یا الگوهای غیرمجاز در متن پیام وجود دارد.' : 'Invalid characters detected in form input.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await sendMessage({
        name: sanitizeTypedInput(formData.name, INPUT_LIMITS.name) || user.displayName || 'کاربر',
        phone: sanitizeTypedInput(formData.phone, INPUT_LIMITS.phone),
        email: sanitizeTypedInput(formData.email, INPUT_LIMITS.email) || user.email,
        message: sanitizeTypedInput(formData.message, INPUT_LIMITS.message, { multiline: true }),
      });
      setFormSent(true);
      setFormData({
        name: user.displayName || '',
        phone: user.phoneNumber || '',
        email: user.email || '',
        message: '',
      });
      setTimeout(() => setFormSent(false), 6000);
    } catch (err: any) {
      setErrorMsg(err?.message || (isFa ? 'خطا در ارسال پیام' : 'Failed to send message'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen flex flex-col bg-[#f7f6f2] text-[#25332d]">
      <SEO
        title={isFa ? 'تماس با ما و پشتیبانی | dotVisionX' : 'Contact & Support | dotVisionX'}
        description={
          isFa
            ? 'اطلاعات تماس رسمی، نشانی دفتر مرکزی پارک علم و فناوری البرز، تلفن‌های پشتیبانی و فرم ارتباط مستقیم با تیم فنی و فروش dotVisionX.'
            : 'Official dotVisionX contact details, office location, support hours, and direct messaging form.'
        }
        keywords={
          isFa
            ? ['تماس با dotVisionX', 'پشتیبانی شبیه‌ساز دکوراسیون', 'همکاری فروشندگان dotVisionX']
            : ['Contact dotVisionX', 'dotVisionX support', 'boutique partnership']
        }
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه اصلی' : 'Home', url: '/' },
          { name: isFa ? 'تماس با ما' : 'Contact Us', url: '/contact' },
        ]}
      />

      <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex shrink-0 items-center gap-2.5 text-sm font-black"
          >
            <img
              src={brandLogoSrc}
              alt={`لوگوی ${brandName}`}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#dce4db] shrink-0"
            />
            <span>
              {brandName}
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#617068]">
            <a href="/dotkala" onClick={(e) => handleLinkClick('/dotkala', e)} className="hover:text-[#25332d]">
              {isFa ? 'دات‌کالا' : 'Dotkala'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} />
            <a
              href="/dotkala"
              onClick={(e) => handleLinkClick('/dotkala', e)}
              className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#304b3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#243b2f]"
            >
              <span>{isFa ? 'دات‌کالا' : 'Dotkala'}</span>
              <ArrowLeft size={15} />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full flex-1 max-w-6xl px-5 pt-10 pb-12 sm:px-8 sm:pt-14 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-bold text-[#8a6f42]">
            {isFa ? siteSettings.contactHeroEyebrowFa : siteSettings.contactHeroEyebrowEn}
          </p>
          <h1 className="text-3xl sm:text-4xl font-black text-[#1f2d27]">
            {isFa ? siteSettings.contactHeroTitleFa : siteSettings.contactHeroTitleEn}
          </h1>
          <p className="text-sm leading-7 text-[#596960] whitespace-pre-line">
            {isFa ? siteSettings.contactHeroDescriptionFa : siteSettings.contactHeroDescriptionEn}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Contact Information Column */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-[24px] border border-[#dce4db] bg-white p-6 space-y-5">
              <h2 className="text-sm font-black text-[#25332d]">
                {isFa ? 'اطلاعات تماس و دفتر مرکزی' : 'Headquarters & Support Lines'}
              </h2>

              <div className="space-y-4 text-xs">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf3ed] text-[#304b3d]">
                    <MapPin size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#25332d]">{isFa ? 'نشانی دفتر مرکزی:' : 'Address:'}</p>
                    <p className="mt-1 leading-6 text-[#5d6e65]">
                      {isFa ? siteSettings.contactAddressFa : siteSettings.contactAddressEn}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf3ed] text-[#304b3d]">
                    <Phone size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#25332d]">{isFa ? 'تلفن‌های پشتیبانی:' : 'Phone Numbers:'}</p>
                    <p className="mt-1 font-mono text-[#5d6e65] tabular-nums" dir="ltr">
                      {siteSettings.contactPhones}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf3ed] text-[#304b3d]">
                    <Mail size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#25332d]">{isFa ? 'پست الکترونیک:' : 'Email:'}</p>
                    <a
                      href={`mailto:${siteSettings.contactEmail}`}
                      className="mt-1 inline-block font-mono text-[#304b3d] hover:underline"
                      dir="ltr"
                    >
                      {siteSettings.contactEmail}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf3ed] text-[#304b3d]">
                    <Clock size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#25332d]">{isFa ? 'ساعات پاسخگویی:' : 'Support Hours:'}</p>
                    <p className="mt-1 leading-6 text-[#5d6e65] tabular-nums">
                      {isFa ? siteSettings.contactHoursFa : siteSettings.contactHoursEn}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {user?.role !== 'admin' && user?.role !== 'seller' && (
              <div className="rounded-[24px] border border-[#dce4db] bg-[#edf2ea] p-6 space-y-3">
                <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
                  <MessageSquare size={17} className="text-[#304b3d]" />
                  <span>{isFa ? 'گفت‌وگوی آنلاین لحظه‌ای' : 'Live Support Chat'}</span>
                </h3>
                <p className="text-xs leading-6 text-[#52635a]">
                  {isFa
                    ? 'اگر سوال فوری درباره انتخاب طرح، ابعاد یا قیمت محصول دارید، می‌توانید همین الان در پنجره گفت‌وگو پیام بفرستید.'
                    : 'Need a quick answer about sizing, texture, or pricing? Open the live chat drawer.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      openAuthModal(
                        isFa
                          ? 'برای استفاده از گفت‌وگوی آنلاین ابتدا وارد حساب کاربری خود شوید.'
                          : 'Please sign in to open live chat.'
                      );
                      return;
                    }
                    window.dispatchEvent(new Event('npv-open-chat'));
                  }}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#304b3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#243b2f] cursor-pointer"
                >
                  <MessageSquare size={15} />
                  <span>{isFa ? 'باز کردن چت آنلاین' : 'Open Live Chat'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Contact Form Column */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleContactSubmit}
              className="rounded-[24px] border border-[#dce4db] bg-white p-6 sm:p-8 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eceee9] pb-4">
                <h2 className="text-base font-black text-[#25332d] flex items-center gap-2">
                  <Send size={17} className={`text-[#304b3d] ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال پیام به تیم فنی و فروش' : 'Send a Direct Message'}</span>
                </h2>
                {user && (
                  <span className="text-xs font-bold text-[#304b3d] flex items-center gap-1.5">
                    <UserCheck size={14} />
                    <span>{user.displayName || user.email}</span>
                  </span>
                )}
              </div>

              {!user ? (
                <div className="rounded-2xl border border-[#dce4db] bg-[#f7f6f2] p-7 text-center space-y-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf3ed] text-[#304b3d]">
                    <Lock size={20} />
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h3 className="text-sm font-black text-[#25332d]">
                      {isFa ? 'نیاز به ورود به حساب کاربری' : 'Sign In Required'}
                    </h3>
                    <p className="text-xs leading-6 text-[#5d6e65]">
                      {isFa
                        ? 'جهت ثبت پیام و امکان پیگیری پاسخ مدیریت در پنل کاربری، ابتدا وارد حساب خود شوید.'
                        : 'Please sign in so we can link your message and deliver replies to your account.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openAuthModal(
                        isFa
                          ? 'برای ارسال پیام به پشتیبانی، ابتدا وارد حساب کاربری شوید.'
                          : 'Please sign in to send messages.'
                      )
                    }
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#304b3d] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#243b2f] cursor-pointer"
                  >
                    <span>{isFa ? 'ورود / ثبت‌نام در پلتفرم' : 'Sign In / Register'}</span>
                  </button>
                </div>
              ) : user.isSuspended ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 space-y-2.5 text-rose-900">
                  <div className="flex items-center gap-2 text-sm font-black">
                    <Ban size={18} className="text-rose-600 shrink-0" />
                    <span>{isFa ? 'امکان ارسال پیام برای این حساب مسدود است' : 'Messaging Disabled for This Account'}</span>
                  </div>
                  <p className="text-xs leading-6 text-rose-800">
                    {user.banReason
                      ? `علت مسدودیت: ${user.banReason}`
                      : isFa
                      ? 'حساب کاربری شما توسط مدیریت مسدود شده است.'
                      : 'Your account has been suspended by administration.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'نام و نام خانوادگی' : 'Full Name'}
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={INPUT_LIMITS.name}
                        value={formData.name}
                        onChange={(e) =>
                          setFormData({ ...formData, name: sanitizeTypedInput(e.target.value, INPUT_LIMITS.name) })
                        }
                        placeholder={isFa ? 'مثلاً آرش کریمی' : 'Full Name'}
                        className="w-full min-h-11 rounded-xl border border-[#dce4db] bg-[#fafaf8] px-3.5 text-xs text-[#25332d] outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 focus:bg-white"
                      />
                    </label>

                    <label className="space-y-1.5 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'شماره تماس / واتساپ' : 'Phone Number'}
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={INPUT_LIMITS.phone}
                        value={formData.phone}
                        onChange={(e) =>
                          setFormData({ ...formData, phone: sanitizeTypedInput(e.target.value, INPUT_LIMITS.phone) })
                        }
                        placeholder={isFa ? '0912...' : 'Phone Number'}
                        dir="ltr"
                        className="w-full min-h-11 rounded-xl border border-[#dce4db] bg-[#fafaf8] px-3.5 text-xs text-[#25332d] outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 focus:bg-white text-right"
                      />
                    </label>
                  </div>

                  <label className="space-y-1.5 block">
                    <span className="text-xs font-bold text-[#4c5e56]">
                      {isFa ? 'ایمیل جهت دریافت پاسخ' : 'Email'}
                    </span>
                    <input
                      type="email"
                      maxLength={INPUT_LIMITS.email}
                      value={formData.email}
                      onChange={(e) =>
                        setFormData({ ...formData, email: sanitizeTypedInput(e.target.value, INPUT_LIMITS.email) })
                      }
                      placeholder="name@example.com"
                      dir="ltr"
                      className="w-full min-h-11 rounded-xl border border-[#dce4db] bg-[#fafaf8] px-3.5 text-xs text-[#25332d] outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 focus:bg-white text-right"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'متن پیام یا درخواست همکاری' : 'Message'}
                      </span>
                      <span className="text-[10px] font-mono text-[#78877e] tabular-nums">
                        {formData.message.length}/{INPUT_LIMITS.message}
                      </span>
                    </div>
                    <textarea
                      required
                      rows={5}
                      maxLength={INPUT_LIMITS.message}
                      value={formData.message}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          message: sanitizeTypedInput(e.target.value, INPUT_LIMITS.message, { multiline: true }),
                        })
                      }
                      placeholder={isFa ? 'شرح موضوع، سوال فنی یا درخواست خود را بنویسید...' : 'Write your message...'}
                      className="w-full rounded-xl border border-[#dce4db] bg-[#fafaf8] p-3.5 text-xs leading-6 text-[#25332d] outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 focus:bg-white resize-y"
                    />
                  </label>

                  {errorMsg && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
                      <AlertCircle size={16} className="text-rose-600 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {formSent && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
                      <span>
                        {isFa
                          ? 'پیام شما با موفقیت ثبت شد و برای بررسی به پنل مدیریت ارسال گردید.'
                          : 'Your message has been submitted successfully.'}
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#304b3d] px-7 py-2.5 text-xs font-bold text-white transition hover:bg-[#243b2f] disabled:opacity-50 cursor-pointer"
                  >
                    <Send size={15} className={isFa ? '-scale-x-100' : ''} />
                    <span>
                      {isSubmitting
                        ? isFa
                          ? 'در حال ارسال...'
                          : 'Sending...'
                        : isFa
                        ? 'ثبت و ارسال پیام'
                        : 'Send Message'}
                    </span>
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      </main>
      <SiteFooter language={language} onNavigate={onNavigate} />
    </div>
  );
}
