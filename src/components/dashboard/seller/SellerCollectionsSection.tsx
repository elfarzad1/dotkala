import React, { useState } from 'react';
import { FolderKanban, Percent, Plus, Edit, Trash2 } from 'lucide-react';
import { ProductItem, StoreCollection } from '../../../types/database';
import {
  fromDateTimeLocalInput,
  getDiscountScheduleState,
  normalizeDiscountPercent,
  toDateTimeLocalInput,
} from '../../../utils/discount';
import { INPUT_LIMITS, sanitizeTypedInput } from '../../../utils/inputSanitizer';
import { requestAppConfirm } from '../../common/Toast';

export interface SellerCollectionsSectionProps {
  isFa: boolean;
  myCollections: StoreCollection[];
  maxCollections: number;
  sellerProducts: ProductItem[];
  createStoreCollection: (payload: {
    nameFa: string;
    nameEn?: string;
    description?: string;
    discountPercent?: number | null;
    discountStartsAt?: number | null;
    discountEndsAt?: number | null;
  }) => Promise<any>;
  updateStoreCollection: (
    collectionId: string,
    updates: Partial<{
      nameFa: string;
      nameEn: string;
      description: string;
      discountPercent: number | null;
      discountStartsAt: number | null;
      discountEndsAt: number | null;
      discountUpdatedAt: number | null;
    }>
  ) => Promise<void>;
  deleteStoreCollection: (collectionId: string) => Promise<void>;
  notifyFeedback: (text: string, isError?: boolean) => void;
}

export const SellerCollectionsSection: React.FC<SellerCollectionsSectionProps> = ({
  isFa,
  myCollections,
  maxCollections,
  sellerProducts,
  createStoreCollection,
  updateStoreCollection,
  deleteStoreCollection,
  notifyFeedback,
}) => {
  const [newColNameFa, setNewColNameFa] = useState('');
  const [newColNameEn, setNewColNameEn] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [newColDiscountPct, setNewColDiscountPct] = useState('');
  const [newColDiscountStarts, setNewColDiscountStarts] = useState('');
  const [newColDiscountEnds, setNewColDiscountEnds] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editColNameFa, setEditColNameFa] = useState('');
  const [editColNameEn, setEditColNameEn] = useState('');
  const [editColDesc, setEditColDesc] = useState('');
  const [editColDiscountPct, setEditColDiscountPct] = useState('');
  const [editColDiscountStarts, setEditColDiscountStarts] = useState('');
  const [editColDiscountEnds, setEditColDiscountEnds] = useState('');
  const [savingCol, setSavingCol] = useState(false);

  return (
    <div className="max-w-4xl space-y-5">
      <div className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#eceee9]">
          <div>
            <h3 className="text-sm font-black text-[#25332d] flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-[#304b3d]" />
              <span>{isFa ? 'مدیریت کالکشن‌های اختصاصی غرفه' : 'Storefront Collections Manager'}</span>
            </h3>
            <p className="text-xs text-[#64756d] mt-0.5">
              {isFa
                ? 'محصولات خود از دسته‌های مختلف (فرش، کاغذدیواری، پارکت و ...) را در کالکشن‌های موضوعی گروه‌بندی کنید.'
                : 'Group products from different categories under curated storefront collections.'}
            </p>
          </div>
          <div className="text-xs font-black text-[#304b3d] tabular-nums">
            {myCollections.length} / {maxCollections} {isFa ? 'کالکشن' : 'collections'}
          </div>
        </div>

        {/* Quota Progress Bar */}
        <div className="space-y-1.5">
          <div className="w-full h-2 rounded-full bg-[#edf2eb] overflow-hidden">
            <div
              className="h-full bg-[#304b3d] transition-all"
              style={{
                width: `${Math.min(100, (myCollections.length / Math.max(1, maxCollections)) * 100)}%`,
              }}
            />
          </div>
          {myCollections.length >= maxCollections && (
            <p className="text-[11px] font-bold text-amber-700">
              {isFa
                ? `شما به سقف مجاز ${maxCollections} کالکشن رسیده‌اید. برای افزایش سهمیه با مدیر کل تماس بگیرید.`
                : `You have reached your ${maxCollections}-collection quota. Contact Admin to increase.`}
            </p>
          )}
        </div>

        {/* Create Collection Form */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newColNameFa.trim()) return;
            const pct = normalizeDiscountPercent(newColDiscountPct);
            const startsAt = pct > 0 ? fromDateTimeLocalInput(newColDiscountStarts) : null;
            const endsAt = pct > 0 ? fromDateTimeLocalInput(newColDiscountEnds) : null;
            if (pct > 0 && startsAt != null && endsAt != null && endsAt < startsAt) {
              notifyFeedback(
                isFa ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.' : 'End date cannot precede start date.',
                true
              );
              return;
            }
            setCreatingCol(true);
            try {
              await createStoreCollection({
                nameFa: newColNameFa.trim(),
                nameEn: newColNameEn.trim() || undefined,
                description: newColDesc.trim() || undefined,
                discountPercent: pct > 0 ? pct : null,
                discountStartsAt: startsAt,
                discountEndsAt: endsAt,
              });
              const createdTitle = newColNameFa.trim();
              setNewColNameFa('');
              setNewColNameEn('');
              setNewColDesc('');
              setNewColDiscountPct('');
              setNewColDiscountStarts('');
              setNewColDiscountEnds('');
              notifyFeedback(
                isFa ? `کالکشن «${createdTitle}» ساخته شد.` : `Collection "${createdTitle}" created.`
              );
            } catch (err: any) {
              notifyFeedback(err?.message || (isFa ? 'خطا در ساخت کالکشن' : 'Failed to create collection'), true);
            } finally {
              setCreatingCol(false);
            }
          }}
          className="rounded-xl border border-[#dce4db] bg-[#f7f6f2] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'نام فارسی کالکشن *' : 'Collection Name (FA) *'}
              </span>
              <input
                type="text"
                required
                maxLength={INPUT_LIMITS.shortLabel}
                disabled={myCollections.length >= maxCollections}
                value={newColNameFa}
                onChange={(e) => setNewColNameFa(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
                placeholder={isFa ? 'مثال: کالکشن پاییزه ونتو' : 'Collection name'}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] disabled:opacity-50"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'نام انگلیسی (اختیاری)' : 'English Name (optional)'}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={INPUT_LIMITS.shortLabel}
                disabled={myCollections.length >= maxCollections}
                value={newColNameEn}
                onChange={(e) => setNewColNameEn(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
                placeholder="e.g. Veneto Autumn"
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] disabled:opacity-50"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-[#4c5e56]">
                {isFa ? 'توضیح کوتاه (اختیاری)' : 'Short Description'}
              </span>
              <input
                type="text"
                maxLength={140}
                disabled={myCollections.length >= maxCollections}
                value={newColDesc}
                onChange={(e) => setNewColDesc(sanitizeTypedInput(e.target.value, 140))}
                placeholder={isFa ? 'توضیح درباره تم و کاربرد کالکشن...' : 'Theme or style summary...'}
                className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-white px-3 text-xs text-[#25332d] disabled:opacity-50"
              />
            </label>
          </div>

          {/* Collection Timed Discount Inputs */}
          <div className="rounded-xl border border-[#dce4db] bg-white p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-[#304b3d] flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5" />
                <span>{isFa ? 'تخفیف زمان‌دار کل کالکشن (اختیاری)' : 'Timed Collection Discount (Optional)'}</span>
              </span>
              <span className="text-[11px] text-[#64756d]">
                {isFa
                  ? 'اگر روی کالکشن و محصول هر دو تخفیف ثبت شود، فقط آخرین تخفیف اعمال‌شده محاسبه می‌شود.'
                  : 'Last-applied wins if both collection and product discounts are active.'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[#4c5e56]">
                  {isFa ? 'درصد تخفیف (۰ تا ۹۹٪)' : 'Discount % (0–99)'}
                </span>
                <input
                  type="number"
                  min="0"
                  max="99"
                  step="1"
                  disabled={myCollections.length >= maxCollections}
                  value={newColDiscountPct}
                  onChange={(e) => setNewColDiscountPct(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-10 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums disabled:opacity-50"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[#4c5e56]">
                  {isFa ? 'شروع (اختیاری)' : 'Starts At (Optional)'}
                </span>
                <input
                  type="datetime-local"
                  dir="ltr"
                  disabled={myCollections.length >= maxCollections || normalizeDiscountPercent(newColDiscountPct) <= 0}
                  value={newColDiscountStarts}
                  onChange={(e) => setNewColDiscountStarts(e.target.value)}
                  className="w-full min-h-10 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] font-bold text-[#4c5e56]">
                  {isFa ? 'پایان (اختیاری)' : 'Ends At (Optional)'}
                </span>
                <input
                  type="datetime-local"
                  dir="ltr"
                  disabled={myCollections.length >= maxCollections || normalizeDiscountPercent(newColDiscountPct) <= 0}
                  value={newColDiscountEnds}
                  onChange={(e) => setNewColDiscountEnds(e.target.value)}
                  className="w-full min-h-10 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingCol || !newColNameFa.trim() || myCollections.length >= maxCollections}
              className="min-h-10 px-4 py-2 rounded-xl bg-[#304b3d] hover:bg-[#24392e] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingCol ? (isFa ? 'در حال ساخت...' : 'Creating...') : isFa ? 'ایجاد کالکشن جدید' : 'Create Collection'}</span>
            </button>
          </div>
        </form>

        {/* Collections List */}
        <div className="space-y-2.5">
          {myCollections.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64756d] border border-dashed border-[#dce4db] rounded-2xl">
              {isFa ? 'هنوز هیچ کالکشنی برای غرفه خود نساخته‌اید.' : 'No collections created yet.'}
            </div>
          ) : (
            myCollections.map((col) => {
              const colProductsCount = sellerProducts.filter(
                (p) =>
                  p.collectionId === col.id ||
                  (p.tags || []).some(
                    (t) => t === `collection:${col.nameFa}` || (col.nameEn && t === `collection:${col.nameEn}`)
                  )
              ).length;
              const isEditing = editingColId === col.id;
              const colPct = normalizeDiscountPercent(col.discountPercent);
              const colSchedule = getDiscountScheduleState(colPct, col.discountStartsAt, col.discountEndsAt);

              return (
                <div
                  key={col.id}
                  className="p-4 rounded-xl border border-[#dce4db] bg-[#fbfbf9] space-y-3"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          maxLength={INPUT_LIMITS.shortLabel}
                          value={editColNameFa}
                          onChange={(e) => setEditColNameFa(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
                          className="min-h-10 rounded-lg border border-[#dce4db] bg-white px-3 text-xs font-bold text-[#25332d]"
                          placeholder={isFa ? 'نام فارسی' : 'Name FA'}
                        />
                        <input
                          type="text"
                          dir="ltr"
                          maxLength={INPUT_LIMITS.shortLabel}
                          value={editColNameEn}
                          onChange={(e) => setEditColNameEn(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
                          className="min-h-10 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                          placeholder="Name EN"
                        />
                        <input
                          type="text"
                          maxLength={140}
                          value={editColDesc}
                          onChange={(e) => setEditColDesc(sanitizeTypedInput(e.target.value, 140))}
                          className="min-h-10 rounded-lg border border-[#dce4db] bg-white px-3 text-xs text-[#25332d]"
                          placeholder={isFa ? 'توضیحات' : 'Description'}
                        />
                      </div>

                      {/* Edit Collection Timed Discount */}
                      <div className="rounded-xl border border-[#dce4db] bg-white p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#304b3d] flex items-center gap-1">
                            <Percent className="w-3.5 h-3.5" />
                            <span>{isFa ? 'درصد تخفیف و زمان‌بندی کالکشن' : 'Collection Discount & Schedule'}</span>
                          </span>
                          {(normalizeDiscountPercent(editColDiscountPct) > 0 || editColDiscountStarts || editColDiscountEnds) && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditColDiscountPct('');
                                setEditColDiscountStarts('');
                                setEditColDiscountEnds('');
                              }}
                              className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                            >
                              {isFa ? 'حذف تخفیف کالکشن' : 'Clear Discount'}
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="number"
                            min="0"
                            max="99"
                            step="1"
                            value={editColDiscountPct}
                            onChange={(e) => setEditColDiscountPct(e.target.value)}
                            placeholder={isFa ? 'درصد تخفیف (۰-۹۹)' : 'Discount %'}
                            className="min-h-10 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-3 text-xs font-bold text-[#25332d] tabular-nums"
                          />
                          <input
                            type="datetime-local"
                            dir="ltr"
                            value={editColDiscountStarts}
                            onChange={(e) => setEditColDiscountStarts(e.target.value)}
                            disabled={normalizeDiscountPercent(editColDiscountPct) <= 0}
                            className="min-h-10 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                          />
                          <input
                            type="datetime-local"
                            dir="ltr"
                            value={editColDiscountEnds}
                            onChange={(e) => setEditColDiscountEnds(e.target.value)}
                            disabled={normalizeDiscountPercent(editColDiscountPct) <= 0}
                            className="min-h-10 rounded-lg border border-[#dce4db] bg-[#f7f6f2] px-2.5 text-[11px] text-[#25332d] disabled:opacity-40"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingColId(null)}
                          className="min-h-10 px-3 py-1.5 rounded-lg border border-[#dce4db] bg-white text-xs font-bold text-[#4c5e56] cursor-pointer"
                        >
                          {isFa ? 'انصراف' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={savingCol || !editColNameFa.trim()}
                          onClick={async () => {
                            const nextPct = normalizeDiscountPercent(editColDiscountPct);
                            const nextStarts = nextPct > 0 ? fromDateTimeLocalInput(editColDiscountStarts) : null;
                            const nextEnds = nextPct > 0 ? fromDateTimeLocalInput(editColDiscountEnds) : null;
                            if (nextPct > 0 && nextStarts != null && nextEnds != null && nextEnds < nextStarts) {
                              notifyFeedback(
                                isFa ? 'تاریخ پایان تخفیف نباید قبل از تاریخ شروع باشد.' : 'End date cannot precede start date.',
                                true
                              );
                              return;
                            }
                            const discChanged =
                              nextPct !== colPct ||
                              (nextStarts ?? null) !== (col.discountStartsAt ?? null) ||
                              (nextEnds ?? null) !== (col.discountEndsAt ?? null);
                            setSavingCol(true);
                            try {
                              await updateStoreCollection(col.id, {
                                nameFa: editColNameFa.trim(),
                                nameEn: editColNameEn.trim(),
                                description: editColDesc.trim(),
                                ...(discChanged
                                  ? nextPct > 0
                                    ? {
                                        discountPercent: nextPct,
                                        discountStartsAt: nextStarts,
                                        discountEndsAt: nextEnds,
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
                              setEditingColId(null);
                              notifyFeedback(isFa ? 'کالکشن ویرایش شد.' : 'Collection updated.');
                            } catch (err: any) {
                              notifyFeedback(err?.message || 'Error updating collection', true);
                            } finally {
                              setSavingCol(false);
                            }
                          }}
                          className="min-h-10 px-4 py-1.5 rounded-lg bg-[#304b3d] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isFa ? 'ذخیره' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-black text-[#25332d]">{col.nameFa}</span>
                          {col.nameEn && (
                            <span className="text-[#64756d] font-mono text-[11px]" dir="ltr">
                              ({col.nameEn})
                            </span>
                          )}
                          <span className="text-[#304b3d] font-bold tabular-nums">
                            · {colProductsCount} {isFa ? 'محصول' : 'items'}
                          </span>
                          {colPct > 0 && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums ${
                                colSchedule === 'active'
                                  ? 'bg-rose-600 text-white'
                                  : colSchedule === 'scheduled'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {isFa ? `${colPct.toLocaleString('fa-IR')}٪ تخفیف` : `${colPct}% OFF`}
                              {colSchedule === 'scheduled' && (isFa ? ' · زمان‌بندی شده' : ' · Scheduled')}
                              {colSchedule === 'expired' && (isFa ? ' · منقضی' : ' · Expired')}
                            </span>
                          )}
                        </div>
                        {col.description && (
                          <p className="text-[11px] text-[#64756d] truncate">{col.description}</p>
                        )}
                        {colPct > 0 && (col.discountStartsAt || col.discountEndsAt) && (
                          <p className="text-[10px] text-[#64756d] tabular-nums">
                            {col.discountStartsAt && (
                              <span>
                                {isFa ? 'شروع' : 'Start'}: {new Date(col.discountStartsAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                              </span>
                            )}
                            {col.discountStartsAt && col.discountEndsAt && ' · '}
                            {col.discountEndsAt && (
                              <span>
                                {isFa ? 'پایان' : 'End'}: {new Date(col.discountEndsAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                              </span>
                            )}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingColId(col.id);
                            setEditColNameFa(col.nameFa);
                            setEditColNameEn(col.nameEn || '');
                            setEditColDesc(col.description || '');
                            setEditColDiscountPct(col.discountPercent && col.discountPercent > 0 ? String(col.discountPercent) : '');
                            setEditColDiscountStarts(toDateTimeLocalInput(col.discountStartsAt));
                            setEditColDiscountEnds(toDateTimeLocalInput(col.discountEndsAt));
                          }}
                          className="min-h-10 min-w-10 flex items-center justify-center p-2 rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#304b3d] cursor-pointer"
                          aria-label={isFa ? `ویرایش کالکشن ${col.nameFa}` : `Edit collection ${col.nameFa}`}
                          title={isFa ? 'ویرایش کالکشن و تخفیف' : 'Edit Collection & Discount'}
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await requestAppConfirm({
                              title: isFa ? 'حذف کالکشن' : 'Delete Collection',
                              message: isFa
                                ? `کالکشن «${col.nameFa}» حذف شود؟ (محصولات داخل آن حذف نمی‌شوند و فقط از این کالکشن جدا می‌شوند)`
                                : `Delete collection "${col.nameFa}"? Products remain in your catalog.`,
                              confirmLabel: isFa ? 'حذف کالکشن' : 'Delete',
                              cancelLabel: isFa ? 'انصراف' : 'Cancel',
                              isDanger: true,
                              isFa,
                            });
                            if (!ok) return;
                            try {
                              await deleteStoreCollection(col.id);
                              notifyFeedback(isFa ? 'کالکشن حذف شد.' : 'Collection deleted.');
                            } catch (err: any) {
                              notifyFeedback(err?.message || 'Failed to delete collection', true);
                            }
                          }}
                          className="min-h-10 min-w-10 flex items-center justify-center p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                          aria-label={isFa ? `حذف کالکشن ${col.nameFa}` : `Delete collection ${col.nameFa}`}
                          title={isFa ? 'حذف کالکشن' : 'Delete Collection'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
