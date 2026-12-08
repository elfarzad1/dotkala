import React, { useEffect, useRef, useState } from 'react';
import { Check, Edit, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { HeroSlide, HeroSlideTargetType } from '../../../types/database';
import { uploadImageWithDetails } from '../../../utils/storageUploader';
import {
  HERO_PRESET_IMAGES,
  buildHeroGradientOverlay,
  resolveHeroSlideImage,
} from '../../../utils/heroSlides';
import { INPUT_LIMITS, sanitizeTypedInput } from '../../../utils/inputSanitizer';
import { requestAppConfirm } from '../../common/Toast';

interface AdminHeroTabProps {
  isFa: boolean;
  onFeedback: (msg: string, isError?: boolean) => void;
}

export default function AdminHeroTab({ isFa, onFeedback }: AdminHeroTabProps) {
  const { categories, heroSlides, createHeroSlide, updateHeroSlide, deleteHeroSlide } = useAuth();

  const [bannerEditorMode, setBannerEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerDescription, setBannerDescription] = useState('');
  const [bannerActionEnabled, setBannerActionEnabled] = useState(true);
  const [bannerActionLabel, setBannerActionLabel] = useState('مشاهده');
  const [bannerTargetType, setBannerTargetType] = useState<HeroSlideTargetType>('category');
  const [bannerTargetValue, setBannerTargetValue] = useState('categories');
  const [bannerImageUrl, setBannerImageUrl] = useState('preset:beige');
  const [bannerSelectedFile, setBannerSelectedFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [bannerOverlayEnabled, setBannerOverlayEnabled] = useState(true);
  const [bannerOverlayColor, setBannerOverlayColor] = useState('#14271e');
  const [bannerSortOrder, setBannerSortOrder] = useState<number>(1);
  const [bannerIsActive, setBannerIsActive] = useState(true);
  const [bannerSaving, setBannerSaving] = useState(false);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
    };
  }, [bannerPreviewUrl]);

  const openCreateBannerForm = () => {
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setEditingBannerId(null);
    setBannerTitle('');
    setBannerDescription('');
    setBannerActionEnabled(true);
    setBannerActionLabel('مشاهده');
    setBannerTargetType('category');
    setBannerTargetValue('categories');
    setBannerImageUrl('preset:beige');
    setBannerSelectedFile(null);
    setBannerPreviewUrl(null);
    setBannerOverlayEnabled(true);
    setBannerOverlayColor('#14271e');
    setBannerSortOrder(heroSlides.length + 1);
    setBannerIsActive(true);
    setBannerEditorMode('create');
  };

  const openEditBannerForm = (slide: HeroSlide) => {
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setEditingBannerId(slide.id);
    setBannerTitle(slide.title);
    setBannerDescription(slide.description || '');
    setBannerActionEnabled(slide.actionEnabled !== false);
    setBannerActionLabel(slide.actionLabel || 'مشاهده');
    setBannerTargetType(slide.targetType || 'category');
    setBannerTargetValue(slide.targetValue || 'categories');
    setBannerImageUrl(slide.imageUrl || 'preset:beige');
    setBannerSelectedFile(null);
    setBannerPreviewUrl(null);
    setBannerOverlayEnabled(slide.overlayEnabled !== false);
    setBannerOverlayColor(slide.overlayColor || '#14271e');
    setBannerSortOrder(slide.sortOrder ?? 1);
    setBannerIsActive(slide.isActive !== false);
    setBannerEditorMode('edit');
  };

  const handleBannerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(bannerPreviewUrl);
    }
    setBannerSelectedFile(file);
    setBannerPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = sanitizeTypedInput(bannerTitle, { maxLength: INPUT_LIMITS.heroTitle }).trim();
    if (!cleanTitle) {
      onFeedback(isFa ? 'عنوان بنر نمی‌تواند خالی باشد.' : 'Banner title is required.', true);
      return;
    }

    setBannerSaving(true);
    try {
      let finalImage = bannerImageUrl.trim();
      if (bannerSelectedFile) {
        const uploadRes = await uploadImageWithDetails(
          bannerSelectedFile,
          `hero-banner-${bannerSortOrder || 1}`
        );
        finalImage = uploadRes.url;
      }

      if (!finalImage || finalImage.startsWith('data:') || finalImage.startsWith('blob:')) {
        onFeedback(
          isFa
            ? 'لطفاً تصویر بنر را آپلود کنید یا از گالری پیش‌فرض انتخاب نمایید.'
            : 'Please select or upload a banner image.',
          true
        );
        return;
      }

      const payload: Omit<HeroSlide, 'id' | 'createdAt'> = {
        label: '',
        title: cleanTitle,
        description: sanitizeTypedInput(bannerDescription, {
          maxLength: INPUT_LIMITS.heroDescription,
        }).trim(),
        actionEnabled: bannerActionEnabled,
        actionLabel: bannerActionEnabled
          ? sanitizeTypedInput(bannerActionLabel, { maxLength: INPUT_LIMITS.heroAction }).trim() ||
            'مشاهده'
          : '',
        targetType: bannerTargetType,
        targetValue:
          bannerTargetType === 'studio'
            ? 'studio'
            : bannerTargetType === 'premade-decor'
              ? 'premade-decor'
              : sanitizeTypedInput(bannerTargetValue, { maxLength: INPUT_LIMITS.url }).trim() ||
                'categories',
        imageUrl: finalImage,
        overlayEnabled: bannerOverlayEnabled,
        overlayColor: bannerOverlayColor || '#14271e',
        sortOrder: Number(bannerSortOrder) || 1,
        isActive: bannerIsActive,
      };

      if (bannerEditorMode === 'create') {
        await createHeroSlide(payload);
        onFeedback(isFa ? 'اسلاید جدید بنر با موفقیت ثبت شد.' : 'Hero slide created.');
      } else if (bannerEditorMode === 'edit' && editingBannerId) {
        await updateHeroSlide(editingBannerId, payload);
        onFeedback(isFa ? 'اسلاید بنر بروزرسانی شد.' : 'Hero slide updated.');
      }

      if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bannerPreviewUrl);
      }
      setBannerSelectedFile(null);
      setBannerPreviewUrl(null);
      setBannerEditorMode('closed');
      setEditingBannerId(null);
    } catch (err: any) {
      onFeedback(err?.message || (isFa ? 'خطا در ذخیره اسلاید بنر' : 'Failed to save hero slide'), true);
    } finally {
      setBannerSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
          <div>
            <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#304b3d]" />
              <span>
                {isFa
                  ? 'مدیریت اسلایدر صفحه دکوراسیون و دکمه اقدام بنرها (DecorHero)'
                  : 'Dynamic Decor Hero Slider & CTA Manager'}
              </span>
            </h3>
            <p className="text-xs text-[#64756d] mt-0.5">
              {isFa
                ? 'تصاویر بنر، عنوان، فعال/محو بودن دکمه روی بنر، لینک مقصد دکمه و گرادیانت را کنترل کنید.'
                : 'Control banner slides, action button visibility/fade, link target, images, and gradient overlays.'}
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateBannerForm}
            className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isFa ? 'افزودن اسلاید جدید' : 'Add New Slide'}</span>
          </button>
        </div>

        {bannerEditorMode !== 'closed' && (
          <form
            onSubmit={handleSaveBanner}
            className="rounded-2xl border border-[#bdd1c3] bg-[#f7f6f2] p-4 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#dce4db]">
              <h4 className="text-xs font-black text-[#25332d]">
                {bannerEditorMode === 'create'
                  ? isFa
                    ? 'ایجاد اسلاید بنر جدید'
                    : 'Create New Hero Slide'
                  : isFa
                    ? `ویرایش اسلاید: ${bannerTitle}`
                    : `Edit Slide: ${bannerTitle}`}
              </h4>
              <button
                type="button"
                aria-label={isFa ? 'بستن فرم' : 'Close form'}
                onClick={() => {
                  setBannerEditorMode('closed');
                  setEditingBannerId(null);
                }}
                className="p-1.5 rounded-lg text-[#64756d] hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Hero Preview (clean, without redundant eyebrow badge/pause UI) */}
            <div className="relative isolate min-h-[210px] overflow-hidden rounded-2xl bg-[#263c35] border border-[#dce4db]">
              <img
                src={bannerPreviewUrl || resolveHeroSlideImage(bannerImageUrl)}
                alt=""
                className="absolute inset-0 w-full h-full object-cover"
              />
              {bannerOverlayEnabled && (
                <div
                  className="absolute inset-0"
                  style={{ background: buildHeroGradientOverlay(bannerOverlayColor) }}
                />
              )}
              <div className="relative flex min-h-[210px] flex-col justify-center px-6 py-6 text-white">
                <div className="max-w-lg space-y-2.5">
                  <div className="text-xl font-black leading-snug">
                    {bannerTitle || (isFa ? 'عنوان پیش‌نمایش بنر' : 'Banner Title Preview')}
                  </div>
                  {bannerDescription && (
                    <p className="text-xs text-white/85 leading-relaxed">{bannerDescription}</p>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[11px] font-bold text-[#263c35] transition-opacity duration-300 ${
                      bannerActionEnabled ? 'opacity-100' : 'opacity-20 line-through'
                    }`}
                  >
                    {bannerActionLabel || (isFa ? 'مشاهده' : 'Explore')}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#4c5e56]">
                  {isFa ? 'عنوان اصلی بنر *' : 'Slide Title *'}
                </span>
                <input
                  type="text"
                  required
                  maxLength={INPUT_LIMITS.heroTitle}
                  value={bannerTitle}
                  onChange={(e) =>
                    setBannerTitle(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.heroTitle }))
                  }
                  placeholder={isFa ? 'دنیایی از طرح‌ها، برای فضای زندگی شما' : 'Banner headline'}
                  className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 items-end">
                <label className="space-y-1 block">
                  <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'ترتیب' : 'Order'}</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={bannerSortOrder}
                    onChange={(e) => setBannerSortOrder(Number(e.target.value) || 1)}
                    className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] tabular-nums"
                  />
                </label>

                <label className="flex items-center gap-2 min-h-10 px-3 rounded-xl border border-[#dce4db] bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bannerIsActive}
                    onChange={(e) => setBannerIsActive(e.target.checked)}
                  />
                  <span className="text-xs font-bold text-[#25332d]">
                    {isFa ? 'اسلاید فعال' : 'Slide Active'}
                  </span>
                </label>
              </div>
            </div>

            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'توضیح زیر عنوان (اختیاری)' : 'Description'}
              </span>
              <textarea
                rows={2}
                maxLength={INPUT_LIMITS.heroDescription}
                value={bannerDescription}
                onChange={(e) =>
                  setBannerDescription(
                    sanitizeTypedInput(e.target.value, {
                      maxLength: INPUT_LIMITS.heroDescription,
                      allowNewlines: true,
                    })
                  )
                }
                className="w-full rounded-xl border border-[#dce4db] bg-white px-3 py-2 text-xs text-[#25332d] resize-none"
              />
            </label>

            {/* CTA Toggle + Destination Controls */}
            <div className="rounded-xl border border-[#dce4db] bg-white p-4 space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs font-black text-[#25332d] block">
                    {isFa ? 'نمایش دکمه روی بنر' : 'Enable CTA Button on Banner'}
                  </span>
                  <span className="text-[11px] text-[#64756d]">
                    {bannerActionEnabled
                      ? isFa
                        ? 'دکمه فعال است و به مسیر یا دسته‌بندی مشخص‌شده در زیر لینک می‌شود.'
                        : 'CTA button is visible and links to the configured destination.'
                      : isFa
                        ? 'تیک برداشته شد: دکمه روی این اسلاید در صفحه اصلی محو می‌شود.'
                        : 'Disabled: button is faded out / hidden on the storefront banner.'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={bannerActionEnabled}
                  onChange={(e) => setBannerActionEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#304b3d]"
                />
              </label>

              {bannerActionEnabled && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#eceee9]">
                  <label className="space-y-1 block">
                    <span className="text-xs font-bold text-[#4c5e56]">
                      {isFa ? 'متن دکمه CTA *' : 'Action Button Label *'}
                    </span>
                    <input
                      type="text"
                      required={bannerActionEnabled}
                      maxLength={INPUT_LIMITS.heroAction}
                      value={bannerActionLabel}
                      onChange={(e) =>
                        setBannerActionLabel(
                          sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.heroAction })
                        )
                      }
                      className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-xs font-bold text-[#4c5e56]">
                      {isFa ? 'نوع مقصد لینک دکمه' : 'Link Destination Type'}
                    </span>
                    <select
                      value={bannerTargetType}
                      onChange={(e) => {
                        const nextType = e.target.value as HeroSlideTargetType;
                        setBannerTargetType(nextType);
                        if (nextType === 'studio') setBannerTargetValue('studio');
                        else if (nextType === 'premade-decor') setBannerTargetValue('premade-decor');
                        else if (nextType === 'category') setBannerTargetValue('categories');
                        else setBannerTargetValue('/dotkala/dotvisionx');
                      }}
                      className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
                    >
                      <option value="category">{isFa ? 'دسته‌بندی / ویترین محصولات' : 'Category / Catalog'}</option>
                      <option value="premade-decor">{isFa ? 'دکور آماده (چیدمان فرش)' : 'Premade Decor'}</option>
                      <option value="studio">{isFa ? 'آتلیه انتخاب نهایی 3D / AR' : '3D / AR Studio'}</option>
                      <option value="url">{isFa ? 'مسیر یا لینک دلخواه' : 'Custom URL / Path'}</option>
                    </select>
                  </label>

                  {bannerTargetType === 'category' ? (
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'مقصد دسته‌بندی' : 'Target Category'}
                      </span>
                      <select
                        value={bannerTargetValue}
                        onChange={(e) => setBannerTargetValue(e.target.value)}
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d]"
                      >
                        <option value="categories">
                          {isFa ? 'بخش کل دسته‌بندی‌ها (#categories)' : 'All Categories Section'}
                        </option>
                        {categories.map((cat) => (
                          <option key={cat.slug} value={cat.slug}>
                            {isFa ? cat.nameFa : cat.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="space-y-1 block">
                      <span className="text-xs font-bold text-[#4c5e56]">
                        {isFa ? 'آدرس / مسیر لینک مقصد' : 'Target URL / Path'}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={INPUT_LIMITS.url}
                        disabled={bannerTargetType === 'studio' || bannerTargetType === 'premade-decor'}
                        value={bannerTargetValue}
                        onChange={(e) =>
                          setBannerTargetValue(
                            sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.url })
                          )
                        }
                        placeholder="/dotkala/dotvisionx/rug"
                        className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d] disabled:opacity-60"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Gradient & Image Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#25332d]">
                    {isFa ? 'تنظیم گرادیانت رنگی روی تصویر این بنر' : 'Per-Banner Gradient Overlay'}
                  </span>
                  <label className="flex items-center gap-2 text-xs font-bold text-[#304b3d] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bannerOverlayEnabled}
                      onChange={(e) => setBannerOverlayEnabled(e.target.checked)}
                    />
                    <span>
                      {bannerOverlayEnabled
                        ? isFa
                          ? 'گرادیانت روشن'
                          : 'Enabled'
                        : isFa
                          ? 'بدون گرادیانت'
                          : 'Disabled'}
                    </span>
                  </label>
                </div>

                {bannerOverlayEnabled && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-2 min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-2.5">
                      <input
                        type="color"
                        aria-label={isFa ? 'انتخاب رنگ گرادیانت' : 'Pick overlay color'}
                        value={bannerOverlayColor}
                        onChange={(e) => setBannerOverlayColor(e.target.value)}
                        className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        maxLength={20}
                        value={bannerOverlayColor}
                        onChange={(e) =>
                          setBannerOverlayColor(sanitizeTypedInput(e.target.value, { maxLength: 20 }))
                        }
                        className="w-20 bg-transparent text-xs font-mono text-[#25332d] focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {['#14271e', '#1e293b', '#3b241d', '#2b1f3a', '#0f172a'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setBannerOverlayColor(hex)}
                          aria-label={hex}
                          title={hex}
                          className={`w-6 h-6 rounded-full border cursor-pointer ${
                            bannerOverlayColor.toLowerCase() === hex
                              ? 'ring-2 ring-[#304b3d] border-white'
                              : 'border-[#dce4db]'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#25332d]">
                    {isFa ? 'تصویر پس‌زمینه بنر (آپلود محلی یا پیش‌فرض)' : 'Banner Image (Local Storage or Preset)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => bannerFileInputRef.current?.click()}
                    className="min-h-8 px-3 py-1 rounded-lg bg-[#304b3d] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isFa ? 'آپلود تصویر از سیستم' : 'Upload File'}</span>
                  </button>
                  <input
                    ref={bannerFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBannerFileChange}
                    className="hidden"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {Object.keys(HERO_PRESET_IMAGES).map((presetKey) => (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => {
                        if (bannerPreviewUrl && bannerPreviewUrl.startsWith('blob:')) {
                          URL.revokeObjectURL(bannerPreviewUrl);
                        }
                        setBannerSelectedFile(null);
                        setBannerPreviewUrl(null);
                        setBannerImageUrl(presetKey);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        !bannerSelectedFile && bannerImageUrl === presetKey
                          ? 'border-[#304b3d] bg-[#edf5ef] text-[#285e3c]'
                          : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56]'
                      }`}
                    >
                      {presetKey === 'preset:beige'
                        ? isFa
                          ? 'دکور بژ پیش‌فرض'
                          : 'Preset Beige'
                        : presetKey === 'preset:ivory'
                          ? isFa
                            ? 'دکور عاجی پیش‌فرض'
                            : 'Preset Ivory'
                          : isFa
                            ? 'دکور فیروزه‌ای پیش‌فرض'
                            : 'Preset Teal'}
                    </button>
                  ))}
                </div>

                {bannerSelectedFile ? (
                  <div className="text-[11px] font-bold text-[#285e3c]">
                    {isFa
                      ? `فایل آماده آپلود به Storage: ${bannerSelectedFile.name}`
                      : `Ready to upload: ${bannerSelectedFile.name}`}
                  </div>
                ) : (
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={INPUT_LIMITS.url}
                    value={bannerImageUrl}
                    onChange={(e) =>
                      setBannerImageUrl(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.url }))
                    }
                    placeholder="https://... or preset:beige"
                    className="w-full min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] font-mono text-[#25332d]"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#dce4db]">
              <button
                type="button"
                onClick={() => {
                  setBannerEditorMode('closed');
                  setEditingBannerId(null);
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={bannerSaving}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {bannerSaving
                    ? isFa
                      ? 'در حال ذخیره...'
                      : 'Saving...'
                    : isFa
                      ? 'ذخیره اسلاید بنر'
                      : 'Save Hero Slide'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Slides List */}
        <div className="space-y-2.5">
          {heroSlides.length > 0 ? (
            heroSlides.map((slide) => (
              <div
                key={slide.id}
                className="p-3.5 rounded-2xl border border-[#dce4db] bg-[#fbfbf9] flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-24 h-14 rounded-xl overflow-hidden shrink-0 border border-[#dce4db] bg-[#263c35]">
                    <img
                      src={resolveHeroSlideImage(slide.imageUrl)}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                    {slide.overlayEnabled !== false && (
                      <div
                        className="absolute inset-0"
                        style={{ background: buildHeroGradientOverlay(slide.overlayColor) }}
                      />
                    )}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#304b3d]">#{slide.sortOrder}</span>
                      <span className="font-black text-[#25332d]">{slide.title}</span>
                      {!slide.isActive && (
                        <span className="text-[11px] font-bold text-amber-700">
                          · {isFa ? 'غیرفعال' : 'Inactive'}
                        </span>
                      )}
                      {slide.actionEnabled === false && (
                        <span className="rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {isFa ? 'بدون دکمه (محو)' : 'CTA Hidden'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#64756d] flex flex-wrap items-center gap-3">
                      {slide.actionEnabled !== false && (
                        <>
                          <span>
                            {isFa ? 'دکمه:' : 'CTA:'} <strong>{slide.actionLabel || 'مشاهده'}</strong>
                          </span>
                          <span>
                            {isFa ? 'مقصد:' : 'Target:'}{' '}
                            <span className="font-mono">
                              {slide.targetType}:{slide.targetValue}
                            </span>
                          </span>
                        </>
                      )}
                      <span>
                        {slide.overlayEnabled !== false
                          ? isFa
                            ? `گرادیانت روشن (${slide.overlayColor})`
                            : `Gradient: ${slide.overlayColor}`
                          : isFa
                            ? 'بدون گرادیانت'
                            : 'No Gradient'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await updateHeroSlide(slide.id, { isActive: !slide.isActive });
                        onFeedback(
                          isFa
                            ? `اسلاید «${slide.title}» ${slide.isActive ? 'غیرفعال' : 'فعال'} شد.`
                            : `Slide ${slide.isActive ? 'hidden' : 'activated'}.`
                        );
                      } catch (err: any) {
                        onFeedback(err?.message || 'Error updating slide', true);
                      }
                    }}
                    className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      slide.isActive
                        ? 'border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c]'
                        : 'border-[#dce4db] bg-white text-[#64756d]'
                    }`}
                  >
                    {slide.isActive ? (isFa ? 'فعال' : 'Active') : isFa ? 'غیرفعال' : 'Hidden'}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditBannerForm(slide)}
                    className="min-h-9 px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#25332d] hover:border-[#304b3d] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                  </button>

                  <button
                    type="button"
                    aria-label={isFa ? 'حذف اسلاید' : 'Delete Slide'}
                    onClick={async () => {
                      const ok = await requestAppConfirm({
                        title: isFa ? 'حذف اسلاید بنر' : 'Delete Hero Slide',
                        message: isFa
                          ? `آیا از حذف اسلاید «${slide.title}» مطمئن هستید؟`
                          : `Delete slide "${slide.title}"?`,
                        confirmLabel: isFa ? 'حذف' : 'Delete',
                        cancelLabel: isFa ? 'انصراف' : 'Cancel',
                        isDanger: true,
                        isFa,
                      });
                      if (!ok) return;
                      try {
                        await deleteHeroSlide(slide.id);
                        onFeedback(isFa ? 'اسلاید بنر حذف شد.' : 'Hero slide deleted.');
                      } catch (err: any) {
                        onFeedback(err?.message || 'Error deleting slide', true);
                      }
                    }}
                    className="min-h-9 p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                    title={isFa ? 'حذف اسلاید' : 'Delete Slide'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
              {isFa ? 'هنوز بنری ثبت نشده است.' : 'No hero slides found.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
