import React, { useState } from 'react';
import { Check, Edit, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import {
  BaseProductType,
  CategoryDefinition,
  CategoryFilterKey,
  CategoryHashtagOption,
  CategoryMaterialOption,
  ProductItem,
} from '../../../types/database';
import {
  ALL_CATEGORY_FILTERS,
  BASE_TYPE_LABELS,
  CORE_BASE_TYPES,
  DEFAULT_CATEGORY_FILTERS,
  getBaseTypeDefaultUnit,
  getEffectiveProductCategorySlug,
} from '../../../utils/productCategories';
import { getMaterialsForCategory, getPredefinedTags } from '../../../utils/hashtagHelper';
import { INPUT_LIMITS, sanitizeSlugInput, sanitizeTypedInput } from '../../../utils/inputSanitizer';
import { requestAppConfirm } from '../../common/Toast';

interface AdminCategoriesTabProps {
  isFa: boolean;
  products: ProductItem[];
  onFeedback: (msg: string, isError?: boolean) => void;
}

export default function AdminCategoriesTab({
  isFa,
  products,
  onFeedback,
}: AdminCategoriesTabProps) {
  const { categories, createCategory, updateCategory, deleteCategory } = useAuth();

  const [catEditorMode, setCatEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingOriginalSlug, setEditingOriginalSlug] = useState<string>('');
  const [editingSlugAliases, setEditingSlugAliases] = useState<string[]>([]);
  const [catSlug, setCatSlug] = useState('');
  const [catNameFa, setCatNameFa] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catDescFa, setCatDescFa] = useState('');
  const [catDescEn, setCatDescEn] = useState('');
  const [catBaseType, setCatBaseType] = useState<BaseProductType>('rug');
  const [catFilters, setCatFilters] = useState<CategoryFilterKey[]>(DEFAULT_CATEGORY_FILTERS);
  const [catMaterials, setCatMaterials] = useState<CategoryMaterialOption[]>([]);
  const [catHashtags, setCatHashtags] = useState<CategoryHashtagOption[]>([]);
  const [catSortOrder, setCatSortOrder] = useState<number>(10);
  const [catIsActive, setCatIsActive] = useState<boolean>(true);
  const [catPriceInquiryOnly, setCatPriceInquiryOnly] = useState<boolean>(false);
  const [catShowLastPriceOnInquiry, setCatShowLastPriceOnInquiry] = useState<boolean>(false);
  const [catUnitLabelFa, setCatUnitLabelFa] = useState<string>('تخته');
  const [catUnitLabelEn, setCatUnitLabelEn] = useState<string>('Piece');
  const [catMaxOrderQty, setCatMaxOrderQty] = useState<string>('');
  const [catHasSizeVariants, setCatHasSizeVariants] = useState<boolean>(false);
  const [catSaving, setCatSaving] = useState<boolean>(false);
  const [newMatValue, setNewMatValue] = useState('');
  const [newMatFa, setNewMatFa] = useState('');
  const [newMatEn, setNewMatEn] = useState('');
  const [newTagFa, setNewTagFa] = useState('');
  const [newTagEn, setNewTagEn] = useState('');

  const openCreateCategoryForm = () => {
    const baseMats = getMaterialsForCategory('rug');
    const baseTags = getPredefinedTags('rug', baseMats[0]?.value || 'carpet').slice(0, 6);
    const defaultUnit = getBaseTypeDefaultUnit('rug');
    setEditingCatId(null);
    setEditingOriginalSlug('');
    setEditingSlugAliases([]);
    setCatSlug('');
    setCatNameFa('');
    setCatNameEn('');
    setCatDescFa('');
    setCatDescEn('');
    setCatBaseType('rug');
    setCatFilters([...DEFAULT_CATEGORY_FILTERS]);
    setCatMaterials(baseMats);
    setCatHashtags(baseTags);
    setCatSortOrder(categories.length + 1);
    setCatIsActive(true);
    setCatPriceInquiryOnly(false);
    setCatShowLastPriceOnInquiry(false);
    setCatUnitLabelFa(defaultUnit.unitFa);
    setCatUnitLabelEn(defaultUnit.unitEn);
    setCatMaxOrderQty(defaultUnit.defaultMaxQty != null ? String(defaultUnit.defaultMaxQty) : '');
    setCatHasSizeVariants(false);
    setNewMatValue('');
    setNewMatFa('');
    setNewMatEn('');
    setNewTagFa('');
    setNewTagEn('');
    setCatEditorMode('create');
  };

  const openEditCategoryForm = (cat: CategoryDefinition) => {
    const defaultUnit = getBaseTypeDefaultUnit(cat.baseType);
    setEditingCatId(cat.id);
    setEditingOriginalSlug(cat.slug);
    setEditingSlugAliases(Array.isArray(cat.slugAliases) ? cat.slugAliases : []);
    setCatSlug(cat.slug);
    setCatNameFa(cat.nameFa);
    setCatNameEn(cat.nameEn);
    setCatDescFa(cat.descriptionFa || '');
    setCatDescEn(cat.descriptionEn || '');
    setCatBaseType(cat.baseType);
    setCatFilters([...(cat.filtersConfig || DEFAULT_CATEGORY_FILTERS)]);
    setCatMaterials([...(cat.materialsConfig || [])]);
    setCatHashtags([...(cat.hashtags || [])]);
    setCatSortOrder(cat.sortOrder ?? 1);
    setCatIsActive(cat.isActive);
    setCatPriceInquiryOnly(Boolean(cat.priceInquiryOnly));
    setCatShowLastPriceOnInquiry(Boolean(cat.priceInquiryOnly && cat.showLastPriceOnInquiry));
    setCatUnitLabelFa(cat.unitLabelFa || defaultUnit.unitFa);
    setCatUnitLabelEn(cat.unitLabelEn || defaultUnit.unitEn);
    setCatMaxOrderQty(cat.maxOrderQty != null ? String(cat.maxOrderQty) : '');
    setCatHasSizeVariants(Boolean(cat.hasSizeVariants));
    setNewMatValue('');
    setNewMatFa('');
    setNewMatEn('');
    setNewTagFa('');
    setNewTagEn('');
    setCatEditorMode('edit');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNameFa = sanitizeTypedInput(catNameFa, { maxLength: INPUT_LIMITS.categoryName }).trim();
    const cleanNameEn = sanitizeTypedInput(catNameEn, { maxLength: INPUT_LIMITS.categoryName }).trim();
    const cleanedSlug = sanitizeSlugInput(catSlug || cleanNameEn);

    if (!cleanNameFa || !cleanNameEn || !cleanedSlug) {
      onFeedback(
        isFa ? 'عنوان فارسی، انگلیسی و شناسه URL دسته الزامی است.' : 'Persian/English names and slug are required.',
        true
      );
      return;
    }

    const parsedMaxQty =
      catMaxOrderQty.trim() === ''
        ? null
        : Number.isSafeInteger(Number(catMaxOrderQty)) && Number(catMaxOrderQty) >= 1
          ? Number(catMaxOrderQty)
          : undefined;

    if (parsedMaxQty === undefined) {
      onFeedback(
        isFa ? 'سقف تعداد سفارش باید خالی یا عدد صحیح مثبت باشد.' : 'Max order qty must be positive.',
        true
      );
      return;
    }

    setCatSaving(true);
    try {
      const unitFa =
        sanitizeTypedInput(catUnitLabelFa, { maxLength: INPUT_LIMITS.shortLabel }).trim() ||
        getBaseTypeDefaultUnit(catBaseType).unitFa;
      const unitEn =
        sanitizeTypedInput(catUnitLabelEn, { maxLength: INPUT_LIMITS.shortLabel }).trim() ||
        getBaseTypeDefaultUnit(catBaseType).unitEn;
      const showLastPrice = catPriceInquiryOnly ? catShowLastPriceOnInquiry : false;
      const cleanDescFa = sanitizeTypedInput(catDescFa, {
        maxLength: INPUT_LIMITS.categoryDescription,
      }).trim();
      const cleanDescEn = sanitizeTypedInput(catDescEn, {
        maxLength: INPUT_LIMITS.categoryDescription,
      }).trim();

      if (catEditorMode === 'create') {
        await createCategory({
          slug: cleanedSlug,
          nameFa: cleanNameFa,
          nameEn: cleanNameEn,
          descriptionFa: cleanDescFa || undefined,
          descriptionEn: cleanDescEn || undefined,
          baseType: catBaseType,
          filtersConfig: catFilters,
          hashtags: catHashtags,
          materialsConfig: catMaterials.length > 0 ? catMaterials : getMaterialsForCategory(catBaseType),
          sortOrder: Number(catSortOrder) || categories.length + 1,
          isActive: catIsActive,
          priceInquiryOnly: catPriceInquiryOnly,
          showLastPriceOnInquiry: showLastPrice,
          unitLabelFa: unitFa,
          unitLabelEn: unitEn,
          maxOrderQty: parsedMaxQty,
          hasSizeVariants: catHasSizeVariants,
        });
        onFeedback(isFa ? `دسته «${cleanNameFa}» ایجاد شد.` : `Category "${cleanNameEn}" created.`);
      } else if (catEditorMode === 'edit' && editingCatId) {
        const nextAliases = [...editingSlugAliases];
        if (editingOriginalSlug && editingOriginalSlug !== cleanedSlug && !nextAliases.includes(editingOriginalSlug)) {
          nextAliases.push(editingOriginalSlug);
        }
        await updateCategory(editingCatId, {
          slug: cleanedSlug,
          slugAliases: nextAliases.filter((a) => a && a !== cleanedSlug),
          nameFa: cleanNameFa,
          nameEn: cleanNameEn,
          descriptionFa: cleanDescFa,
          descriptionEn: cleanDescEn,
          baseType: catBaseType,
          filtersConfig: catFilters,
          hashtags: catHashtags,
          materialsConfig: catMaterials,
          sortOrder: Number(catSortOrder) || 1,
          isActive: catIsActive,
          priceInquiryOnly: catPriceInquiryOnly,
          showLastPriceOnInquiry: showLastPrice,
          unitLabelFa: unitFa,
          unitLabelEn: unitEn,
          maxOrderQty: parsedMaxQty,
          hasSizeVariants: catHasSizeVariants,
        });
        onFeedback(isFa ? `تنظیمات و آدرس دسته «${cleanNameFa}» ذخیره شد.` : `Category "${cleanNameEn}" updated.`);
      }

      setCatEditorMode('closed');
      setEditingCatId(null);
    } catch (err: any) {
      onFeedback(err?.message || (isFa ? 'خطا در ذخیره دسته‌بندی' : 'Failed to save category'), true);
    } finally {
      setCatSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
          <div>
            <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-[#304b3d]" />
              <span>
                {isFa
                  ? 'مدیریت نام نمایشی، آدرس URL، فیلترها و هشتگ‌های تمام دسته‌بندی‌ها'
                  : 'All Category Display Names, URL Slugs, Filters & Hashtags'}
              </span>
            </h3>
            <p className="text-xs text-[#64756d] mt-0.5">
              {isFa
                ? 'نام نمایشی و مسیر URL (/dotkala/dotvisionx/:slug) تمام دسته‌ها از جمله ۴ دسته پایه قابل ویرایش است و آدرس‌های قبلی به‌صورت خودکار پشتیبانی می‌شوند.'
                : 'Edit display names and URL slugs (/dotkala/dotvisionx/:slug) for all categories including core types with automatic alias resolution.'}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateCategoryForm}
            className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isFa ? 'ساخت دسته‌بندی جدید' : 'Create Category'}</span>
          </button>
        </div>

        {catEditorMode !== 'closed' && (
          <form
            onSubmit={handleSaveCategory}
            className="rounded-2xl border border-[#bdd1c3] bg-[#f7f6f2] p-4 sm:p-5 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#dce4db] pb-3">
              <h4 className="text-xs font-black text-[#25332d]">
                {catEditorMode === 'create'
                  ? isFa
                    ? 'ایجاد دسته‌بندی جدید'
                    : 'Create New Category'
                  : isFa
                    ? `ویرایش دسته‌بندی «${catNameFa}»`
                    : `Edit Category "${catNameEn}"`}
              </h4>
              <button
                type="button"
                aria-label={isFa ? 'بستن فرم دسته‌بندی' : 'Close category form'}
                onClick={() => {
                  setCatEditorMode('closed');
                  setEditingCatId(null);
                }}
                className="p-1.5 rounded-lg text-[#4c5e56] hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#4c5e56]">
                  {isFa ? 'نام نمایشی فارسی *' : 'Display Name (FA) *'}
                </span>
                <input
                  type="text"
                  required
                  maxLength={INPUT_LIMITS.categoryName}
                  value={catNameFa}
                  onChange={(e) =>
                    setCatNameFa(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.categoryName }))
                  }
                  placeholder={isFa ? 'مثال: پارکت و لمینت' : 'Persian name'}
                  className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#4c5e56]">
                  {isFa ? 'نام نمایشی انگلیسی *' : 'Display Name (EN) *'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  required
                  maxLength={INPUT_LIMITS.categoryName}
                  value={catNameEn}
                  onChange={(e) => {
                    const val = sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.categoryName });
                    setCatNameEn(val);
                    if (catEditorMode === 'create') {
                      setCatSlug(sanitizeSlugInput(val));
                    }
                  }}
                  placeholder="e.g. Hardwood Parquet"
                  className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#4c5e56]">
                  {isFa ? 'شناسه آدرس در نوار مرورگر (Slug) *' : 'Address Bar URL Slug *'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  required
                  maxLength={INPUT_LIMITS.slug}
                  value={catSlug}
                  onChange={(e) => setCatSlug(sanitizeSlugInput(e.target.value))}
                  placeholder="parquet-laminate"
                  className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-mono text-[#25332d]"
                />
                <span className="text-[10px] text-[#304b3d] block font-mono truncate" dir="ltr">
                  /dotkala/dotvisionx/{catSlug || '...'}
                </span>
                {editingSlugAliases.length > 0 && (
                  <span className="text-[10px] text-[#64756d] block leading-relaxed">
                    {isFa ? 'آدرس‌های قبلی فعال:' : 'Active aliases:'}{' '}
                    <span className="font-mono">{editingSlugAliases.join(', ')}</span>
                  </span>
                )}
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 block">
                  <span className="text-xs font-bold text-[#4c5e56]">{isFa ? 'ترتیب' : 'Order'}</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={catSortOrder}
                    onChange={(e) => setCatSortOrder(Number(e.target.value) || 1)}
                    className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs font-bold text-[#25332d] tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2 pt-6 text-xs font-bold text-[#25332d] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={catIsActive}
                    onChange={(e) => setCatIsActive(e.target.checked)}
                  />
                  <span>{isFa ? 'فعال' : 'Active'}</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#4c5e56]">
                  {isFa ? 'توضیحات فارسی دسته' : 'Description (FA)'}
                </span>
                <input
                  type="text"
                  maxLength={INPUT_LIMITS.categoryDescription}
                  value={catDescFa}
                  onChange={(e) =>
                    setCatDescFa(
                      sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.categoryDescription })
                    )
                  }
                  className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs font-bold text-[#4c5e56]">
                  {isFa ? 'توضیحات انگلیسی دسته' : 'Description (EN)'}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={INPUT_LIMITS.categoryDescription}
                  value={catDescEn}
                  onChange={(e) =>
                    setCatDescEn(
                      sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.categoryDescription })
                    )
                  }
                  className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                />
              </label>
            </div>

            {/* AR & 3D Base Engine Selector */}
            <div className="space-y-2">
              <span className="text-xs font-black text-[#25332d] block">
                {isFa
                  ? 'اتصال به موتور پردازش سه‌بعدی، انتخاب نهایی و AR (الزامی):'
                  : 'Bind to 3D / Final Selection / AR Engine (Required):'}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {BASE_TYPE_LABELS.map((bt) => {
                  const selected = catBaseType === bt.id;
                  const isLockedCoreEngine =
                    catEditorMode === 'edit' &&
                    Boolean(editingCatId && CORE_BASE_TYPES.includes(editingCatId as BaseProductType));
                  return (
                    <button
                      key={bt.id}
                      type="button"
                      disabled={isLockedCoreEngine}
                      onClick={() => {
                        if (isLockedCoreEngine) return;
                        setCatBaseType(bt.id);
                        if (catEditorMode === 'create') {
                          const defU = getBaseTypeDefaultUnit(bt.id);
                          setCatUnitLabelFa(defU.unitFa);
                          setCatUnitLabelEn(defU.unitEn);
                          setCatMaxOrderQty(defU.defaultMaxQty != null ? String(defU.defaultMaxQty) : '');
                        }
                      }}
                      className={`p-3 rounded-xl border text-start transition-colors ${
                        isLockedCoreEngine ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                      } ${
                        selected
                          ? 'border-[#304b3d] bg-[#edf5ef] text-[#25332d]'
                          : 'border-[#dce4db] bg-white text-[#4c5e56] hover:border-[#91ad98]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-black text-[#25332d]">
                        <span>{isFa ? bt.fa : bt.en}</span>
                        <span className="font-mono text-[10px] text-[#304b3d]">{bt.id}</span>
                      </div>
                      <p className="text-[11px] text-[#64756d] mt-1">
                        {isFa ? bt.engineFa : bt.engineEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filters Config */}
            <div className="space-y-2 rounded-xl border border-[#dce4db] bg-white p-3.5">
              <span className="text-xs font-black text-[#25332d] block">
                {isFa ? 'فیلترهای فعال در صفحه این دسته‌بندی:' : 'Active Storefront Filters:'}
              </span>
              <div className="flex flex-wrap gap-3">
                {ALL_CATEGORY_FILTERS.map((flt) => {
                  const checked = catFilters.includes(flt.key);
                  return (
                    <label
                      key={flt.key}
                      className="flex items-center gap-2 text-xs text-[#25332d] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setCatFilters((prev) =>
                            e.target.checked
                              ? [...new Set([...prev, flt.key])]
                              : prev.filter((k) => k !== flt.key)
                          );
                        }}
                      />
                      <span>{isFa ? flt.fa : flt.en}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Pricing Inquiry Layer + Category Units & Max Qty Config */}
            <div className="rounded-xl border border-[#dce4db] bg-white p-4 space-y-4">
              <div className="space-y-2.5">
                <span className="text-xs font-black text-[#25332d] block">
                  {isFa ? 'لایه قیمت‌گذاری و استعلام قیمت دسته:' : 'Category Pricing & Inquiry Mode:'}
                </span>
                <label className="flex items-start gap-2.5 text-xs text-[#25332d] cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={catPriceInquiryOnly}
                    onChange={(e) => {
                      setCatPriceInquiryOnly(e.target.checked);
                      if (!e.target.checked) setCatShowLastPriceOnInquiry(false);
                    }}
                  />
                  <span>
                    <strong className="block">
                      {isFa
                        ? 'فعال‌سازی دکمه استعلام قیمت (تبدیل قیمت همه کالاهای این دسته به استعلام)'
                        : 'Convert all product prices in this category to "Price Inquiry" CTA'}
                    </strong>
                    <span className="text-[11px] text-[#64756d]">
                      {isFa
                        ? 'امکان خرید آنلاین غیرفعال می‌شود و درخواست مشتری به چت مستقیم فروشنده یا پنل مدیر کل ارسال خواهد شد.'
                        : 'Disables direct cart checkout and routes customer requests to Seller chat or Admin.'}
                    </span>
                  </span>
                </label>

                {catPriceInquiryOnly && (
                  <label className="ms-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={catShowLastPriceOnInquiry}
                      onChange={(e) => setCatShowLastPriceOnInquiry(e.target.checked)}
                    />
                    <span>
                      <strong className="block">
                        {isFa
                          ? 'نمایش آخرین قیمت ثبت‌شده در کنار پیام استعلام'
                          : 'Show last recorded price alongside inquiry notice'}
                      </strong>
                      <span className="text-[11px] text-amber-800">
                        {isFa
                          ? 'به مشتری نمایش داده می‌شود که آخرین قیمت ثبت‌شده چقدر بوده و برای دریافت قیمت روز روی دکمه استعلام کلیک کند.'
                          : 'Displays the previously recorded price before requesting a quote.'}
                      </span>
                    </span>
                  </label>
                )}
              </div>

              <div className="border-t border-[#eceee9] pt-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#25332d]">
                    {isFa ? 'واحد شمارش کالا و سقف تعداد سفارش:' : 'Ordering Unit & Quantity Cap:'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCatMaxOrderQty('1')}
                      className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                        catMaxOrderQty === '1'
                          ? 'bg-[#304b3d] text-white border-[#304b3d]'
                          : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                      }`}
                    >
                      {isFa ? 'تک‌عددی (سقف ۱)' : 'Unique (Max 1)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatMaxOrderQty('2')}
                      className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                        catMaxOrderQty === '2'
                          ? 'bg-[#304b3d] text-white border-[#304b3d]'
                          : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                      }`}
                    >
                      {isFa ? 'جفتی (سقف ۲)' : 'Pair (Max 2)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatMaxOrderQty('')}
                      className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer ${
                        catMaxOrderQty === ''
                          ? 'bg-[#304b3d] text-white border-[#304b3d]'
                          : 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                      }`}
                    >
                      {isFa ? 'نامحدود' : 'Unlimited'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-[#4c5e56]">
                      {isFa ? 'واحد شمارش فارسی' : 'Persian Unit Label'}
                    </span>
                    <input
                      type="text"
                      maxLength={INPUT_LIMITS.shortLabel}
                      value={catUnitLabelFa}
                      onChange={(e) =>
                        setCatUnitLabelFa(
                          sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.shortLabel })
                        )
                      }
                      placeholder="تخته / رول / متر مربع"
                      className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-[#4c5e56]">
                      {isFa ? 'واحد انگلیسی' : 'English Unit Label'}
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={INPUT_LIMITS.shortLabel}
                      value={catUnitLabelEn}
                      onChange={(e) =>
                        setCatUnitLabelEn(
                          sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.shortLabel })
                        )
                      }
                      placeholder="Piece / Roll / Sq.m"
                      className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs text-[#25332d]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-[#4c5e56]">
                      {isFa ? 'سقف مجاز در هر سفارش' : 'Max Order Qty'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={catMaxOrderQty}
                      onChange={(e) => setCatMaxOrderQty(e.target.value.slice(0, 5))}
                      placeholder={isFa ? 'خالی = نامحدود' : 'Unlimited'}
                      className="w-full min-h-9 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums"
                    />
                  </label>
                </div>

                <div className="border-t border-[#eceee9] pt-3">
                  <label className="flex items-start gap-2.5 text-xs text-[#25332d] cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={catHasSizeVariants}
                      onChange={(e) => setCatHasSizeVariants(e.target.checked)}
                    />
                    <span>
                      <strong className="block">
                        {isFa
                          ? 'آیا این کالا ممکن است اندازه‌های متفاوت و قیمت متفاوت داشته باشد؟'
                          : 'Can products in this category have multiple sizes with different prices?'}
                      </strong>
                      <span className="text-[11px] text-[#64756d]">
                        {isFa
                          ? 'امکان ثبت جدول سایزهای مختلف با ابعاد واقعی و قیمت جداگانه را برای فروشندگان فعال می‌کند.'
                          : 'Enables dynamic multi-size and multi-price variant rows in product forms.'}
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Materials & Hashtags Config */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-3">
                <span className="text-xs font-black text-[#25332d] block">
                  {isFa ? 'متریال‌های مجاز این دسته:' : 'Category Materials:'}
                </span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {catMaterials.map((mat, idx) => (
                    <div
                      key={`${mat.value}-${idx}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#f7f6f2] border border-[#eceee9] text-xs"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-bold text-[#25332d]">{mat.labelFa}</span>
                        <span className="text-[#64756d] mx-1">/</span>
                        <span className="text-[#4c5e56]">{mat.labelEn}</span>
                        <span className="text-[10px] font-mono text-[#73847b] ms-2">({mat.value})</span>
                      </div>
                      <button
                        type="button"
                        aria-label={isFa ? 'حذف متریال' : 'Remove material'}
                        onClick={() => setCatMaterials((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={INPUT_LIMITS.shortLabel}
                    placeholder="key (e.g. wool)"
                    value={newMatValue}
                    onChange={(e) => setNewMatValue(sanitizeSlugInput(e.target.value))}
                    className="min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-[11px]"
                  />
                  <input
                    type="text"
                    maxLength={INPUT_LIMITS.shortLabel}
                    placeholder={isFa ? 'عنوان فارسی' : 'Label FA'}
                    value={newMatFa}
                    onChange={(e) =>
                      setNewMatFa(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.shortLabel }))
                    }
                    className="min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-[11px]"
                  />
                  <div className="flex gap-1">
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={INPUT_LIMITS.shortLabel}
                      placeholder="Label EN"
                      value={newMatEn}
                      onChange={(e) =>
                        setNewMatEn(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.shortLabel }))
                      }
                      className="min-h-8 w-full rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2 text-[11px]"
                    />
                    <button
                      type="button"
                      aria-label={isFa ? 'افزودن متریال' : 'Add material'}
                      onClick={() => {
                        const val = sanitizeSlugInput(newMatValue);
                        const fa = newMatFa.trim();
                        if (!val || !fa) return;
                        setCatMaterials((prev) => [
                          ...prev.filter((m) => m.value !== val),
                          { value: val, labelFa: fa, labelEn: newMatEn.trim() || val },
                        ]);
                        setNewMatValue('');
                        setNewMatFa('');
                        setNewMatEn('');
                      }}
                      className="px-2.5 rounded-lg bg-[#304b3d] text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#dce4db] bg-white p-3.5 space-y-3">
                <span className="text-xs font-black text-[#25332d] block">
                  {isFa ? 'هشتگ‌های انحصاری دسته:' : 'Curated Category Hashtags:'}
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                  {catHashtags.map((tag, idx) => (
                    <span
                      key={`${tag.fa}-${tag.en}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#edf2eb] border border-[#dce4db] text-xs font-bold text-[#25332d]"
                    >
                      <span>#{isFa ? tag.fa : tag.en}</span>
                      <button
                        type="button"
                        aria-label={isFa ? 'حذف هشتگ' : 'Remove tag'}
                        onClick={() => setCatHashtags((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-700 hover:text-rose-900 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={INPUT_LIMITS.tag}
                    placeholder={isFa ? 'هشتگ فارسی' : 'Tag FA'}
                    value={newTagFa}
                    onChange={(e) =>
                      setNewTagFa(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.tag }))
                    }
                    className="flex-1 min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px]"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={INPUT_LIMITS.tag}
                    placeholder="Tag EN"
                    value={newTagEn}
                    onChange={(e) =>
                      setNewTagEn(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.tag }))
                    }
                    className="flex-1 min-h-8 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const fa = newTagFa.trim().replace(/^#/, '');
                      const en = newTagEn.trim().replace(/^#/, '');
                      if (!fa && !en) return;
                      setCatHashtags((prev) => [...prev, { fa: fa || en, en: en || fa }]);
                      setNewTagFa('');
                      setNewTagEn('');
                    }}
                    className="px-3 min-h-8 rounded-lg bg-[#304b3d] text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    {isFa ? 'افزودن' : 'Add'}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#dce4db]">
              <button
                type="button"
                onClick={() => {
                  setCatEditorMode('closed');
                  setEditingCatId(null);
                }}
                className="min-h-10 px-4 py-2 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={catSaving}
                className="min-h-10 px-5 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {catSaving
                    ? isFa
                      ? 'در حال ذخیره...'
                      : 'Saving...'
                    : isFa
                      ? 'ذخیره دسته‌بندی'
                      : 'Save Category'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Categories List */}
        <div className="space-y-2.5">
          {categories.map((cat) => {
            const isCore = CORE_BASE_TYPES.includes(cat.id as BaseProductType);
            const baseInfo = BASE_TYPE_LABELS.find((b) => b.id === cat.baseType);
            const prodCount = products.filter(
              (p) => getEffectiveProductCategorySlug(p, categories) === cat.slug
            ).length;
            return (
              <div
                key={cat.id}
                className="p-4 rounded-2xl border border-[#dce4db] bg-[#fbfbf9] flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-black text-[#25332d]">{isFa ? cat.nameFa : cat.nameEn}</span>
                    <span className="font-mono text-[11px] text-[#64756d]" dir="ltr">
                      /dotkala/dotvisionx/{cat.slug}
                    </span>
                    {!cat.isActive && (
                      <span className="text-[11px] font-bold text-amber-700">
                        · {isFa ? 'غیرفعال' : 'Inactive'}
                      </span>
                    )}
                    {isCore && (
                      <span className="text-[11px] font-bold text-[#304b3d]">
                        · {isFa ? 'هسته سیستم' : 'Core Engine'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#4c5e56] flex flex-wrap items-center gap-3 tabular-nums">
                    <span>
                      {isFa ? 'موتور AR:' : 'Engine:'} <strong>{isFa ? baseInfo?.fa : baseInfo?.en}</strong>
                    </span>
                    <span>
                      {isFa ? 'محصولات:' : 'Products:'} <strong>{prodCount}</strong>
                    </span>
                    <span>
                      {isFa ? 'فیلترها:' : 'Filters:'} <strong>{cat.filtersConfig?.length || 0}</strong>
                    </span>
                    <span>
                      {isFa ? 'هشتگ‌ها:' : 'Tags:'} <strong>{cat.hashtags?.length || 0}</strong>
                    </span>
                    <span>
                      {isFa ? 'واحد:' : 'Unit:'}{' '}
                      <strong>{cat.unitLabelFa || getBaseTypeDefaultUnit(cat.baseType).unitFa}</strong>
                    </span>
                    {cat.maxOrderQty != null && (
                      <span className="rounded bg-[#edf2eb] px-1.5 py-0.5 font-bold text-[#304b3d]">
                        {isFa ? `سقف ${cat.maxOrderQty}` : `Max ${cat.maxOrderQty}`}
                      </span>
                    )}
                    {cat.hasSizeVariants && (
                      <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 font-bold text-blue-800">
                        {isFa ? 'تنوع سایز/قیمت' : 'Size Variants'}
                      </span>
                    )}
                    {cat.priceInquiryOnly && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">
                        {isFa
                          ? cat.showLastPriceOnInquiry
                            ? 'استعلام قیمت (+آخرین قیمت)'
                            : 'فقط استعلام قیمت'
                          : 'Price Inquiry'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await updateCategory(cat.id, { isActive: !cat.isActive });
                        onFeedback(
                          isFa
                            ? `دسته «${cat.nameFa}» ${cat.isActive ? 'غیرفعال' : 'فعال'} شد.`
                            : `Category ${cat.isActive ? 'disabled' : 'enabled'}.`
                        );
                      } catch (err: any) {
                        onFeedback(err?.message || 'Error updating status', true);
                      }
                    }}
                    className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      cat.isActive
                        ? 'border-[#bdd1c3] bg-[#edf5ef] text-[#285e3c]'
                        : 'border-[#dce4db] bg-white text-[#64756d]'
                    }`}
                  >
                    {cat.isActive ? (isFa ? 'فعال' : 'Active') : isFa ? 'غیرفعال' : 'Inactive'}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditCategoryForm(cat)}
                    className="min-h-9 px-3 py-1.5 rounded-xl border border-[#dce4db] bg-white text-xs font-bold text-[#25332d] hover:border-[#304b3d] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>{isFa ? 'ویرایش و آدرس' : 'Edit'}</span>
                  </button>

                  {!isCore && (
                    <button
                      type="button"
                      aria-label={isFa ? 'حذف دسته' : 'Delete Category'}
                      onClick={async () => {
                        if (prodCount > 0) {
                          onFeedback(
                            isFa
                              ? `این دسته دارای ${prodCount} محصول است؛ ابتدا محصولات را به دسته دیگری منتقل کنید.`
                              : `Category has ${prodCount} products; reassign them first.`,
                            true
                          );
                          return;
                        }
                        const ok = await requestAppConfirm({
                          title: isFa ? 'حذف دسته‌بندی' : 'Delete Category',
                          message: isFa
                            ? `آیا از حذف دسته‌بندی «${cat.nameFa}» اطمینان دارید؟`
                            : `Delete category "${cat.nameEn}"?`,
                          confirmLabel: isFa ? 'حذف' : 'Delete',
                          cancelLabel: isFa ? 'انصراف' : 'Cancel',
                          isDanger: true,
                          isFa,
                        });
                        if (!ok) return;
                        try {
                          await deleteCategory(cat.id);
                          onFeedback(isFa ? 'دسته‌بندی حذف شد.' : 'Category deleted.');
                        } catch (err: any) {
                          onFeedback(err?.message || 'Failed to delete category', true);
                        }
                      }}
                      className="min-h-9 p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                      title={isFa ? 'حذف دسته' : 'Delete Category'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
