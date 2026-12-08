import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  Building2,
  CheckCircle2,
  Tag,
  FileText,
  Lock,
  ImageIcon,
  Upload,
  X,
  RefreshCw,
} from 'lucide-react';
import { UserProfile } from '../../../types/database';
import { uploadImageWithDetails } from '../../../utils/storageUploader';
import { INPUT_LIMITS, isSafeHttpOrRelativeUrl, sanitizeTypedInput } from '../../../utils/inputSanitizer';
import { showAppToast } from '../../common/Toast';

export interface SellerStoreSettingsSectionProps {
  isFa: boolean;
  user: UserProfile | null;
  maxImageSizeBytes: number;
  notifyAutoCompressIfOversized: (files: File[]) => void;
  updateSellerProfile: (updates: {
    companyLogo?: string;
    companySlogan?: string;
    companyDescription?: string;
  }) => Promise<void>;
}

export const SellerStoreSettingsSection: React.FC<SellerStoreSettingsSectionProps> = ({
  isFa,
  user,
  maxImageSizeBytes,
  notifyAutoCompressIfOversized,
  updateSellerProfile,
}) => {
  const [compLogo, setCompLogo] = useState(user?.companyLogo || '');
  const [compSlogan, setCompSlogan] = useState(user?.companySlogan || '');
  const [compDesc, setCompDesc] = useState(user?.companyDescription || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedBrandUrl, setCopiedBrandUrl] = useState(false);
  const compLogoFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      setCompLogo(user.companyLogo || '');
      setCompSlogan(user.companySlogan || '');
      setCompDesc(user.companyDescription || '');
    }
  }, [user]);

  const handleResetBrandForm = () => {
    if (user) {
      setCompLogo(user.companyLogo || '');
      setCompSlogan(user.companySlogan || '');
      setCompDesc(user.companyDescription || '');
      showAppToast({
        type: 'info',
        title: isFa ? 'تغییرات فرم بازنشانی شد.' : 'Form reset to saved values.',
      });
    }
  };

  const handleCopyBrandLink = () => {
    const slug = user?.uid || '';
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com';
    const fullUrl = `${baseUrl}/store/${encodeURIComponent(slug)}`;

    try {
      navigator.clipboard.writeText(fullUrl);
      setCopiedBrandUrl(true);
      setTimeout(() => setCopiedBrandUrl(false), 2500);
      showAppToast({
        type: 'success',
        title: isFa ? 'لینک اختصاصی فروشگاه کپی شد.' : 'Store URL copied to clipboard.',
      });
    } catch {
      // clipboard fallback
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    notifyAutoCompressIfOversized([file]);
    try {
      showAppToast({
        type: 'info',
        title: isFa ? 'در حال بهینه‌سازی و آپلود لوگوی برند...' : 'Optimizing & uploading brand logo...',
      });
      const result = await uploadImageWithDetails(file, `logo-${user?.uid || 'seller'}`, {
        maxBytes: maxImageSizeBytes,
      });
      setCompLogo(result.url);
      showAppToast({
        type: 'success',
        title: result.wasCompressed
          ? isFa
            ? 'لوگوی فروشگاه بهینه‌سازی و با موفقیت آپلود شد.'
            : 'Brand logo auto-compressed & uploaded.'
          : isFa
          ? 'لوگوی فروشگاه با موفقیت آپلود شد.'
          : 'Brand logo uploaded successfully.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در آپلود لوگو به فضای ابری' : 'Failed to upload brand logo.',
        message: err?.message,
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedLogo = compLogo.trim();
    if (cleanedLogo && (cleanedLogo.includes(':') || cleanedLogo.startsWith('/')) && !cleanedLogo.startsWith('data:image/') && !isSafeHttpOrRelativeUrl(cleanedLogo)) {
      showAppToast({
        type: 'error',
        title: isFa ? 'آدرس لوگوی واردشده معتبر نیست.' : 'Invalid logo URL.',
      });
      return;
    }

    setSavingProfile(true);
    try {
      await updateSellerProfile({
        companyLogo: sanitizeTypedInput(cleanedLogo, INPUT_LIMITS.url),
        companySlogan: sanitizeTypedInput(compSlogan, INPUT_LIMITS.title),
        companyDescription: sanitizeTypedInput(compDesc, INPUT_LIMITS.description, { multiline: true }),
      });
      showAppToast({
        type: 'success',
        title: isFa ? 'اطلاعات هویتی غرفه با موفقیت ذخیره شد.' : 'Store profile saved successfully.',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره‌سازی پروفایل' : 'Failed to save profile',
        message: err.message,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Current Registered Profile Summary */}
      <div className="lg:col-span-5 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#eceee9] pb-3">
          <div className="flex items-center gap-2 text-[#304b3d]">
            <ShieldCheck className="w-4 h-4" />
            <span className="text-xs font-black">{isFa ? 'کارت هویت رسمی فروشگاه' : 'Official Store Identity'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyBrandLink}
              className="min-h-9 px-2.5 py-1 rounded-lg bg-[#f7f6f2] border border-[#dce4db] text-[11px] font-bold text-[#25332d] hover:bg-[#edf2eb] flex items-center gap-1 cursor-pointer"
            >
              {copiedBrandUrl ? <Check className="w-3 h-3 text-[#285e3c]" /> : <Copy className="w-3 h-3" />}
              <span>{isFa ? 'کپی لینک' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (user?.uid) window.location.assign(`/store/${encodeURIComponent(user.uid)}`);
              }}
              className="min-h-9 px-2.5 py-1 rounded-lg bg-[#304b3d] text-[11px] font-bold text-white hover:bg-[#24392e] flex items-center gap-1 cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{isFa ? 'مشاهده غرفه' : 'Visit'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3.5">
          <div className="h-16 min-w-[64px] max-w-[140px] px-2 rounded-xl bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center shrink-0 overflow-hidden">
            {user?.companyLogo ? (
              user.companyLogo.startsWith('data:image') || user.companyLogo.startsWith('http') ? (
                <img src={user.companyLogo} alt="Logo" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-2xl">{user.companyLogo}</span>
              )
            ) : (
              <Building2 className="w-7 h-7 text-[#91ad98]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h4 className="text-sm font-black text-[#25332d] truncate">
                {user?.displayName || (isFa ? 'نام فروشگاه ثبت نشده' : 'Store Name Not Set')}
              </h4>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#304b3d] shrink-0" />
            </div>
            <div className="text-[11px] text-[#64756d] font-mono mt-0.5 truncate" dir="ltr">
              /{user?.displayNameEn || 'store'}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#f7f6f2] border border-[#eceee9] space-y-1">
          <div className="text-[11px] font-bold text-[#64756d] flex items-center gap-1">
            <Tag className="w-3.5 h-3.5 text-[#304b3d]" />
            <span>{isFa ? 'شعار برند:' : 'Slogan:'}</span>
          </div>
          <p className="text-xs text-[#25332d]">
            {user?.companySlogan ? `«${user.companySlogan}»` : isFa ? 'شعاری ثبت نشده است.' : 'No slogan yet.'}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-[#f7f6f2] border border-[#eceee9] space-y-1">
          <div className="text-[11px] font-bold text-[#64756d] flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-[#304b3d]" />
            <span>{isFa ? 'معرفی فروشگاه:' : 'Description:'}</span>
          </div>
          <p className="text-xs text-[#4c5e56] leading-relaxed">
            {user?.companyDescription || (isFa ? 'توضیحاتی ثبت نشده است.' : 'No description yet.')}
          </p>
        </div>
      </div>

      {/* Edit Form */}
      <div className="lg:col-span-7 rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#eceee9] pb-3">
          <h3 className="text-sm font-black text-[#25332d]">
            {isFa ? 'ویرایش مشخصات نمایشی غرفه' : 'Edit Brand Presentation'}
          </h3>
        </div>

        <div className="p-3.5 rounded-xl bg-[#f7f6f2] border border-[#dce4db] space-y-3">
          <div className="flex items-start gap-2 text-xs text-[#4c5e56]">
            <Lock className="w-4 h-4 text-[#304b3d] shrink-0 mt-0.5" />
            <span>
              {isFa
                ? 'نام فارسی و انگلیسی فروشگاه پس از ایجاد حساب کاربری غیرقابل تغییر توسط فروشنده است و فقط توسط مدیر کل سیستم ویرایش می‌شود.'
                : 'Store display name is locked after creation and can only be edited by a system administrator.'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#64756d] block">
                {isFa ? 'نام فروشگاه (فارسی - قفل‌شده)' : 'Store Name (Locked)'}
              </label>
              <input
                type="text"
                value={user?.displayName || ''}
                readOnly
                disabled
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#eceee9] px-3 py-2 text-xs text-[#4c5e56] cursor-not-allowed"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#64756d] block">
                {isFa ? 'شناسه انگلیسی فروشگاه (قفل‌شده)' : 'English Slug (Locked)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={user?.displayNameEn || ''}
                readOnly
                disabled
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#eceee9] px-3 py-2 text-xs text-[#4c5e56] font-mono cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-[#4c5e56] block">
              {isFa ? 'شعار تبلیغاتی برند:' : 'Brand Slogan:'}
            </label>
            <input
              type="text"
              maxLength={INPUT_LIMITS.title}
              value={compSlogan}
              onChange={(e) => setCompSlogan(sanitizeTypedInput(e.target.value, INPUT_LIMITS.title))}
              placeholder={isFa ? 'مثال: اصالت بافت و زیبایی فضای مدرن' : 'Your brand slogan...'}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'توضیحات و معرفی غرفه:' : 'About Your Store:'}
              </label>
              <span className="text-[11px] text-[#73847b] tabular-nums">
                {compDesc.length} / {INPUT_LIMITS.description} {isFa ? 'کاراکتر' : 'chars'}
              </span>
            </div>
            <textarea
              maxLength={INPUT_LIMITS.description}
              value={compDesc}
              onChange={(e) =>
                setCompDesc(sanitizeTypedInput(e.target.value, INPUT_LIMITS.description, { multiline: true }))
              }
              rows={4}
              placeholder={isFa ? 'معرفی کوتاهی از سابقه و ویژگی محصولات غرفه خود بنویسید...' : 'Describe your store...'}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3.5 py-2.5 text-xs text-[#25332d] focus:outline-none focus:border-[#304b3d] resize-none leading-relaxed"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-[#4c5e56] block">
              {isFa ? 'لوگوی فروشگاه (تصویر یا لینک):' : 'Store Logo (Upload or URL):'}
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <div className="h-11 min-w-[44px] max-w-[100px] px-2 rounded-xl bg-[#f7f6f2] border border-[#dce4db] flex items-center justify-center shrink-0 overflow-hidden">
                {compLogo ? (
                  compLogo.startsWith('data:image') || compLogo.startsWith('http') ? (
                    <img src={compLogo} alt="Preview" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-lg">{compLogo}</span>
                  )
                ) : (
                  <ImageIcon className="w-4 h-4 text-[#84958c]" />
                )}
              </div>

              <input
                type="text"
                maxLength={INPUT_LIMITS.url}
                value={compLogo}
                onChange={(e) => setCompLogo(sanitizeTypedInput(e.target.value, INPUT_LIMITS.url))}
                placeholder={isFa ? 'لینک لوگو یا ایموجی...' : 'Logo URL or emoji...'}
                className="flex-1 min-w-0 min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
              />

              <input
                type="file"
                ref={compLogoFileInputRef}
                onChange={handleLogoUpload}
                accept="image/*"
                className="hidden"
              />

              <button
                type="button"
                onClick={() => compLogoFileInputRef.current?.click()}
                className="min-h-10 px-3.5 py-2 rounded-xl bg-[#edf2eb] border border-[#dce4db] text-xs font-bold text-[#304b3d] hover:bg-[#dceade] flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{isFa ? 'آپلود' : 'Upload'}</span>
              </button>

              {compLogo && (
                <button
                  type="button"
                  onClick={() => setCompLogo('')}
                  className="min-h-10 min-w-10 flex items-center justify-center p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
                  aria-label={isFa ? 'حذف لوگو' : 'Remove logo'}
                  title={isFa ? 'حذف لوگو' : 'Remove logo'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#eceee9]">
            <button
              type="button"
              onClick={handleResetBrandForm}
              className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] text-xs font-bold text-[#4c5e56] hover:text-[#25332d] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isFa ? 'بازنشانی' : 'Reset'}</span>
            </button>

            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                {savingProfile
                  ? isFa
                    ? 'در حال ذخیره...'
                    : 'Saving...'
                  : isFa
                  ? 'ذخیره اطلاعات غرفه'
                  : 'Save Store Profile'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
