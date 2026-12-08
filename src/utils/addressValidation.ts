import { INPUT_LIMITS, hasDisruptivePattern, sanitizeTypedInput } from './inputSanitizer';

export function normalizePersianDigits(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export interface ValidationOutcome<T = string> {
  valid: boolean;
  normalized: T;
  error?: string;
}

export function validateIranPostalCode(raw: unknown): ValidationOutcome<string> {
  const normalized = normalizePersianDigits(typeof raw === 'string' ? raw : '')
    .replace(/[\s\-_]+/g, '')
    .trim();

  if (!normalized) {
    return { valid: false, normalized: '', error: 'وارد کردن کد پستی ۱۰ رقمی الزامی است.' };
  }
  if (!/^\d{10}$/.test(normalized)) {
    return { valid: false, normalized, error: 'کد پستی باید دقیقاً ۱۰ رقم عددی باشد.' };
  }
  if (normalized.startsWith('0')) {
    return { valid: false, normalized, error: 'کد پستی معتبر ایران نمی‌تواند با صفر شروع شود.' };
  }
  if (/^(\d)\1{9}$/.test(normalized) || normalized === '1234567890' || normalized === '9876543210') {
    return { valid: false, normalized, error: 'کد پستی واردشده معتبر نیست.' };
  }
  return { valid: true, normalized };
}

export function validateIranMobile(raw: unknown): ValidationOutcome<string> {
  const compact = normalizePersianDigits(typeof raw === 'string' ? raw : '')
    .replace(/[\s\-().]+/g, '')
    .trim();

  let normalized = compact;
  if (normalized.startsWith('+98')) normalized = `0${normalized.slice(3)}`;
  else if (normalized.startsWith('0098')) normalized = `0${normalized.slice(4)}`;
  else if (normalized.startsWith('98') && normalized.length === 12) normalized = `0${normalized.slice(2)}`;

  if (!/^09\d{9}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود (مثلاً ۰۹۱۲۳۴۵۶۷۸۹).',
    };
  }
  return { valid: true, normalized };
}

export function validateCoordinates(
  rawLat: unknown,
  rawLng: unknown
): { valid: boolean; lat: number | null; lng: number | null; error?: string } {
  if (rawLat === null || rawLat === undefined || rawLat === '' || rawLng === null || rawLng === undefined || rawLng === '') {
    return { valid: false, lat: null, lng: null, error: 'لطفاً موقعیت مکانی آدرس را روی نقشه انتخاب کنید.' };
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { valid: false, lat: null, lng: null, error: 'مختصات انتخاب‌شده روی نقشه معتبر نیست.' };
  }
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) {
    return { valid: false, lat: null, lng: null, error: 'موقعیت دقیق روی نقشه مشخص نشده است.' };
  }
  if (lat < -85 || lat > 85 || lng < -180 || lng > 180) {
    return { valid: false, lat: null, lng: null, error: 'مختصات جغرافیایی خارج از محدوده مجاز است.' };
  }
  return {
    valid: true,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export function validateReceiptNumber(raw: unknown): ValidationOutcome<string> {
  const normalized = normalizePersianDigits(typeof raw === 'string' ? raw : '')
    .replace(/\s+/g, '')
    .trim();
  if (!normalized) {
    return { valid: false, normalized: '', error: 'برای پرداخت کارت‌به‌کارت، وارد کردن شماره پیگیری الزامی است.' };
  }
  if (normalized.length < 4 || normalized.length > 64 || !/^[A-Za-z0-9\-_/]{4,64}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'شماره پیگیری باید بین ۴ تا ۶۴ کاراکتر شامل عدد یا حروف انگلیسی باشد.',
    };
  }
  return { valid: true, normalized };
}

export interface AddressValidationInput {
  label?: unknown;
  recipientName?: unknown;
  recipientPhone?: unknown;
  province?: unknown;
  city?: unknown;
  address?: unknown;
  postalCode?: unknown;
  latitude?: unknown;
  longitude?: unknown;
}

export interface NormalizedAddressPayload {
  label: string;
  recipientName: string;
  recipientPhone: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  latitude: number;
  longitude: number;
}

export interface AddressValidationOutcome {
  valid: boolean;
  data?: NormalizedAddressPayload;
  error?: string;
}

export function validateFullAddressInput(
  input: AddressValidationInput
): AddressValidationOutcome {
  const rawLabel = typeof input.label === 'string' ? sanitizeTypedInput(input.label, INPUT_LIMITS.shortLabel).trim() : '';
  const label = rawLabel || 'خانه';
  if (hasDisruptivePattern(label)) {
    return { valid: false, error: 'عنوان آدرس شامل کاراکترهای غیرمجاز است.' };
  }

  const recipientName = typeof input.recipientName === 'string'
    ? sanitizeTypedInput(input.recipientName, INPUT_LIMITS.name).trim()
    : '';
  if (recipientName.length < 2 || recipientName.length > INPUT_LIMITS.name || hasDisruptivePattern(recipientName)) {
    return { valid: false, error: 'نام و نام خانوادگی تحویل‌گیرنده باید معتبر و حداقل ۲ کاراکتر باشد.' };
  }

  const phoneCheck = validateIranMobile(input.recipientPhone);
  if (!phoneCheck.valid) {
    return { valid: false, error: phoneCheck.error || 'شماره موبایل معتبر نیست.' };
  }

  const province = typeof input.province === 'string' ? sanitizeTypedInput(input.province, INPUT_LIMITS.city).trim() : '';
  const city = typeof input.city === 'string' ? sanitizeTypedInput(input.city, INPUT_LIMITS.city).trim() : '';
  if (
    province.length < 2 ||
    province.length > INPUT_LIMITS.city ||
    city.length < 2 ||
    city.length > INPUT_LIMITS.city ||
    hasDisruptivePattern(province) ||
    hasDisruptivePattern(city)
  ) {
    return { valid: false, error: 'لطفاً استان و شهر معتبر را وارد کنید.' };
  }

  const address = typeof input.address === 'string'
    ? sanitizeTypedInput(input.address, INPUT_LIMITS.address, { multiline: true }).trim()
    : '';
  if (address.length < 12 || address.length > INPUT_LIMITS.address || hasDisruptivePattern(address)) {
    return { valid: false, error: 'آدرس دقیق پستی باید معتبر و حداقل ۱۲ کاراکتر (شامل خیابان، پلاک یا واحد) باشد.' };
  }

  const postalCheck = validateIranPostalCode(input.postalCode);
  if (!postalCheck.valid) {
    return { valid: false, error: postalCheck.error || 'کد پستی معتبر نیست.' };
  }

  const coordsCheck = validateCoordinates(input.latitude, input.longitude);
  if (!coordsCheck.valid || coordsCheck.lat === null || coordsCheck.lng === null) {
    return { valid: false, error: coordsCheck.error || 'موقعیت روی نقشه الزامی است.' };
  }

  return {
    valid: true,
    data: {
      label,
      recipientName,
      recipientPhone: phoneCheck.normalized,
      province,
      city,
      address,
      postalCode: postalCheck.normalized,
      latitude: coordsCheck.lat,
      longitude: coordsCheck.lng,
    },
  };
}
