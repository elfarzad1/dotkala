import { formatPriceInput, priceDigits } from '../../utils/priceInput';
import React, { useState, useRef, useEffect } from 'react';
import { ProductItem, ProductSizeVariant, ProductStockStatus, ProductType } from '../../types/database';
import { useAuth } from '../../contexts/AuthContext';
import {
  allowedProductCategories,
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveProductOrderingRules,
} from '../../utils/productCategories';
import {
  getEffectiveStockStatus,
  getRenewalRemainingDays,
  isRenewableExpired,
} from '../../utils/productVisibility';
import { getMaterialsForCategory, getPredefinedTags } from '../../utils/hashtagHelper';
import { translateText } from '../../utils/translationHelper';
import { uploadImageWithDetails } from '../../utils/storageUploader';
import { Edit, X, Upload, Image as ImageIcon, Sparkles, Check, Trash2, Lock, Percent, Plus, Layers } from 'lucide-react';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { showAppToast } from '../common/Toast';
import {
  fromDateTimeLocalInput,
  getDiscountScheduleState,
  normalizeDiscountPercent,
  resolveEffectiveDiscount,
  toDateTimeLocalInput,
} from '../../utils/discount';
import { findDuplicateProductInStore } from '../../utils/productTitleUniqueness';
import {
  INPUT_LIMITS,
  sanitizeTypedInput,
  hasDisruptivePattern,
  isSafeHttpOrRelativeUrl,
} from '../../utils/inputSanitizer';

export interface EditProductModalProps {
  product: ProductItem;
  isFa: boolean;
  onClose: () => void;
  onSave: (productId: string, updates: Partial<ProductItem>) => Promise<void>;
  onDelete?: (productId: string) => Promise<void>;
  requirePrice?: boolean;
  lockApprovedImage?: boolean;
}

export function EditProductModal({
  product,
  isFa,
  onClose,
  onSave,
  onDelete,
  requirePrice = false,
  lockApprovedImage,
}: EditProductModalProps) {
  const { user, categories, storeCollections, products } = useAuth();
  const allowedCategories = allowedProductCategories(user, categories);
  const productSellerId = product.sellerId || user?.uid || '';
  const sellerStoreCollections = storeCollections
    .filter((c) => c.sellerId === productSellerId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const legacyCollectionTag =
    (product.tags || []).find((tag) => tag.startsWith('collection:'))?.slice('collection:'.length) || '';
  const matchedLegacyCol = sellerStoreCollections.find(
    (c) => c.nameFa === legacyCollectionTag || c.nameEn === legacyCollectionTag
  );

  const initialCategorySlug = getEffectiveProductCategorySlug(product, categories);
  const initialStockStatus = getEffectiveStockStatus(product);
  const [stockStatus, setStockStatus] = useState<ProductStockStatus>(initialStockStatus);
  const [titleFa, setTitleFa] = useState(product.titleFa || '');
  const [price, setPrice] = useState(product.price == null ? '' : String(product.price));
  const [titleEn, setTitleEn] = useState(product.titleEn || '');
  const [descFa, setDescFa] = useState(product.descriptionFa || '');
  const [descEn, setDescEn] = useState(product.descriptionEn || '');
  const [categorySlug, setCategorySlug] = useState<string>(initialCategorySlug);
  const [material, setMaterial] = useState(product.material || 'carpet');
  const [color, setColor] = useState(product.color || '#880d1e');
  const [imageUrl, setImageUrl] = useState(product.imageUrl || '');
  const [tagsInput, setTagsInput] = useState(
    (product.tags || []).filter((tag) => !tag.startsWith('collection:')).join(', ')
  );
  const [collectionId, setCollectionId] = useState<string>(
    product.collectionId || matchedLegacyCol?.id || ''
  );
  const [width, setWidth] = useState(product.width?.toString() || '150');
  const [height, setHeight] = useState(product.height?.toString() || '220');
  const [unitLabelFa, setUnitLabelFa] = useState(product.unitLabelFa || '');
  const [unitLabelEn, setUnitLabelEn] = useState(product.unitLabelEn || '');
  const [maxOrderQty, setMaxOrderQty] = useState(
    product.maxOrderQty != null ? String(product.maxOrderQty) : ''
  );
  const [imageAspect, setImageAspect] = useState<number | null>(null);
  const [discountPercentInput, setDiscountPercentInput] = useState<string>(
    product.discountPercent && product.discountPercent > 0 ? String(product.discountPercent) : ''
  );
  const [discountStartsAtInput, setDiscountStartsAtInput] = useState<string>(
    toDateTimeLocalInput(product.discountStartsAt)
  );
  const [discountEndsAtInput, setDiscountEndsAtInput] = useState<string>(
    toDateTimeLocalInput(product.discountEndsAt)
  );
  const [sizeVariants, setSizeVariants] = useState<ProductSizeVariant[]>(() =>
    Array.isArray(product.sizeVariants) ? product.sizeVariants.map((v) => ({ ...v })) : []
  );

  const selectedCategoryDef = categories.find((c) => c.slug === categorySlug);
  const supportsSizeVariants = Boolean(selectedCategoryDef?.hasSizeVariants) || sizeVariants.length > 0;
  const availableMaterials = getMaterialsForCategory(categorySlug, categories);
  const suggestedHashtags = getPredefinedTags(categorySlug, material, categories);

  useEffect(() => {
    if (imageUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          setImageAspect(img.naturalWidth / img.naturalHeight);
        }
      };
      img.src = imageUrl;
    } else {
      setImageAspect(null);
    }
  }, [imageUrl]);

  const handleWidthChange = (val: string) => {
    setWidth(val);
  };

  const handleHeightChange = (val: string) => {
    setHeight(val);
  };
  
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [, setIsTranslating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleTranslate = async (text: string, targetLang: 'fa' | 'en', setter: (val: string) => void) => {
    if (!text) return;
    setIsTranslating(true);
    try {
      const result = await translateText(text, targetLang);
      setter(result);
    } catch {
      // translation error fallback
    } finally {
      setIsTranslating(false);
    }
  };

  const isImageLocked =
    (lockApprovedImage ?? (user?.role !== 'admin')) && product.approved !== false;

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isImageLocked) return;
    const file = e.target.files?.[0];
    if (file) {
      const maxMb = user?.role === 'seller' ? (user.maxImageSizeMb ?? 2.5) : 10;
      const maxBytes = maxMb * 1024 * 1024;
      const exceededCeiling = file.size > maxBytes;
      try {
        setUploadingImage(true);
        setStatusMsg(
          exceededCeiling
            ? isFa
              ? `حجم تصویر بیش از سقف ${maxMb} مگابایت است؛ در حال فشرده‌سازی خودکار و آپلود...`
              : `Image exceeds ${maxMb} MB limit; auto-compressing and uploading...`
            : isFa
              ? 'در حال آپلود تصویر به فضای ذخیره‌سازی ابری...'
              : 'Uploading image to Cloud Storage...'
        );
        const result = await uploadImageWithDetails(file, titleEn || titleFa || 'edited-product', {
          maxBytes,
        });
        setImageUrl(result.url);
        if (exceededCeiling) {
          const notice = isFa
            ? `تصویر انتخاب‌شده از سقف مجاز غرفه (${maxMb} مگابایت) بزرگ‌تر بود و به‌صورت خودکار بهینه‌سازی شد؛ برای آپلود تصاویر با حجم بالاتر از ادمین درخواست افزایش سقف دهید.`
            : `Image exceeded your ${maxMb} MB store limit and was auto-compressed; ask Admin to raise your ceiling for larger files.`;
          setStatusMsg(notice);
          showAppToast({ type: 'info', title: isFa ? 'بهینه‌سازی خودکار تصویر' : 'Image Auto-Optimized', message: notice });
        } else {
          setStatusMsg(isFa ? 'تصویر با موفقیت ذخیره شد!' : 'Image uploaded successfully!');
        }
      } catch (err: any) {
        setStatusMsg(err?.message || (isFa ? 'خطا در آپلود تصویر' : 'Error uploading image'));
      } finally {
        setUploadingImage(false);
      }
    }
  };

  const isRestocking = initialStockStatus !== 'in_stock' && stockStatus === 'in_stock';
  const catRules = resolveProductOrderingRules(
    {
      ...product,
      categorySlug,
      category: resolveBaseType(categorySlug, categories) as ProductType,
      unitLabelFa: unitLabelFa.trim() || null,
      unitLabelEn: unitLabelEn.trim() || null,
      maxOrderQty: maxOrderQty.trim() !== '' ? Number(maxOrderQty) : null,
    },
    categories
  );
  const effectiveRequirePrice = (requirePrice || isRestocking) && !catRules.priceInquiryOnly;
  const remainingDays = getRenewalRemainingDays(product);
  const expiredRenewable = isRenewableExpired(product);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedFa = sanitizeTypedInput(titleFa, INPUT_LIMITS.title).trim();
    const trimmedEn = sanitizeTypedInput(titleEn, INPUT_LIMITS.title).trim();
    if (!trimmedFa) {
      setStatusMsg(isFa ? 'نام فارسی محصول الزامی است.' : 'Persian product title is required.');
      return;
    }
    if (!trimmedEn || !/^[a-zA-Z0-9][a-zA-Z0-9 .&'_-]*$/.test(trimmedEn)) {
      setStatusMsg(isFa ? 'نام انگلیسی محصول الزامی است و باید با حروف لاتین وارد شود.' : 'Product English title is required and must use Latin characters.');
      return;
    }
    if (
      hasDisruptivePattern(trimmedFa) ||
      hasDisruptivePattern(trimmedEn) ||
      hasDisruptivePattern(descFa) ||
      hasDisruptivePattern(descEn) ||
      hasDisruptivePattern(tagsInput) ||
      hasDisruptivePattern(unitLabelFa) ||
      hasDisruptivePattern(unitLabelEn)
    ) {
      setStatusMsg(isFa ? 'کاراکترها یا الگوهای غیرمجاز در مشخصات محصول وجود دارد.' : 'Invalid characters detected in product details.');
      return;
    }
    if (!isImageLocked && imageUrl.trim() && !isSafeHttpOrRelativeUrl(imageUrl)) {
      setStatusMsg(isFa ? 'آدرس تصویر واردشده نامعتبر یا غیرمجاز است.' : 'Image URL must be a valid HTTP(S) or relative media path.');
      return;
    }
    const dupEdit = findDuplicateProductInStore(products, productSellerId, trimmedFa, trimmedEn, product.id);
    if (dupEdit) {
      setStatusMsg(
        dupEdit.field === 'titleFa'
          ? isFa
            ? `محصول دیگری با نام فارسی «${trimmedFa}» در این فروشگاه ثبت شده است.`
            : `Another product in this store already uses "${trimmedFa}".`
          : isFa
          ? `محصول دیگری با نام انگلیسی «${trimmedEn}» در این فروشگاه ثبت شده است.`
          : `Another product in this store already uses "${trimmedEn}".`
      );
      return;
    }
    const cleanedVariants: ProductSizeVariant[] = [];
    for (let idx = 0; idx < sizeVariants.length; idx++) {
      const v = sizeVariants[idx];
      const lbl = (v.label || '').trim();
      const wCm = Number(v.widthCm);
      const hCm = Number(v.heightCm);
      const vPrice = Number(v.price);
      if (!lbl && !v.widthCm && !v.heightCm && !v.price) continue;
      if (!lbl) {
        setStatusMsg(isFa ? `نام/عنوان ردیف سایز ${idx + 1} را وارد کنید.` : `Enter label for size row ${idx + 1}.`);
        return;
      }
      if (!Number.isFinite(wCm) || wCm <= 0 || !Number.isFinite(hCm) || hCm <= 0) {
        setStatusMsg(isFa ? `عرض و طول ردیف «${lbl}» باید بزرگ‌تر از صفر باشد.` : `Dimensions for "${lbl}" must be positive.`);
        return;
      }
      if (!catRules.priceInquiryOnly && (!Number.isSafeInteger(vPrice) || vPrice < 0)) {
        setStatusMsg(isFa ? `قیمت معتبر برای سایز «${lbl}» وارد کنید.` : `Enter a valid price for "${lbl}".`);
        return;
      }
      cleanedVariants.push({
        id: v.id || `var-${Date.now()}-${idx}`,
        label: lbl,
        widthCm: wCm,
        heightCm: hCm,
        price: Number.isFinite(vPrice) && vPrice >= 0 ? Math.round(vPrice) : 0,
      });
    }

    const effectivePriceRaw =
      price.trim() !== ''
        ? price.trim()
        : cleanedVariants.length > 0
        ? String(cleanedVariants[0].price)
        : '';

    if (effectiveRequirePrice && (effectivePriceRaw === '' || !Number.isSafeInteger(Number(effectivePriceRaw)) || Number(effectivePriceRaw) < 0)) {
      setStatusMsg(
        isRestocking
          ? isFa
            ? 'برای بازگرداندن محصول به حالت موجود، وارد کردن قیمت جدید معتبر (به تومان) الزامی است.'
            : 'Please enter a valid new price in tomans to restock this product.'
          : isFa
          ? 'قیمت معتبر محصول را به تومان وارد کنید.'
          : 'Enter a valid price in tomans.'
      );
      return;
    }
    setSaving(true);
    try {
      const parsedTags = tagsInput
        .split(/[,،]+/)
        .map(t => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      const nextDiscountPct = normalizeDiscountPercent(discountPercentInput);
      const nextDiscountStartsAt = nextDiscountPct > 0 ? fromDateTimeLocalInput(discountStartsAtInput) : null;
      const nextDiscountEndsAt = nextDiscountPct > 0 ? fromDateTimeLocalInput(discountEndsAtInput) : null;

      if (
        nextDiscountPct > 0 &&
        nextDiscountStartsAt != null &&
        nextDiscountEndsAt != null &&
        nextDiscountEndsAt < nextDiscountStartsAt
      ) {
        setStatusMsg(
          isFa
            ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.'
            : 'Discount end time cannot be earlier than start time.'
        );
        setSaving(false);
        return;
      }

      const prevPct = normalizeDiscountPercent(product.discountPercent);
      const discountChanged =
        nextDiscountPct !== prevPct ||
        (nextDiscountStartsAt ?? null) !== (product.discountStartsAt ?? null) ||
        (nextDiscountEndsAt ?? null) !== (product.discountEndsAt ?? null);

      const priceChanged = price !== (product.price == null ? '' : String(product.price));

      const parsedMaxQty =
        maxOrderQty.trim() === ''
          ? null
          : Number.isSafeInteger(Number(maxOrderQty)) && Number(maxOrderQty) >= 1
          ? Number(maxOrderQty)
          : undefined;

      if (parsedMaxQty === undefined) {
        setStatusMsg(
          isFa
            ? 'سقف تعداد سفارش باید خالی یا عدد صحیح بزرگ‌تر از صفر باشد.'
            : 'Max order quantity must be empty or a positive integer.'
        );
        setSaving(false);
        return;
      }

      const prevVariantsJson = JSON.stringify(product.sizeVariants || []);
      const nextVariantsJson = JSON.stringify(cleanedVariants);
      const variantsChanged = prevVariantsJson !== nextVariantsJson;

      await onSave(product.id, {
        titleFa: trimmedFa,
        ...(priceChanged || isRestocking || (effectivePriceRaw !== '' && price === '')
          ? { price: effectivePriceRaw === '' ? null : Number(effectivePriceRaw) }
          : {}),
        ...(stockStatus !== initialStockStatus ? { stockStatus } : {}),
        titleEn: trimmedEn,
        descriptionFa: descFa,
        descriptionEn: descEn,
        category: resolveBaseType(categorySlug, categories) as ProductType,
        categorySlug,
        collectionId: collectionId || null,
        material,
        color,
        ...(!isImageLocked ? { imageUrl } : {}),
        tags: parsedTags.filter((tag) => !tag.startsWith('collection:')),
        width: parseFloat(width) || 100,
        height: parseFloat(height) || 100,
        arAspectRatio: imageAspect ?? product.arAspectRatio ?? null,
        unitLabelFa: unitLabelFa.trim() || null,
        unitLabelEn: unitLabelEn.trim() || null,
        maxOrderQty: parsedMaxQty,
        ...(variantsChanged ? { sizeVariants: cleanedVariants } : {}),
        ...(discountChanged
          ? nextDiscountPct > 0
            ? {
                discountPercent: nextDiscountPct,
                discountStartsAt: nextDiscountStartsAt,
                discountEndsAt: nextDiscountEndsAt,
                discountUpdatedAt: Date.now(),
              }
            : {
                discountPercent: null,
                discountStartsAt: null,
                discountEndsAt: null,
                discountUpdatedAt: null,
              }
          : {}),
      });
      onClose();
    } catch (err: any) {
      setStatusMsg(err.message || 'Error updating product');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProductClick = () => {
    setShowConfirmDelete(true);
  };

  const handleConfirmDelete = async () => {
    if (!onDelete) {
      return;
    }
    setDeleting(true);
    try {
      await onDelete(product.id);
      onClose();
    } catch {
      // delete error ignored
    } finally {
      setDeleting(false);
      setShowConfirmDelete(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl my-8">
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
            <Edit className="w-4 h-4" />
            <span>
              {isImageLocked
                ? isFa
                  ? 'ویرایش مشخصات محصول'
                  : 'Edit Product Details'
                : isFa
                ? 'ویرایش کامل محصول و تصویر'
                : 'Edit Product Details & Image'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto scrollbar-thin">
          {product.moderationStatus === 'rejected' && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs space-y-1.5">
              <div className="font-black flex items-center gap-1.5 text-rose-300">
                <span>
                  {isFa
                    ? 'این محصول توسط مدیریت رد شده است — دلیل رد:'
                    : 'Rejected by Admin — Reason:'}
                </span>
              </div>
              <p className="leading-5 text-rose-100">
                {product.rejectionReason || (isFa ? 'نیاز به بررسی و اصلاح مشخصات دارد.' : 'Please review and fix product details.')}
              </p>
              {user?.role !== 'admin' && (
                <p className="text-[11px] text-rose-300/90">
                  {isFa
                    ? 'پس از انجام اصلاحات و ذخیره، محصول به‌طور خودکار در صف بررسی مجدد مدیریت قرار می‌گیرد.'
                    : 'Saving your edits will automatically re-submit this product for Admin review.'}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">
                {isFa ? 'کالکشن غرفه (اختیاری)' : 'Store Collection (optional)'}
              </span>
              <select
                value={collectionId}
                onChange={(event) => setCollectionId(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-xs text-slate-100"
              >
                <option value="">{isFa ? 'بدون کالکشن' : 'No Collection'}</option>
                {sellerStoreCollections.map((col) => (
                  <option key={col.id} value={col.id}>
                    {isFa ? col.nameFa : col.nameEn || col.nameFa}
                  </option>
                ))}
              </select>
            </label>
            {legacyCollectionTag && !collectionId && (
              <p className="text-[10px] text-amber-400">
                {isFa
                  ? `برچسب کالکشن قدیمی: «${legacyCollectionTag}» (با ذخیره کردن، می‌توانید کالکشن رسمی انتخاب کنید)`
                  : `Legacy collection tag: "${legacyCollectionTag}"`}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">
                {catRules.priceInquiryOnly
                  ? isFa
                    ? 'قیمت مرجع / آخرین قیمت ثبت‌شده (تومان - اختیاری)'
                    : 'Reference / Last Price (tomans, optional)'
                  : isRestocking
                  ? isFa
                    ? 'قیمت جدید محصول (تومان - الزامی برای موجود شدن) *'
                    : 'New Price (tomans - required to restock) *'
                  : isFa
                  ? requirePrice
                    ? 'قیمت (تومان، الزامی)'
                    : 'قیمت (تومان، اختیاری)'
                  : requirePrice
                  ? 'Price (tomans, required)'
                  : 'Price (tomans, optional)'}
              </span>
              <input
                type="text" inputMode="numeric"
                required={effectiveRequirePrice}
                maxLength={18}
                value={formatPriceInput(price)}
                onChange={event => setPrice(priceDigits(event.target.value).slice(0, 14))}
                placeholder={catRules.priceInquiryOnly ? (isFa ? 'اختیاری (به‌عنوان آخرین قیمت)' : 'Optional') : undefined}
                className={`w-full bg-slate-950 border rounded-xl px-3 py-2 text-xs text-slate-100 ${
                  isRestocking && !catRules.priceInquiryOnly ? 'border-amber-400 ring-1 ring-amber-400/40' : 'border-white/10'
                }`}
              />
              {catRules.priceInquiryOnly && (
                <span className="block text-[10px] text-amber-300 leading-4">
                  {isFa
                    ? 'این دسته‌بندی روی «استعلام قیمت» تنظیم شده است و وارد کردن قیمت اختیاری است.'
                    : 'This category is set to Price Inquiry Only; price is optional.'}
                </span>
              )}
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">
                {isFa ? 'وضعیت موجودی محصول' : 'Stock Status'}
              </span>
              <select
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value as ProductStockStatus)}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold"
              >
                <option value="in_stock">
                  {isFa ? 'موجود (فعال در ویترین)' : 'In Stock (Active)'}
                </option>
                <option value="out_of_stock_renewable">
                  {isFa ? 'ناموجود (قابل تمدید - مهلت ۱ ماهه)' : 'Out of Stock (Renewable - 30d)'}
                </option>
                <option value="out_of_stock_permanent">
                  {isFa ? 'ناموجود دائمی (مخفی برای مشتریان)' : 'Out of Stock Permanently (Hidden)'}
                </option>
              </select>
            </label>
          </div>

          {stockStatus === 'out_of_stock_renewable' && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-bold leading-5">
              {expiredRenewable
                ? isFa
                  ? 'مهلت ۱ ماهه این محصول به پایان رسیده و از ویترین مشتریان مخفی است. برای فعال‌سازی مجدد، وضعیت را روی «موجود» گذاشته و قیمت جدید ثبت کنید.'
                  : 'The 30-day renewal deadline has expired; switch to In Stock and confirm a new price to publish.'
                : initialStockStatus === 'out_of_stock_renewable' && remainingDays != null
                ? isFa
                  ? `این محصول در حالت ناموجود قابل تمدید است (${remainingDays} روز تا پایان مهلت ۱ ماهه باقی مانده).`
                  : `Renewable out-of-stock (${remainingDays} days remaining).`
                : isFa
                ? 'با ذخیره این حالت، شما ۱ ماه فرصت دارید موجودی را تمدید و قیمت جدید ثبت کنید؛ در غیر این صورت کالا از ویترین مشتریان مخفی می‌شود.'
                : 'You will have 30 days to restock and set a new price before this item is hidden from customers.'}
            </div>
          )}

          {stockStatus === 'out_of_stock_permanent' && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] font-bold leading-5">
              {isFa
                ? 'این محصول به‌صورت دائمی ناموجود ثبت شده و بلافاصله از نمایش عمومی مشتریان و جستجو مخفی می‌گردد.'
                : 'This product will be immediately hidden from all customer views and search.'}
            </div>
          )}

          {isRestocking && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold leading-5">
              {isFa
                ? 'برای بازگشت محصول به وضعیت «موجود»، قیمت جدید محصول را در کادر قیمت بررسی/وارد کرده و ذخیره کنید.'
                : 'Please verify or enter a new price in the Price field to restock this product.'}
            </div>
          )}

          {statusMsg && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs text-center font-bold">
              {statusMsg}
            </div>
          )}

          {/* Timed Product Discount */}
          {(() => {
            const draftPct = normalizeDiscountPercent(discountPercentInput);
            const draftStarts = draftPct > 0 ? fromDateTimeLocalInput(discountStartsAtInput) : null;
            const draftEnds = draftPct > 0 ? fromDateTimeLocalInput(discountEndsAtInput) : null;
            const prevPct = normalizeDiscountPercent(product.discountPercent);
            const discountModified =
              draftPct !== prevPct ||
              (draftStarts ?? null) !== (product.discountStartsAt ?? null) ||
              (draftEnds ?? null) !== (product.discountEndsAt ?? null);
            const scheduleState = getDiscountScheduleState(draftPct, draftStarts, draftEnds);
            const numericDraftPrice =
              price.trim() !== '' && Number.isFinite(Number(price)) ? Number(price) : null;
            const previewEffective = resolveEffectiveDiscount(
              {
                price: numericDraftPrice,
                collectionId: collectionId || null,
                discountPercent: draftPct || null,
                discountStartsAt: draftStarts,
                discountEndsAt: draftEnds,
                discountUpdatedAt: discountModified ? Date.now() : (product.discountUpdatedAt ?? null),
              },
              sellerStoreCollections
            );

            return (
              <div className="rounded-xl border border-amber-500/25 bg-slate-950/80 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Percent className="w-3.5 h-3.5" />
                    <span>{isFa ? 'تخفیف زمان‌دار اختصاصی محصول (اختیاری)' : 'Timed Product Discount (Optional)'}</span>
                  </div>
                  {(draftPct > 0 || discountStartsAtInput || discountEndsAtInput) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountPercentInput('');
                        setDiscountStartsAtInput('');
                        setDiscountEndsAtInput('');
                      }}
                      className="text-[11px] font-bold text-rose-400 hover:underline cursor-pointer"
                    >
                      {isFa ? 'حذف تخفیف محصول' : 'Clear discount'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-400">
                      {isFa ? 'درصد تخفیف (۰ تا ۹۹٪)' : 'Discount % (0–99)'}
                    </span>
                    <input
                      type="number"
                      min="0"
                      max="99"
                      step="1"
                      value={discountPercentInput}
                      onChange={(e) => setDiscountPercentInput(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-slate-100 tabular-nums"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-400">
                      {isFa ? 'شروع تخفیف (اختیاری)' : 'Start Time (Optional)'}
                    </span>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      value={discountStartsAtInput}
                      onChange={(e) => setDiscountStartsAtInput(e.target.value)}
                      disabled={draftPct <= 0}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-2.5 py-2 text-[11px] text-slate-100 disabled:opacity-40"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-400">
                      {isFa ? 'پایان تخفیف (اختیاری)' : 'End Time (Optional)'}
                    </span>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      value={discountEndsAtInput}
                      onChange={(e) => setDiscountEndsAtInput(e.target.value)}
                      disabled={draftPct <= 0}
                      className="w-full bg-slate-900 border border-white/10 rounded-xl px-2.5 py-2 text-[11px] text-slate-100 disabled:opacity-40"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/80 border border-white/5 px-3 py-2 text-[11px]">
                  <span className="text-slate-300 leading-5">
                    {isFa
                      ? 'قانون عدم تداخل: فقط یک تخفیف اعمال می‌شود؛ در صورت فعال بودن هم‌زمان تخفیف کالکشن، آخرین تخفیف ثبت‌شده اولویت دارد.'
                      : 'Only one discount applies at a time: if both collection and product discounts are active, the most recently updated one wins.'}
                  </span>
                  {previewEffective.hasDiscount && previewEffective.originalPrice != null && previewEffective.finalPrice != null ? (
                    <div className="flex items-center gap-2 font-bold tabular-nums shrink-0">
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">
                        {isFa
                          ? `${previewEffective.discountPercent}٪ (${previewEffective.source === 'product' ? 'تخفیف محصول' : 'تخفیف کالکشن'})`
                          : `${previewEffective.discountPercent}% (${previewEffective.source})`}
                      </span>
                      <span className="line-through text-slate-500">
                        {previewEffective.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                      <span className="text-emerald-400">
                        {previewEffective.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                      </span>
                    </div>
                  ) : draftPct > 0 ? (
                    <span className="text-amber-300 font-bold shrink-0">
                      {scheduleState === 'scheduled'
                        ? isFa
                          ? 'زمان‌بندی شده (هنوز شروع نشده)'
                          : 'Scheduled'
                        : scheduleState === 'expired'
                        ? isFa
                          ? 'منقضی شده'
                          : 'Expired'
                        : isFa
                        ? `${draftPct}٪ فعال`
                        : `${draftPct}% Active`}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })()}

          {/* Image Upload & Preview */}
          <div className="space-y-2">
            <label className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
              <span>
                {isImageLocked
                  ? isFa
                    ? 'تصویر محصول (تاییدشده و غیرقابل ویرایش)'
                    : 'Product Image (Approved & Locked)'
                  : isFa
                  ? 'تصویر محصول (ذخیره‌سازی مستقیم در فضای ابری)'
                  : 'Product Image (Cloud Storage)'}
              </span>
              {isImageLocked && <Lock className="w-3.5 h-3.5 text-amber-400" />}
            </label>
            <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-slate-950 rounded-xl border border-white/10">
              <div className="w-24 h-24 rounded-lg overflow-hidden bg-black border border-white/10 shrink-0 relative group flex items-center justify-center">
                {imageUrl ? (
                  <img src={imageUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-8 h-8 text-slate-700 m-auto" />
                )}
                {uploadingImage && (
                  <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {isImageLocked ? (
                <div className="flex-1 w-full rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isFa
                        ? 'تصویر پس از تایید مدیرکل قفل شده است'
                        : 'Image Locked After Admin Approval'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {isFa
                      ? 'امکان ویرایش یا جایگزینی تصویر برای محصولات تاییدشده در پنل فروشنده غیرفعال است؛ سایر مشخصات (قیمت، موجودی، توضیحات و...) همچنان قابل ویرایش هستند.'
                      : 'Image editing is disabled once approved by Admin. You may still update price, stock status, title, and details.'}
                  </p>
                </div>
              ) : (
                <div className="flex-1 space-y-2 w-full">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageFileChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {isFa ? 'آپلود تصویر جدید به فضای ابری' : 'Upload New Image to Cloud Storage'}
                    </button>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {isFa ? '(سقف ۱۰ مگابایت، فشرده‌سازی خودکار)' : '(10MB max, auto-compressed)'}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={INPUT_LIMITS.url}
                    value={imageUrl}
                    onChange={(e) => setImageUrl(sanitizeTypedInput(e.target.value, INPUT_LIMITS.url))}
                    placeholder="یا لینک مستقیمی مانند https://..."
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                  />
                  <span className="text-[9px] text-slate-400 block">
                    {user?.role !== 'admin' && product.approved === false
                      ? isFa
                        ? '⏳ این محصول هنوز در صف تایید است؛ تا پیش از تایید ادمین می‌توانید تصویر آن را ویرایش کنید.'
                        : '⏳ Pending approval: you can edit the image until an Admin approves it.'
                      : imageUrl.startsWith('/media/')
                      ? '✅ ذخیره شده در فضای فایل سایت'
                      : '⚠️ تصویر از یک آدرس خارجی نمایش داده می‌شود.'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Titles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => handleTranslate(titleFa, 'en', setTitleEn)}
                  className="text-[9px] text-amber-400 hover:underline cursor-pointer"
                >
                  {isFa ? '✨ ترجمه به انگلیسی' : '✨ Translate to EN'}
                </button>
                <label className="text-[11px] text-slate-400">{isFa ? 'عنوان فارسی' : 'Title (Farsi)'}</label>
              </div>
              <input
                type="text"
                maxLength={INPUT_LIMITS.title}
                value={titleFa}
                onChange={(e) => setTitleFa(sanitizeTypedInput(e.target.value, INPUT_LIMITS.title))}
                required
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => handleTranslate(titleEn, 'fa', setTitleFa)}
                  className="text-[9px] text-amber-400 hover:underline cursor-pointer"
                >
                  {isFa ? '✨ ترجمه به فارسی' : '✨ Translate to FA'}
                </button>
                <label className="text-[11px] text-slate-300 font-bold flex items-center gap-1">
                  <span>{isFa ? 'عنوان انگلیسی محصول:' : 'Product Title (English):'}</span>
                  <span className="text-rose-400">*</span>
                </label>
              </div>
              <input
                type="text"
                maxLength={INPUT_LIMITS.title}
                value={titleEn}
                onChange={(e) => setTitleEn(sanitizeTypedInput(e.target.value, INPUT_LIMITS.title))}
                required
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100"
              />
            </div>
          </div>

          {/* Descriptions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] text-slate-400 block">{isFa ? 'توضیحات فارسی' : 'Description (Farsi)'}</label>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums">{descFa.length}/{INPUT_LIMITS.description}</span>
              </div>
              <textarea
                value={descFa}
                maxLength={INPUT_LIMITS.description}
                onChange={(e) => setDescFa(sanitizeTypedInput(e.target.value, INPUT_LIMITS.description, { multiline: true }))}
                rows={2}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 resize-none"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] text-slate-400 block">{isFa ? 'توضیحات انگلیسی' : 'Description (English)'}</label>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums">{descEn.length}/{INPUT_LIMITS.description}</span>
              </div>
              <textarea
                value={descEn}
                maxLength={INPUT_LIMITS.description}
                onChange={(e) => setDescEn(sanitizeTypedInput(e.target.value, INPUT_LIMITS.description, { multiline: true }))}
                rows={2}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 resize-none"
              />
            </div>
          </div>

          {/* Category & Material */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-amber-400 font-bold block flex items-center justify-between">
                <span>{isFa ? 'دسته‌بندی اصلی (قابل تغییر)' : 'Main Category (Editable)'}</span>
                <span className="text-[9px] text-slate-500 font-mono">({isFa ? 'تغییر نوع محصول' : 'Change Type'})</span>
              </label>
              <select
                value={categorySlug}
                onChange={(e) => {
                  const nextSlug = e.target.value;
                  setCategorySlug(nextSlug);
                  const nextMaterials = getMaterialsForCategory(nextSlug, categories);
                  if (!nextMaterials.some((m) => m.value === material)) {
                    setMaterial(nextMaterials[0]?.value || 'carpet');
                  }
                }}
                className="w-full bg-slate-950 border border-amber-500/30 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold focus:border-amber-500 focus:outline-none"
              >
                {categories
                  .filter((c) => c.isActive || c.slug === categorySlug)
                  .map((cat) => {
                    const isAllowed =
                      user?.role === 'admin' ||
                      cat.slug === initialCategorySlug ||
                      allowedCategories.includes(cat.slug);
                    return (
                      <option key={cat.slug} value={cat.slug} disabled={!isAllowed}>
                        {isFa ? cat.nameFa : cat.nameEn}
                      </option>
                    );
                  })}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400 block">{isFa ? 'جنس / متریال' : 'Material'}</label>
              <select
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold focus:border-amber-500 focus:outline-none"
              >
                {availableMaterials.map((m) => (
                  <option key={m.value} value={m.value}>
                    {isFa ? m.labelFa : m.labelEn}
                  </option>
                ))}
                {!availableMaterials.some((m) => m.value === material) && material && (
                  <option value={material}>{material}</option>
                )}
              </select>
            </div>
          </div>

          {/* Dimensions & Tags */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">{isFa ? 'عرض (سانتی‌متر)' : 'Width (cm)'}</label>
                <input
                  type="number"
                  value={width}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">{isFa ? 'طول (سانتی‌متر)' : 'Height (cm)'}</label>
                <input
                  type="number"
                  value={height}
                  onChange={(e) => handleHeightChange(e.target.value)}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400 block">{isFa ? 'هشتگ‌ها (با ویرگول)' : 'Tags (comma separated)'}</label>
                <input
                  type="text"
                  maxLength={320}
                  value={tagsInput}
                  onChange={(e) => setTagsInput(sanitizeTypedInput(e.target.value, 320))}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100"
                />
              </div>
            </div>
            {suggestedHashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {suggestedHashtags.map((tag) => {
                  const tagVal = isFa ? tag.fa : tag.en;
                  const currentList = tagsInput
                    .split(/[,،]+/)
                    .map((t) => t.trim().replace(/^#/, ''))
                    .filter(Boolean);
                  const active = currentList.includes(tagVal);
                  return (
                    <button
                      key={`${tag.en}-${tag.fa}`}
                      type="button"
                      onClick={() => {
                        const next = active
                          ? currentList.filter((t) => t !== tagVal)
                          : [...currentList, tagVal];
                        setTagsInput(next.join(', '));
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-950 text-slate-300 border-white/10 hover:border-amber-500/50'
                      }`}
                    >
                      #{tagVal}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Per-product Ordering Unit & Max Qty Override */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-200">
                {isFa ? 'واحد شمارش و سقف خرید اختصاصی این کالا (اختیاری)' : 'Product Ordering Unit & Max Quantity Override (Optional)'}
              </span>
              <span className="text-[10px] text-slate-400 tabular-nums">
                {isFa
                  ? `پیش‌فرض دسته: ${catRules.unitLabelFa} · ${catRules.maxOrderQty != null ? `حداکثر ${catRules.maxOrderQty}` : 'نامحدود'}`
                  : `Effective: ${catRules.unitLabelEn} · ${catRules.maxOrderQty ?? 'Unlimited'}`}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">{isFa ? 'واحد فارسی (مثلاً رول، تخته)' : 'Unit (Persian)'}</span>
                <input
                  type="text"
                  maxLength={INPUT_LIMITS.shortLabel}
                  value={unitLabelFa}
                  onChange={e => setUnitLabelFa(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
                  placeholder={catRules.unitLabelFa}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">{isFa ? 'واحد انگلیسی (مثلاً Roll)' : 'Unit (English)'}</span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.shortLabel}
                  value={unitLabelEn}
                  onChange={e => setUnitLabelEn(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
                  placeholder={catRules.unitLabelEn}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">{isFa ? 'سقف خرید در هر سبد (خالی = پیش‌فرض)' : 'Max Order Qty (empty = inherit)'}</span>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={maxOrderQty}
                  onChange={e => setMaxOrderQty(e.target.value)}
                  placeholder={catRules.maxOrderQty != null ? String(catRules.maxOrderQty) : (isFa ? 'پیش‌فرض دسته' : 'Category default')}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 tabular-nums"
                />
              </label>
            </div>
          </div>

          {supportsSizeVariants && (
            <div className="rounded-xl border border-amber-500/30 bg-slate-950/80 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    {isFa
                      ? 'سایزها و قیمت‌های متنوع کالا (اختیاری)'
                      : 'Product Size & Price Variants (Optional)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSizeVariants((prev) => [
                      ...prev,
                      {
                        id: `var-${Date.now()}-${prev.length}`,
                        label: '',
                        widthCm: Number(width) || 200,
                        heightCm: Number(height) || 300,
                        price: Number(price) || 0,
                      },
                    ])
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isFa ? 'افزودن سایز و قیمت جدید' : 'Add Size Variant'}</span>
                </button>
              </div>

              {sizeVariants.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  {isFa
                    ? 'این دسته‌بندی از تنوع سایز و قیمت پشتیبانی می‌کند. در صورت نیاز، سایزهای مختلف (مثلاً ۶ متری، ۹ متری، ۱۲ متری) و قیمت هرکدام را اضافه کنید.'
                    : 'Add multiple sizes with distinct dimensions and prices for this product.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {sizeVariants.map((variant, idx) => (
                    <div
                      key={variant.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-white/10 bg-slate-900 p-2.5"
                    >
                      <label className="sm:col-span-4 space-y-1 block">
                        <span className="text-[10px] text-slate-400">{isFa ? 'نام سایز (مثلاً ۶ متری)' : 'Size Label'}</span>
                        <input
                          type="text"
                          maxLength={INPUT_LIMITS.shortLabel}
                          value={variant.label}
                          onChange={(e) =>
                            setSizeVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, label: sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel) }
                                  : row
                              )
                            )
                          }
                          placeholder={isFa ? 'مثلاً ۶ متری (۲×۳)' : 'e.g. 2x3m'}
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1 block">
                        <span className="text-[10px] text-slate-400">{isFa ? 'عرض (cm)' : 'W (cm)'}</span>
                        <input
                          type="number"
                          min="1"
                          value={variant.widthCm || ''}
                          onChange={(e) =>
                            setSizeVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, widthCm: Number(e.target.value) || 0 } : row
                              )
                            )
                          }
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-100 tabular-nums"
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1 block">
                        <span className="text-[10px] text-slate-400">{isFa ? 'طول (cm)' : 'H (cm)'}</span>
                        <input
                          type="number"
                          min="1"
                          value={variant.heightCm || ''}
                          onChange={(e) =>
                            setSizeVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, heightCm: Number(e.target.value) || 0 } : row
                              )
                            )
                          }
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-slate-100 tabular-nums"
                        />
                      </label>
                      <label className="sm:col-span-3 space-y-1 block">
                        <span className="text-[10px] text-slate-400">{isFa ? 'قیمت (تومان)' : 'Price'}</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatPriceInput(variant.price ? String(variant.price) : '')}
                          onChange={(e) => {
                            const digits = priceDigits(e.target.value);
                            setSizeVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, price: digits ? Number(digits) : 0 } : row
                              )
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 tabular-nums"
                        />
                      </label>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setSizeVariants((prev) => prev.filter((_, i) => i !== idx))}
                          title={isFa ? 'حذف سایز' : 'Remove size'}
                          className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-white/10">
            {onDelete ? (
              <button
                type="button"
                onClick={handleDeleteProductClick}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? (isFa ? 'در حال حذف...' : 'Deleting...') : (isFa ? 'حذف محصول' : 'Delete Product')}
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-all cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImage}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <div className="w-3 h-3 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {product.moderationStatus === 'rejected' && user?.role !== 'admin'
                      ? isFa
                        ? 'ذخیره اصلاحات و ارسال مجدد'
                        : 'Save & Resubmit'
                      : isFa
                      ? 'ذخیره تغییرات'
                      : 'Save Changes'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {showConfirmDelete && (
        <ConfirmDeleteModal
          isOpen={true}
          isFa={isFa}
          productTitle={product.titleFa || product.titleEn || product.id}
          isDeleting={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setShowConfirmDelete(false);
          }}
        />
      )}
    </div>
  );
}

export default EditProductModal;
