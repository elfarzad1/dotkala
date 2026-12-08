import React, { useEffect, useRef, useState } from 'react';
import { Check, FileText, Globe, Mail, Phone, RotateCcw, Upload } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { SiteCmsSettings } from '../../../types/database';
import { DEFAULT_SITE_CMS_SETTINGS, resolveSiteBrandLogo } from '../../../utils/siteCms';
import { uploadImageWithDetails } from '../../../utils/storageUploader';
import { INPUT_LIMITS, sanitizeTypedInput } from '../../../utils/inputSanitizer';

interface AdminSiteCmsTabProps {
  isFa: boolean;
  onFeedback: (msg: string, isError?: boolean) => void;
}

export default function AdminSiteCmsTab({ isFa, onFeedback }: AdminSiteCmsTabProps) {
  const { siteSettings, updateSiteSettings } = useAuth();
  const [draft, setDraft] = useState<SiteCmsSettings>(() => ({ ...siteSettings }));
  const [selectedLogoFile, setSelectedLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft({ ...siteSettings });
  }, [siteSettings]);

  useEffect(() => {
    return () => {
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  const setField = <K extends keyof SiteCmsSettings>(
    key: K,
    raw: string,
    maxLength: number,
    allowNewlines = false
  ) => {
    const clean = sanitizeTypedInput(raw, { maxLength, allowNewlines });
    setDraft((prev) => ({ ...prev, [key]: clean }));
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreviewUrl);
    }
    setSelectedLogoFile(file);
    setLogoPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.brandNameFa.trim() || !draft.brandNameEn.trim()) {
      onFeedback(isFa ? 'نام فارسی و انگلیسی برند الزامی است.' : 'Brand names are required.', true);
      return;
    }

    setSaving(true);
    try {
      let nextLogoUrl = draft.logoUrl;
      if (selectedLogoFile) {
        const uploaded = await uploadImageWithDetails(selectedLogoFile, 'site-brand-logo');
        nextLogoUrl = uploaded.url;
      }

      const saved = await updateSiteSettings({
        ...draft,
        logoUrl: nextLogoUrl,
      });

      setDraft({ ...saved });
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
      setLogoPreviewUrl(null);
      setSelectedLogoFile(null);
      onFeedback(isFa ? 'تنظیمات برند، لوگو، درباره ما و تماس با ما ذخیره شد.' : 'Site CMS settings saved.');
    } catch (err: any) {
      onFeedback(err?.message || (isFa ? 'خطا در ذخیره تنظیمات سایت' : 'Failed to save site settings'), true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Brand Identity & Logo */}
      <section className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eceee9] pb-3">
          <div className="flex items-center gap-2 text-[#304b3d]">
            <Globe className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-black text-[#25332d]">
                {isFa ? 'تنظیمات برند، لوگو و شعار سایت' : 'Brand Identity, Logo & Slogan'}
              </h3>
              <p className="text-xs text-[#64756d]">
                {isFa
                  ? 'لوگو، نام و شعار پلتفرم در هدر، فوتر، ورود و صفحه محصول به‌صورت زنده به‌روزرسانی می‌شود.'
                  : 'Updates logo, brand title, and slogan live across header, footer, auth, and product pages.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(logoPreviewUrl);
              }
              setLogoPreviewUrl(null);
              setSelectedLogoFile(null);
              setDraft({ ...DEFAULT_SITE_CMS_SETTINGS });
            }}
            className="min-h-9 px-3 rounded-xl border border-[#dce4db] bg-[#f7f6f2] hover:bg-[#edf2eb] text-xs font-bold text-[#4c5e56] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isFa ? 'بازگشت به پیش‌فرض' : 'Reset Defaults'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4 rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-4 flex flex-col items-center gap-3 text-center">
            <img
              src={logoPreviewUrl || resolveSiteBrandLogo(draft)}
              alt={draft.brandNameFa || 'Brand Logo'}
              className="w-24 h-24 rounded-full object-cover border-2 border-[#304b3d]/30 bg-white shadow-xs"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="min-h-9 px-3.5 rounded-xl bg-[#304b3d] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isFa ? 'آپلود لوگوی جدید' : 'Upload Logo'}</span>
              </button>
              {draft.logoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
                      URL.revokeObjectURL(logoPreviewUrl);
                    }
                    setLogoPreviewUrl(null);
                    setSelectedLogoFile(null);
                    setDraft((p) => ({ ...p, logoUrl: '' }));
                  }}
                  className="min-h-9 px-3 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
                >
                  {isFa ? 'لوگوی پیش‌فرض' : 'Use Default'}
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoFileChange}
                className="hidden"
              />
            </div>
            {selectedLogoFile && (
              <span className="text-[11px] font-bold text-[#285e3c] truncate max-w-full">
                {selectedLogoFile.name}
              </span>
            )}
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'نام فارسی برند *' : 'Brand Name (FA) *'}
              </span>
              <input
                type="text"
                required
                maxLength={INPUT_LIMITS.brandName}
                value={draft.brandNameFa}
                onChange={(e) => setField('brandNameFa', e.target.value, INPUT_LIMITS.brandName)}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'نام انگلیسی برند *' : 'Brand Name (EN) *'}
              </span>
              <input
                type="text"
                dir="ltr"
                required
                maxLength={INPUT_LIMITS.brandName}
                value={draft.brandNameEn}
                onChange={(e) => setField('brandNameEn', e.target.value, INPUT_LIMITS.brandName)}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'شعار فارسی سایت' : 'Tagline / Slogan (FA)'}
              </span>
              <input
                type="text"
                maxLength={INPUT_LIMITS.slogan}
                value={draft.brandSloganFa}
                onChange={(e) => setField('brandSloganFa', e.target.value, INPUT_LIMITS.slogan)}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'شعار انگلیسی سایت' : 'Tagline / Slogan (EN)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.slogan}
                value={draft.brandSloganEn}
                onChange={(e) => setField('brandSloganEn', e.target.value, INPUT_LIMITS.slogan)}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
              />
            </label>
            <label className="space-y-1 block sm:col-span-2">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'یا لینک مستقیم تصویر لوگو (اختیاری)' : 'Or Direct Logo Image URL'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.url}
                value={draft.logoUrl}
                onChange={(e) => setField('logoUrl', e.target.value, INPUT_LIMITS.url)}
                placeholder="/media/uploads/logo.webp"
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-mono text-[#25332d]"
              />
            </label>
          </div>
        </div>
      </section>

      {/* About Page Settings */}
      <section className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 text-[#304b3d] border-b border-[#eceee9] pb-3">
          <FileText className="w-5 h-5" />
          <h3 className="text-sm font-black text-[#25332d]">
            {isFa ? 'محتوای صفحه درباره ما (/about)' : 'About Us Page Content (/about)'}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'تیتر بالای صفحه (FA)' : 'Eyebrow (FA)'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.shortLabel}
              value={draft.aboutHeroEyebrowFa}
              onChange={(e) => setField('aboutHeroEyebrowFa', e.target.value, INPUT_LIMITS.shortLabel)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'تیتر بالای صفحه (EN)' : 'Eyebrow (EN)'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.shortLabel}
              value={draft.aboutHeroEyebrowEn}
              onChange={(e) => setField('aboutHeroEyebrowEn', e.target.value, INPUT_LIMITS.shortLabel)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'عنوان اصلی صفحه درباره ما (FA)' : 'Hero Title (FA)'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.heroTitle}
              value={draft.aboutHeroTitleFa}
              onChange={(e) => setField('aboutHeroTitleFa', e.target.value, INPUT_LIMITS.heroTitle)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'عنوان اصلی صفحه درباره ما (EN)' : 'Hero Title (EN)'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.heroTitle}
              value={draft.aboutHeroTitleEn}
              onChange={(e) => setField('aboutHeroTitleEn', e.target.value, INPUT_LIMITS.heroTitle)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'متن معرفی درباره ما (FA)' : 'Hero Description (FA)'}</span>
            <textarea
              rows={3}
              maxLength={INPUT_LIMITS.cmsBody}
              value={draft.aboutHeroDescriptionFa}
              onChange={(e) => setField('aboutHeroDescriptionFa', e.target.value, INPUT_LIMITS.cmsBody, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'متن معرفی درباره ما (EN)' : 'Hero Description (EN)'}</span>
            <textarea
              rows={3}
              dir="ltr"
              maxLength={INPUT_LIMITS.cmsBody}
              value={draft.aboutHeroDescriptionEn}
              onChange={(e) => setField('aboutHeroDescriptionEn', e.target.value, INPUT_LIMITS.cmsBody, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'عنوان بخش همکاری (FA)' : 'Partner Title (FA)'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.heroTitle}
              value={draft.aboutPartnerTitleFa}
              onChange={(e) => setField('aboutPartnerTitleFa', e.target.value, INPUT_LIMITS.heroTitle)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'عنوان بخش همکاری (EN)' : 'Partner Title (EN)'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.heroTitle}
              value={draft.aboutPartnerTitleEn}
              onChange={(e) => setField('aboutPartnerTitleEn', e.target.value, INPUT_LIMITS.heroTitle)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'توضیح بخش همکاری (FA)' : 'Partner Description (FA)'}</span>
            <textarea
              rows={3}
              maxLength={INPUT_LIMITS.cmsBody}
              value={draft.aboutPartnerDescriptionFa}
              onChange={(e) => setField('aboutPartnerDescriptionFa', e.target.value, INPUT_LIMITS.cmsBody, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'توضیح بخش همکاری (EN)' : 'Partner Description (EN)'}</span>
            <textarea
              rows={3}
              dir="ltr"
              maxLength={INPUT_LIMITS.cmsBody}
              value={draft.aboutPartnerDescriptionEn}
              onChange={(e) => setField('aboutPartnerDescriptionEn', e.target.value, INPUT_LIMITS.cmsBody, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
        </div>
      </section>

      {/* Contact Page & Footer Settings */}
      <section className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 text-[#304b3d] border-b border-[#eceee9] pb-3">
          <Phone className="w-5 h-5" />
          <h3 className="text-sm font-black text-[#25332d]">
            {isFa ? 'اطلاعات تماس با ما (/contact) و فوتر سایت' : 'Contact Page (/contact) & Site Footer Info'}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'سرتیتر تماس با ما (FA)' : 'Contact Eyebrow (FA)'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.shortLabel}
              value={draft.contactHeroEyebrowFa}
              onChange={(e) => setField('contactHeroEyebrowFa', e.target.value, INPUT_LIMITS.shortLabel)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'سرتیتر تماس با ما (EN)' : 'Contact Eyebrow (EN)'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.shortLabel}
              value={draft.contactHeroEyebrowEn}
              onChange={(e) => setField('contactHeroEyebrowEn', e.target.value, INPUT_LIMITS.shortLabel)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'عنوان صفحه تماس با ما (FA)' : 'Contact Title (FA)'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.heroTitle}
              value={draft.contactHeroTitleFa}
              onChange={(e) => setField('contactHeroTitleFa', e.target.value, INPUT_LIMITS.heroTitle)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'عنوان صفحه تماس با ما (EN)' : 'Contact Title (EN)'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.heroTitle}
              value={draft.contactHeroTitleEn}
              onChange={(e) => setField('contactHeroTitleEn', e.target.value, INPUT_LIMITS.heroTitle)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'توضیح تماس با ما (FA)' : 'Contact Description (FA)'}</span>
            <textarea
              rows={2}
              maxLength={INPUT_LIMITS.cmsBody}
              value={draft.contactHeroDescriptionFa}
              onChange={(e) => setField('contactHeroDescriptionFa', e.target.value, INPUT_LIMITS.cmsBody, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'توضیح تماس با ما (EN)' : 'Contact Description (EN)'}</span>
            <textarea
              rows={2}
              dir="ltr"
              maxLength={INPUT_LIMITS.cmsBody}
              value={draft.contactHeroDescriptionEn}
              onChange={(e) => setField('contactHeroDescriptionEn', e.target.value, INPUT_LIMITS.cmsBody, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56] flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" />
              <span>{isFa ? 'ایمیل پشتیبانی و تماس' : 'Support Email'}</span>
            </span>
            <input
              type="email"
              dir="ltr"
              maxLength={INPUT_LIMITS.email}
              value={draft.contactEmail}
              onChange={(e) => setField('contactEmail', e.target.value, INPUT_LIMITS.email)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-mono text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'شماره‌های تماس' : 'Contact Phones'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.title}
              value={draft.contactPhones}
              onChange={(e) => setField('contactPhones', e.target.value, INPUT_LIMITS.title)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-mono text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'نشانی دفتر (FA)' : 'Office Address (FA)'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.address}
              value={draft.contactAddressFa}
              onChange={(e) => setField('contactAddressFa', e.target.value, INPUT_LIMITS.address)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'نشانی دفتر (EN)' : 'Office Address (EN)'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.address}
              value={draft.contactAddressEn}
              onChange={(e) => setField('contactAddressEn', e.target.value, INPUT_LIMITS.address)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'ساعات پاسخگویی (FA)' : 'Working Hours (FA)'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.title}
              value={draft.contactHoursFa}
              onChange={(e) => setField('contactHoursFa', e.target.value, INPUT_LIMITS.title)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'ساعات پاسخگویی (EN)' : 'Working Hours (EN)'}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={INPUT_LIMITS.title}
              value={draft.contactHoursEn}
              onChange={(e) => setField('contactHoursEn', e.target.value, INPUT_LIMITS.title)}
              className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'متن معرفی فوتر (FA)' : 'Footer Summary (FA)'}</span>
            <textarea
              rows={2}
              maxLength={300}
              value={draft.footerSummaryFa}
              onChange={(e) => setField('footerSummaryFa', e.target.value, 300, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'متن معرفی فوتر (EN)' : 'Footer Summary (EN)'}</span>
            <textarea
              rows={2}
              dir="ltr"
              maxLength={300}
              value={draft.footerSummaryEn}
              onChange={(e) => setField('footerSummaryEn', e.target.value, 300, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'یادداشت اعتماد فوتر (FA)' : 'Footer Trust Note (FA)'}</span>
            <textarea
              rows={2}
              maxLength={240}
              value={draft.footerTrustNoteFa}
              onChange={(e) => setField('footerTrustNoteFa', e.target.value, 240, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'یادداشت اعتماد فوتر (EN)' : 'Footer Trust Note (EN)'}</span>
            <textarea
              rows={2}
              dir="ltr"
              maxLength={240}
              value={draft.footerTrustNoteEn}
              onChange={(e) => setField('footerTrustNoteEn', e.target.value, 240, true)}
              className="w-full rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 py-2 text-xs text-[#25332d]"
            />
          </label>
        </div>

        <div className="flex items-center justify-end pt-3 border-t border-[#eceee9]">
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 px-6 py-2.5 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <Check className="w-4 h-4" />
            <span>
              {saving
                ? isFa
                  ? 'در حال ذخیره تنظیمات...'
                  : 'Saving Settings...'
                : isFa
                  ? 'ذخیره تنظیمات سایت و صفحات'
                  : 'Save Site CMS Settings'}
            </span>
          </button>
        </div>
      </section>
    </form>
  );
}
