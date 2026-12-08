import React, { useEffect, useState, useCallback } from 'react';
import { MapPin, Plus, Star, Trash2, Edit3, Check, Phone, User, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { UserAddress } from '../../types/database';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import AddressMapPicker from '../common/AddressMapPicker';
import { validateFullAddressInput } from '../../utils/addressValidation';
import { INPUT_LIMITS, sanitizeTypedInput, hasDisruptivePattern } from '../../utils/inputSanitizer';

interface AddressBookPanelProps {
  language: 'fa' | 'en';
}

const localAuthMode = import.meta.env.VITE_LOCAL_AUTH === 'true';

const PROVINCES = [
  'تهران',
  'اصفهان',
  'خراسان رضوی',
  'فارس',
  'آذربایجان شرقی',
  'مازندران',
  'گیلان',
  'البرز',
  'خوزستان',
  'قم',
  'سایر',
];

export default function AddressBookPanel({ language }: AddressBookPanelProps) {
  const isFa = language === 'fa';
  const { user, openAuthModal } = useAuth();
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [label, setLabel] = useState('خانه');
  const [recipientName, setRecipientName] = useState(user?.displayName || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phoneNumber || '');
  const [province, setProvince] = useState('تهران');
  const [city, setCity] = useState('تهران');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isDefault, setIsDefault] = useState(true);

  const previewStorageKey = user ? `npv_addresses_${user.uid}` : '';

  const loadAddresses = useCallback(async () => {
    if (!user) {
      setAddresses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-addresses');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
      } else if (previewStorageKey) {
        const saved = await secureGetItem<UserAddress[]>(previewStorageKey, []);
        setAddresses(Array.isArray(saved) ? saved : []);
      }
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در دریافت آدرس‌ها' : 'Could not load addresses',
      });
    } finally {
      setLoading(false);
    }
  }, [user, previewStorageKey, isFa]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const resetForm = () => {
    setEditingId(null);
    setLabel(isFa ? 'خانه' : 'Home');
    setRecipientName(user?.displayName || '');
    setRecipientPhone(user?.phoneNumber || '');
    setProvince('تهران');
    setCity('تهران');
    setAddress('');
    setPostalCode('');
    setLatitude(null);
    setLongitude(null);
    setIsDefault(addresses.length === 0);
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (item: UserAddress) => {
    setEditingId(item.id);
    setLabel(item.label);
    setRecipientName(item.recipientName);
    setRecipientPhone(item.recipientPhone);
    setProvince(item.province);
    setCity(item.city);
    setAddress(item.address);
    setPostalCode(item.postalCode || '');
    setLatitude(typeof item.latitude === 'number' && Number.isFinite(item.latitude) ? item.latitude : null);
    setLongitude(typeof item.longitude === 'number' && Number.isFinite(item.longitude) ? item.longitude : null);
    setIsDefault(item.isDefault);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (
      hasDisruptivePattern(label) ||
      hasDisruptivePattern(recipientName) ||
      hasDisruptivePattern(city) ||
      hasDisruptivePattern(address)
    ) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'کاراکترهای غیرمجاز در فرم آدرس' : 'Invalid characters in address',
      });
      return;
    }
    const validation = validateFullAddressInput({
      label: label.trim() || (isFa ? 'خانه' : 'Home'),
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!validation.valid || !validation.data) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'اطلاعات آدرس کامل یا معتبر نیست' : 'Invalid address details',
        message: validation.error || '',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...validation.data,
        isDefault,
      };

      if (localAuthMode) {
        const res = await fetch(
          editingId ? `/api/local-addresses/${encodeURIComponent(editingId)}` : '/api/local-addresses',
          {
            method: editingId ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Save failed');
        await loadAddresses();
      } else if (previewStorageKey) {
        const now = Date.now();
        let nextList: UserAddress[];
        if (editingId) {
          nextList = addresses.map((a) => {
            if (a.id === editingId) {
              return { ...a, ...payload, updatedAt: now };
            }
            return payload.isDefault ? { ...a, isDefault: false } : a;
          });
        } else {
          const newAddr: UserAddress = {
            id: `addr-${now}`,
            userId: user.uid,
            ...payload,
            isDefault: payload.isDefault || addresses.length === 0,
            createdAt: now,
            updatedAt: now,
          };
          nextList = [
            newAddr,
            ...(newAddr.isDefault ? addresses.map((a) => ({ ...a, isDefault: false })) : addresses),
          ];
        }
        await secureSetItem(previewStorageKey, nextList, 'persistent');
        setAddresses(nextList);
      }

      setShowForm(false);
      resetForm();
      showAppToast({
        type: 'success',
        title: editingId
          ? isFa
            ? 'آدرس با موفقیت ویرایش شد'
            : 'Address updated'
          : isFa
          ? 'آدرس جدید ذخیره شد'
          : 'Address saved',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره آدرس' : 'Could not save address',
        message: err?.message || '',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-addresses/${encodeURIComponent(id)}/default`, { method: 'PATCH' });
        if (!res.ok) throw new Error('Failed');
        await loadAddresses();
      } else if (previewStorageKey) {
        const nextList = addresses.map((a) => ({ ...a, isDefault: a.id === id }));
        await secureSetItem(previewStorageKey, nextList, 'persistent');
        setAddresses(nextList);
      }
      showAppToast({
        type: 'success',
        title: isFa ? 'آدرس پیش‌فرض تغییر یافت' : 'Default address updated',
      });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'خطا در تغییر پیش‌فرض' : 'Failed to update default' });
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف آدرس' : 'Delete Address',
      message: isFa ? 'آیا از حذف این آدرس از دفترچه آدرس‌ها مطمئن هستید؟' : 'Delete this saved address?',
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed');
        await loadAddresses();
      } else if (previewStorageKey) {
        const remaining = addresses.filter((a) => a.id !== id);
        if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
          remaining[0] = { ...remaining[0], isDefault: true };
        }
        await secureSetItem(previewStorageKey, remaining, 'persistent');
        setAddresses(remaining);
      }
      showAppToast({ type: 'success', title: isFa ? 'آدرس حذف شد' : 'Address deleted' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'خطا در حذف آدرس' : 'Delete failed' });
    }
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#dce4db] bg-white p-8 text-center space-y-3 text-[#25332d]">
        <MapPin className="w-10 h-10 mx-auto text-[#708f7c]" />
        <h3 className="text-sm font-black">
          {isFa ? 'دفترچه آدرس‌های ذخیره‌شده' : 'Saved Address Book'}
        </h3>
        <p className="text-xs text-[#64756d]">
          {isFa
            ? 'برای ذخیره آدرس‌های ارسال و انتخاب سریع هنگام خرید، ابتدا وارد حساب کاربری شوید.'
            : 'Sign in to save shipping addresses for faster checkout.'}
        </p>
        <button
          type="button"
          onClick={() => openAuthModal?.()}
          className="min-h-10 rounded-xl bg-[#304b3d] px-5 py-2 text-xs font-bold text-white hover:bg-[#24392e] transition cursor-pointer"
        >
          {isFa ? 'ورود به حساب کاربری' : 'Sign In'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-[#25332d]" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="rounded-2xl border border-[#dce4db] bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#304b3d]" />
            <span>{isFa ? 'دفترچه آدرس‌های ذخیره‌شده' : 'Saved Address Book'}</span>
          </h3>
          <p className="text-xs text-[#64756d] mt-0.5">
            {isFa
              ? 'آدرس‌های پرکاربرد خود را ذخیره کنید تا در سبد خرید با یک کلیک انتخاب شوند.'
              : 'Manage your saved shipping addresses for 1-click checkout.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
          className="min-h-10 inline-flex items-center gap-1.5 rounded-xl bg-[#304b3d] px-4 py-2 text-xs font-bold text-white hover:bg-[#24392e] transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? (isFa ? 'بستن فرم' : 'Close Form') : isFa ? 'افزودن آدرس جدید' : 'Add Address'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#dce4db] bg-white p-4 sm:p-5 space-y-3.5 text-xs"
        >
          <h4 className="font-black text-sm text-[#1e2a24]">
            {editingId ? (isFa ? 'ویرایش آدرس' : 'Edit Address') : isFa ? 'ثبت آدرس جدید' : 'Add New Address'}
          </h4>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-bold text-[#304b3d] mb-1">{isFa ? 'عنوان آدرس' : 'Label'}</label>
              <input
                type="text"
                maxLength={INPUT_LIMITS.shortLabel}
                value={label}
                onChange={(e) => setLabel(sanitizeTypedInput(e.target.value, INPUT_LIMITS.shortLabel))}
                placeholder={isFa ? 'مثلاً: خانه، محل کار...' : 'Home, Work...'}
                className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
              />
            </div>
            <div>
              <label className="block font-bold text-[#304b3d] mb-1">
                {isFa ? 'نام تحویل‌گیرنده *' : 'Recipient Name *'}
              </label>
              <input
                type="text"
                required
                maxLength={INPUT_LIMITS.name}
                value={recipientName}
                onChange={(e) => setRecipientName(sanitizeTypedInput(e.target.value, INPUT_LIMITS.name))}
                className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
              />
            </div>
            <div>
              <label className="block font-bold text-[#304b3d] mb-1">
                {isFa ? 'شماره تماس *' : 'Phone Number *'}
              </label>
              <input
                type="tel"
                required
                maxLength={INPUT_LIMITS.phone}
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(sanitizeTypedInput(e.target.value, INPUT_LIMITS.phone))}
                className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 tabular-nums"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-bold text-[#304b3d] mb-1">{isFa ? 'استان' : 'Province'}</label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
              >
                {PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#304b3d] mb-1">{isFa ? 'شهر' : 'City'}</label>
              <input
                type="text"
                maxLength={INPUT_LIMITS.city}
                value={city}
                onChange={(e) => setCity(sanitizeTypedInput(e.target.value, INPUT_LIMITS.city))}
                className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
              />
            </div>
            <div>
              <label className="block font-bold text-[#304b3d] mb-1">
                {isFa ? 'کد پستی ۱۰ رقمی *' : '10-Digit Postal Code *'}
              </label>
              <input
                type="text"
                required
                maxLength={INPUT_LIMITS.postalCode}
                value={postalCode}
                onChange={(e) => setPostalCode(sanitizeTypedInput(e.target.value, INPUT_LIMITS.postalCode))}
                placeholder={isFa ? '۱۰ رقمی بدون خط تیره' : '10-digit code'}
                className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#304b3d] mb-1">
              {isFa ? 'آدرس دقیق پستی، پلاک و واحد *' : 'Full Street Address *'}
            </label>
            <textarea
              rows={2}
              required
              maxLength={INPUT_LIMITS.address}
              value={address}
              onChange={(e) => setAddress(sanitizeTypedInput(e.target.value, INPUT_LIMITS.address, { multiline: true }))}
              placeholder={isFa ? 'حداقل ۱۲ کاراکتر شامل خیابان، کوچه، پلاک و واحد' : 'Street, number, unit...'}
              className="w-full rounded-xl border border-[#dfe7dc] bg-[#f8faf7] p-2.5 outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
            />
          </div>

          <AddressMapPicker
            latitude={latitude}
            longitude={longitude}
            onChange={({ latitude: lat, longitude: lng }) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
            language={language}
            cityHint={city}
          />

          <label className="inline-flex items-center gap-2 font-bold text-[#304b3d] cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="rounded border-[#dce4db]"
            />
            <span>{isFa ? 'انتخاب به عنوان آدرس پیش‌فرض ارسال' : 'Set as default shipping address'}</span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#eceee9]">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-9 rounded-xl border border-[#dce4db] px-4 py-1.5 font-bold text-[#64756d] hover:bg-[#f7f6f2] cursor-pointer"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-[#304b3d] px-5 py-1.5 font-bold text-white hover:bg-[#24392e] disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? (isFa ? 'در حال ذخیره...' : 'Saving...') : isFa ? 'ذخیره آدرس' : 'Save Address'}</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#dce4db] bg-white p-10 text-center text-xs text-[#64756d]">
          {isFa ? 'در حال بارگذاری آدرس‌ها...' : 'Loading addresses...'}
        </div>
      ) : addresses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#dce4db] bg-white p-10 text-center space-y-2">
          <MapPin className="w-8 h-8 mx-auto text-[#91ad98]" />
          <p className="text-xs font-bold text-[#64756d]">
            {isFa ? 'هنوز آدرسی در دفترچه شما ذخیره نشده است.' : 'No addresses saved yet.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {addresses.map((item) => {
            const hasMapCoords =
              typeof item.latitude === 'number' &&
              typeof item.longitude === 'number' &&
              Number.isFinite(item.latitude) &&
              Number.isFinite(item.longitude);
            const hasPostal = Boolean(item.postalCode && /^\d{10}$/.test(item.postalCode.trim()));
            const isLegacyIncomplete = !hasMapCoords || !hasPostal;

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 space-y-2.5 transition ${
                  item.isDefault ? 'border-[#304b3d] bg-[#f8fbf7]' : 'border-[#dce4db] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#eceee9] pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-xs text-[#1e2a24]">{item.label}</span>
                    {item.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#304b3d] px-2 py-0.5 text-[10px] font-bold text-white">
                        <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                        <span>{isFa ? 'پیش‌فرض' : 'Default'}</span>
                      </span>
                    )}
                    {isLegacyIncomplete && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{isFa ? 'نیازمند نقشه/کدپستی' : 'Update Needed'}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!item.isDefault && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefault(item.id)}
                        className="min-h-8 rounded-lg border border-[#dce4db] bg-white px-2.5 py-1 text-[11px] font-bold text-[#304b3d] hover:bg-[#edf2eb] cursor-pointer"
                      >
                        {isFa ? 'پیش‌فرض شود' : 'Set Default'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      aria-label={isFa ? 'ویرایش' : 'Edit'}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#dce4db] bg-white text-[#4c5e56] hover:text-[#25332d] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      aria-label={isFa ? 'حذف' : 'Delete'}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="text-xs leading-relaxed text-[#25332d] font-medium">
                  {item.province}، {item.city} — {item.address}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64756d] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3 h-3" />
                    {item.recipientName}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    {item.recipientPhone}
                  </span>
                  {item.postalCode && (
                    <span>
                      {isFa ? `کد پستی: ${item.postalCode}` : `Postal: ${item.postalCode}`}
                    </span>
                  )}
                  {hasMapCoords && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-bold" dir="ltr">
                      <MapPin className="w-3 h-3" />
                      {Number(item.latitude).toFixed(4)}, {Number(item.longitude).toFixed(4)}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
