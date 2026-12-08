import React, { useEffect, useState, useCallback } from 'react';
import {
  TicketPercent,
  Plus,
  Power,
  Trash2,
  Edit3,
  Check,
  CalendarClock,
  Sparkles,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { DiscountCoupon } from '../../types/database';
import { calculateCouponDiscount, isValidCouponCodeFormat, normalizeCouponCode } from '../../utils/coupon';
import { localAuthMode } from '../../lib/localAuth';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import { INPUT_LIMITS, sanitizeTypedInput, hasDisruptivePattern } from '../../utils/inputSanitizer';

interface CouponManagementPanelProps {
  isFa: boolean;
}

function toDatetimeLocalValue(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): number | null {
  if (!val.trim()) return null;
  const parsed = new Date(val).getTime();
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export default function CouponManagementPanel({ isFa }: CouponManagementPanelProps) {
  const [coupons, setCoupons] = useState<DiscountCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'expired'>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState('15');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('700000');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [maxTotalUses, setMaxTotalUses] = useState('');
  const [startsAtInput, setStartsAtInput] = useState('');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [isActive, setIsActive] = useState(true);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-coupons');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setCoupons(Array.isArray(data.coupons) ? data.coupons : []);
      } else {
        const saved = await secureGetItem<DiscountCoupon[]>('npv_coupons', []);
        setCoupons(Array.isArray(saved) ? saved : []);
      }
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در بارگذاری کدهای تخفیف' : 'Could not load coupons',
      });
    } finally {
      setLoading(false);
    }
  }, [isFa]);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  const resetForm = () => {
    setEditingId(null);
    setCode('');
    setTitle('');
    setDiscountType('percent');
    setDiscountValue('15');
    setMaxDiscountAmount('700000');
    setMinOrderAmount('0');
    setMaxTotalUses('');
    setStartsAtInput('');
    setExpiresAtInput('');
    setIsActive(true);
  };

  const generateCode = () => {
    const suffix = Math.random().toString(36).substring(2, 7).toUpperCase();
    setCode(`DVX-${suffix}`);
  };

  const startEdit = (c: DiscountCoupon) => {
    setEditingId(c.id);
    setCode(c.code);
    setTitle(c.title || '');
    setDiscountType(c.discountType);
    setDiscountValue(String(c.discountValue));
    setMaxDiscountAmount(c.maxDiscountAmount != null ? String(c.maxDiscountAmount) : '');
    setMinOrderAmount(String(c.minOrderAmount || 0));
    setMaxTotalUses(c.maxTotalUses != null ? String(c.maxTotalUses) : '');
    setStartsAtInput(toDatetimeLocalValue(c.startsAt));
    setExpiresAtInput(toDatetimeLocalValue(c.expiresAt));
    setIsActive(c.isActive);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasDisruptivePattern(code) || hasDisruptivePattern(title)) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'کاراکترهای غیرمجاز در کد یا عنوان تخفیف' : 'Invalid characters in coupon form',
      });
      return;
    }
    const numericValue = Number(discountValue);
    if (!Number.isInteger(numericValue) || numericValue <= 0) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'مقدار تخفیف معتبر نیست' : 'Invalid discount value',
      });
      return;
    }

    setSaving(true);
    try {
      const parsedMaxUses =
        maxTotalUses.trim() !== '' && Number.isInteger(Number(maxTotalUses)) && Number(maxTotalUses) > 0
          ? Number(maxTotalUses)
          : null;
      const payload = {
        ...(editingId ? {} : { code: code.trim().toUpperCase() }),
        title: title.trim(),
        discountType,
        discountValue: numericValue,
        maxDiscountAmount:
          discountType === 'percent' && maxDiscountAmount.trim() !== '' ? Number(maxDiscountAmount) : null,
        minOrderAmount: minOrderAmount.trim() !== '' ? Number(minOrderAmount) : 0,
        maxTotalUses: parsedMaxUses,
        startsAt: fromDatetimeLocalValue(startsAtInput),
        expiresAt: fromDatetimeLocalValue(expiresAtInput),
        isActive,
      };

      if (localAuthMode) {
        const res = await fetch(
          editingId ? `/api/local-coupons/${encodeURIComponent(editingId)}` : '/api/local-coupons',
          {
            method: editingId ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed');
        await loadCoupons();
      } else {
        const normalizedCode = normalizeCouponCode(code);
        if (!editingId && !isValidCouponCodeFormat(normalizedCode)) {
          throw new Error(isFa ? 'فرمت کد تخفیف نامعتبر است.' : 'Invalid coupon code.');
        }
        const now = Date.now();
        let nextList: DiscountCoupon[];
        if (editingId) {
          nextList = coupons.map((c) =>
            c.id === editingId
              ? {
                  ...c,
                  title: payload.title || null,
                  discountType: payload.discountType,
                  discountValue: payload.discountValue,
                  maxDiscountAmount: payload.maxDiscountAmount,
                  minOrderAmount: payload.minOrderAmount,
                  maxTotalUses: payload.maxTotalUses,
                  startsAt: payload.startsAt,
                  expiresAt: payload.expiresAt,
                  isActive: payload.isActive,
                  updatedAt: now,
                }
              : c
          );
        } else {
          if (coupons.some((c) => c.code.toUpperCase() === normalizedCode)) {
            throw new Error(isFa ? 'این کد تخفیف قبلاً ثبت شده است.' : 'Coupon already exists.');
          }
          const created: DiscountCoupon = {
            id: `cpn-${now}`,
            code: normalizedCode,
            title: payload.title || null,
            discountType: payload.discountType,
            discountValue: payload.discountValue,
            maxDiscountAmount: payload.maxDiscountAmount,
            minOrderAmount: payload.minOrderAmount,
            maxTotalUses: payload.maxTotalUses,
            isActive: payload.isActive,
            startsAt: payload.startsAt,
            expiresAt: payload.expiresAt,
            usedCount: 0,
            totalDiscounted: 0,
            createdAt: now,
            updatedAt: now,
          };
          nextList = [created, ...coupons];
        }
        await secureSetItem('npv_coupons', nextList, 'persistent');
        setCoupons(nextList);
      }

      resetForm();
      showAppToast({
        type: 'success',
        title: editingId
          ? isFa
            ? 'کد تخفیف بروزرسانی شد'
            : 'Coupon updated'
          : isFa
          ? 'کد تخفیف با موفقیت ایجاد شد'
          : 'Coupon created',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره کد تخفیف' : 'Could not save coupon',
        message: err?.message || '',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c: DiscountCoupon) => {
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-coupons/${encodeURIComponent(c.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !c.isActive }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Toggle failed');
        setCoupons((prev) => prev.map((item) => (item.id === c.id ? data.coupon : item)));
      } else {
        const nextList = coupons.map((item) =>
          item.id === c.id ? { ...item, isActive: !c.isActive, updatedAt: Date.now() } : item
        );
        await secureSetItem('npv_coupons', nextList, 'persistent');
        setCoupons(nextList);
      }
      showAppToast({
        type: 'success',
        title: !c.isActive
          ? isFa
            ? `کد ${c.code} فعال شد`
            : `${c.code} activated`
          : isFa
          ? `کد ${c.code} غیرفعال شد`
          : `${c.code} deactivated`,
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'تغییر وضعیت ناموفق بود' : 'Failed',
        message: err?.message || '',
      });
    }
  };

  const handleDelete = async (c: DiscountCoupon) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف کد تخفیف' : 'Delete Coupon',
      message: isFa
        ? `آیا از حذف کامل کد تخفیف «${c.code}» مطمئن هستید؟`
        : `Delete coupon "${c.code}"?`,
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-coupons/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Delete failed');
      } else {
        const nextList = coupons.filter((item) => item.id !== c.id);
        await secureSetItem('npv_coupons', nextList, 'persistent');
      }
      setCoupons((prev) => prev.filter((item) => item.id !== c.id));
      if (editingId === c.id) resetForm();
      showAppToast({ type: 'success', title: isFa ? 'کد تخفیف حذف شد' : 'Coupon deleted' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'حذف ناموفق بود' : 'Delete failed' });
    }
  };

  const previewSample = calculateCouponDiscount(
    {
      discountType,
      discountValue: Number(discountValue) || 0,
      maxDiscountAmount: discountType === 'percent' && maxDiscountAmount.trim() ? Number(maxDiscountAmount) : null,
      minOrderAmount: Number(minOrderAmount) || 0,
    },
    10_000_000
  );

  const nowMs = Date.now();
  const filteredCoupons = coupons.filter((c) => {
    const isExpired = c.expiresAt != null && nowMs > c.expiresAt;
    if (statusFilter === 'active' && (!c.isActive || isExpired)) return false;
    if (statusFilter === 'inactive' && c.isActive) return false;
    if (statusFilter === 'expired' && !isExpired) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return c.code.toLowerCase().includes(q) || (c.title || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5 text-[#25332d]" dir={isFa ? 'rtl' : 'ltr'}>
      {/* Create / Edit Coupon Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#dce4db] bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eceee9] pb-3">
          <div>
            <h3 className="text-sm font-black flex items-center gap-2">
              <TicketPercent className="w-5 h-5 text-[#304b3d]" />
              <span>
                {editingId
                  ? isFa
                    ? `ویرایش کد تخفیف (${code})`
                    : `Edit Coupon (${code})`
                  : isFa
                  ? 'ساخت کد تخفیف و کوپن جدید'
                  : 'Create Discount Coupon'}
              </span>
            </h3>
            <p className="text-xs text-[#64756d] mt-0.5">
              {isFa
                ? 'پشتیبانی از حالت درصدی با سقف مبلغ (مثلاً ۱۵٪ تا سقف ۷۰۰ هزار تومان) و مبلغ ثابت · محدودیت خودکار ۱ بار استفاده به ازای هر پروفایل کاربری'
                : 'Supports capped percentage or fixed Toman discounts · Enforced once per buyer profile'}
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-[#dce4db] px-3 py-1.5 text-xs font-bold text-[#64756d] hover:bg-[#f7f6f2] cursor-pointer"
            >
              {isFa ? 'انصراف از ویرایش' : 'Cancel Edit'}
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {isFa ? 'کد تخفیف (حروف و اعداد انگلیسی) *' : 'Coupon Code *'}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                required
                disabled={Boolean(editingId)}
                maxLength={INPUT_LIMITS.couponCode}
                value={code}
                onChange={(e) =>
                  setCode(sanitizeTypedInput(e.target.value, INPUT_LIMITS.couponCode).replace(/\s+/g, '').toUpperCase())
                }
                placeholder="SPRING15"
                dir="ltr"
                className="flex-1 rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 font-mono font-bold uppercase outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 disabled:opacity-60"
              />
              {!editingId && (
                <button
                  type="button"
                  onClick={generateCode}
                  aria-label={isFa ? 'تولید کد تصادفی' : 'Random code'}
                  title={isFa ? 'تولید کد تصادفی' : 'Random code'}
                  className="min-h-10 min-w-10 rounded-xl border border-[#dce4db] bg-[#edf2eb] px-3 py-2 font-bold text-[#304b3d] hover:bg-[#dfecdc] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {isFa ? 'عنوان یا توضیح کمپین' : 'Campaign Title'}
            </label>
            <input
              type="text"
              maxLength={INPUT_LIMITS.title}
              value={title}
              onChange={(e) => setTitle(sanitizeTypedInput(e.target.value, INPUT_LIMITS.title))}
              placeholder={isFa ? 'مثلاً: تخفیف ویژه خرید اول' : 'Welcome discount'}
              className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
            />
          </div>

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">{isFa ? 'نوع تخفیف' : 'Discount Type'}</label>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-1">
              <button
                type="button"
                onClick={() => setDiscountType('percent')}
                className={`rounded-lg py-1.5 font-bold transition cursor-pointer ${
                  discountType === 'percent' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56]'
                }`}
              >
                {isFa ? 'درصدی (٪)' : 'Percent (%)'}
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('fixed')}
                className={`rounded-lg py-1.5 font-bold transition cursor-pointer ${
                  discountType === 'fixed' ? 'bg-[#304b3d] text-white' : 'text-[#4c5e56]'
                }`}
              >
                {isFa ? 'عددی (تومان)' : 'Fixed (Toman)'}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {discountType === 'percent'
                ? isFa
                  ? 'درصد تخفیف (۱ تا ۱۰۰) *'
                  : 'Percent (1-100) *'
                : isFa
                ? 'مبلغ تخفیف (تومان) *'
                : 'Fixed Amount (Toman) *'}
            </label>
            <input
              type="number"
              min={1}
              max={discountType === 'percent' ? 100 : undefined}
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 outline-none focus:border-[#304b3d] tabular-nums"
            />
          </div>

          {discountType === 'percent' && (
            <div>
              <label className="block font-bold text-[#304b3d] mb-1">
                {isFa ? 'سقف کسر تخفیف (تومان — اختیاری)' : 'Max Discount Cap (Toman)'}
              </label>
              <input
                type="number"
                min={0}
                value={maxDiscountAmount}
                onChange={(e) => setMaxDiscountAmount(e.target.value)}
                placeholder={isFa ? 'مثلاً: 700000' : 'e.g. 700000'}
                className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 outline-none focus:border-[#304b3d] tabular-nums"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {isFa ? 'حداقل مبلغ سبد خرید (تومان)' : 'Min Order Amount (Toman)'}
            </label>
            <input
              type="number"
              min={0}
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 outline-none focus:border-[#304b3d] tabular-nums"
            />
          </div>

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {isFa ? 'سقف کل دفعات مصرف (اختیاری)' : 'Max Total Uses (Optional)'}
            </label>
            <input
              type="number"
              min={1}
              value={maxTotalUses}
              onChange={(e) => setMaxTotalUses(e.target.value)}
              placeholder={isFa ? 'نامحدود' : 'Unlimited'}
              className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 outline-none focus:border-[#304b3d] tabular-nums"
            />
          </div>

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {isFa ? 'شروع اعتبار (اختیاری)' : 'Starts At (Optional)'}
            </label>
            <input
              type="datetime-local"
              value={startsAtInput}
              onChange={(e) => setStartsAtInput(e.target.value)}
              className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 outline-none focus:border-[#304b3d] tabular-nums"
            />
          </div>

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {isFa ? 'پایان اعتبار / انقضا (اختیاری)' : 'Expires At (Optional)'}
            </label>
            <input
              type="datetime-local"
              value={expiresAtInput}
              onChange={(e) => setExpiresAtInput(e.target.value)}
              className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] px-3 py-2 outline-none focus:border-[#304b3d] tabular-nums"
            />
          </div>

          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 font-bold text-[#304b3d] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-[#dce4db]"
              />
              <span>{isFa ? 'کد تخفیف فعال باشد' : 'Coupon is Active'}</span>
            </label>
          </div>
        </div>

        {/* Live Calculation Simulator Box */}
        <div className="rounded-xl border border-[#dce4db] bg-[#f8faf7] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#304b3d] font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {isFa
                ? 'شبیه‌سازی روی سفارش ۱۰,۰۰۰,۰۰۰ تومانی:'
                : 'Preview on a 10,000,000 T order:'}
            </span>
          </div>
          <span className="font-black text-[#1e2a24] tabular-nums">
            {previewSample.valid
              ? isFa
                ? `مبلغ تخفیف: ${previewSample.discountAmount.toLocaleString('fa-IR')} تومان${
                    previewSample.cappedByMax ? ' (سقف تخفیف اعمال شد)' : ''
                  } · قابل پرداخت: ${previewSample.finalTotal.toLocaleString('fa-IR')} تومان`
                : `Discount: ${previewSample.discountAmount.toLocaleString('en-US')} T · Total: ${previewSample.finalTotal.toLocaleString('en-US')} T`
              : isFa
              ? 'مقدار تخفیف معتبر نیست یا حداقل خرید بیشتر از ۱۰ میلیون است'
              : 'Preview unavailable for current bounds'}
          </span>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="min-h-10 inline-flex items-center gap-1.5 rounded-xl bg-[#304b3d] px-5 py-2 text-xs font-bold text-white hover:bg-[#24392e] disabled:opacity-50 cursor-pointer"
          >
            {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {saving
                ? isFa
                  ? 'در حال ذخیره...'
                  : 'Saving...'
                : editingId
                ? isFa
                  ? 'ذخیره تغییرات کد'
                  : 'Save Changes'
                : isFa
                ? 'ثبت و فعال‌سازی کد تخفیف'
                : 'Create Coupon'}
            </span>
          </button>
        </div>
      </form>

      {/* Coupons Toolbar */}
      <div className="rounded-2xl border border-[#dce4db] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', fa: 'همه', en: 'All' },
              { id: 'active', fa: 'فعال و معتبر', en: 'Active' },
              { id: 'inactive', fa: 'غیرفعال‌شده', en: 'Inactive' },
              { id: 'expired', fa: 'منقضی‌شده', en: 'Expired' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                statusFilter === tab.id
                  ? 'border-[#304b3d] bg-[#304b3d] text-white'
                  : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56]'
              }`}
            >
              {isFa ? tab.fa : tab.en}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#73847b] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            maxLength={INPUT_LIMITS.search}
            value={searchQuery}
            onChange={(e) => setSearchQuery(sanitizeTypedInput(e.target.value, INPUT_LIMITS.search))}
            placeholder={isFa ? 'جستجوی کد یا عنوان...' : 'Search code or title...'}
            className="w-full min-h-10 rounded-xl border border-[#dce4db] bg-[#f7f6f2] pr-9 pl-3 py-1.5 text-xs outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
          />
        </div>
      </div>

      {/* Coupons List */}
      {loading ? (
        <div className="rounded-2xl border border-[#dce4db] bg-white p-10 text-center text-xs text-[#64756d]">
          {isFa ? 'در حال بارگذاری کدهای تخفیف...' : 'Loading coupons...'}
        </div>
      ) : filteredCoupons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dce4db] bg-white p-10 text-center text-xs text-[#64756d]">
          {isFa ? 'کد تخفیفی با این مشخصات ثبت نشده است.' : 'No coupons found.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCoupons.map((c) => {
            const isExpired = c.expiresAt != null && nowMs > c.expiresAt;
            const notStarted = c.startsAt != null && nowMs < c.startsAt;
            return (
              <article
                key={c.id}
                className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  !c.isActive || isExpired ? 'border-[#e4e9e2] bg-[#fafbfa] opacity-85' : 'border-[#dce4db] bg-white'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-black text-[#1e2a24] bg-[#edf2eb] border border-[#dce4db] px-2.5 py-0.5 rounded-lg" dir="ltr">
                      {c.code}
                    </span>
                    <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-emerald-800 tabular-nums">
                      {c.discountType === 'percent'
                        ? isFa
                          ? `${c.discountValue.toLocaleString('fa-IR')}٪${
                              c.maxDiscountAmount
                                ? ` (تا سقف ${c.maxDiscountAmount.toLocaleString('fa-IR')} تومان)`
                                : ''
                            }`
                          : `${c.discountValue}%${c.maxDiscountAmount ? ` (max ${c.maxDiscountAmount.toLocaleString('en-US')} T)` : ''}`
                        : isFa
                        ? `${c.discountValue.toLocaleString('fa-IR')} تومان ثابت`
                        : `${c.discountValue.toLocaleString('en-US')} T Fixed`}
                    </span>
                    {c.isActive ? (
                      isExpired ? (
                        <span className="rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                          {isFa ? 'منقضی شده' : 'Expired'}
                        </span>
                      ) : notStarted ? (
                        <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          {isFa ? 'شروع نشده' : 'Scheduled'}
                        </span>
                      ) : (
                        <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {isFa ? 'فعال' : 'Active'}
                        </span>
                      )
                    ) : (
                      <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {isFa ? 'غیرفعال' : 'Disabled'}
                      </span>
                    )}
                  </div>

                  {c.title && <p className="text-xs font-bold text-[#25332d]">{c.title}</p>}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64756d] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      {c.expiresAt
                        ? isFa
                          ? `اعتبار تا: ${new Date(c.expiresAt).toLocaleString('fa-IR')}`
                          : `Expires: ${new Date(c.expiresAt).toLocaleString('en-US')}`
                        : isFa
                        ? 'بدون محدودیت انقضا'
                        : 'No expiry'}
                    </span>
                    {c.minOrderAmount > 0 && (
                      <span>
                        {isFa
                          ? `حداقل سبد: ${c.minOrderAmount.toLocaleString('fa-IR')} تومان`
                          : `Min: ${c.minOrderAmount.toLocaleString('en-US')} T`}
                      </span>
                    )}
                    <span className="font-bold text-[#304b3d]">
                      {isFa
                        ? `مصرف: ${(c.usedCount || 0).toLocaleString('fa-IR')}${
                            c.maxTotalUses ? ` از ${c.maxTotalUses.toLocaleString('fa-IR')}` : ''
                          } پروفایل (${(c.totalDiscounted || 0).toLocaleString('fa-IR')} تومان تخفیف)`
                        : `Used: ${c.usedCount || 0}${c.maxTotalUses ? `/${c.maxTotalUses}` : ''} profiles`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(c)}
                    className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                      c.isActive
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{c.isActive ? (isFa ? 'غیرفعال کردن' : 'Disable') : isFa ? 'فعال کردن' : 'Enable'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(c)}
                    aria-label={isFa ? 'ویرایش' : 'Edit'}
                    className="min-h-9 inline-flex items-center justify-center rounded-xl border border-[#dce4db] bg-white px-2.5 text-[#304b3d] hover:bg-[#edf2eb] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(c)}
                    aria-label={isFa ? 'حذف' : 'Delete'}
                    className="min-h-9 inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-rose-700 hover:bg-rose-600 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
