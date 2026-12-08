export const INPUT_LIMITS = {
  name: 80,
  brandName: 80,
  title: 120,
  slug: 80,
  shortLabel: 60,
  email: 120,
  phone: 20,
  postalCode: 10,
  tag: 40,
  color: 40,
  material: 60,
  description: 2000,
  longText: 8000,
  message: 1000,
  review: 1000,
  question: 600,
  answer: 1200,
  address: 400,
  city: 60,
  couponCode: 40,
  url: 500,
  search: 100,
} as const;

const CONTROL_AND_BIDI_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

const DANGEROUS_HTML_RE =
  /<\s*\/?\s*(script|iframe|object|embed|applet|base|meta|link|style|form|svg)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|\bon(?:load|error|click|mouseover|focus|blur|submit|input|change)\s*=/i;

const DANGEROUS_SCRIPT_EXPR_RE =
  /(?:\{\{[\s\S]*?(?:constructor|__proto__|process|require)[\s\S]*?\}\}|\$\{\s*(?:process|require|global|eval|Function)\b)/i;

const DANGEROUS_SQL_RE =
  /(?:\bUNION\s+(?:ALL\s+)?SELECT\b|\b(?:DROP|TRUNCATE|ALTER)\s+(?:TABLE|DATABASE|SCHEMA)\b|;\s*(?:DROP|DELETE|TRUNCATE|INSERT|UPDATE|EXEC|EXECUTE)\b|'\s*(?:OR|AND)\s+['"\d]+\s*=\s*['"\d]+|;\s*--|\bxp_cmdshell\b)/i;

export function stripControlAndBidiChars(value: string): string {
  return value.replace(CONTROL_AND_BIDI_RE, '');
}

export function containsDangerousPayload(value: string): boolean {
  if (!value) return false;
  const cleaned = stripControlAndBidiChars(value);
  return (
    DANGEROUS_HTML_RE.test(cleaned) ||
    DANGEROUS_SCRIPT_EXPR_RE.test(cleaned) ||
    DANGEROUS_SQL_RE.test(cleaned)
  );
}

export function sanitizePlainText(
  value: unknown,
  maxLength: number,
  options: { multiline?: boolean; trim?: boolean } = {}
): { ok: boolean; value: string; reason?: string } {
  if (value == null) return { ok: true, value: '' };
  if (typeof value !== 'string') {
    return { ok: false, value: '', reason: 'مقدار ورودی باید متن معتبر باشد.' };
  }
  let text = stripControlAndBidiChars(value);
  if (!options.multiline) {
    text = text.replace(/[\r\n]+/g, ' ');
  }
  if (options.trim !== false) {
    text = text.trim();
  }
  if (containsDangerousPayload(text)) {
    return {
      ok: false,
      value: '',
      reason: 'ورودی شامل کاراکترها یا الگوهای غیرمجاز و خطرناک است.',
    };
  }
  if (text.length > maxLength) {
    return {
      ok: false,
      value: text.slice(0, maxLength),
      reason: `حداکثر طول مجاز ${maxLength} کاراکتر است.`,
    };
  }
  return { ok: true, value: text };
}

export function validateSafeUrl(
  value: unknown,
  options: { allowRelative?: boolean; allowPreset?: boolean; maxLength?: number } = {}
): { ok: boolean; value: string; reason?: string } {
  if (value == null || value === '') return { ok: true, value: '' };
  if (typeof value !== 'string') {
    return { ok: false, value: '', reason: 'آدرس لینک نامعتبر است.' };
  }
  const trimmed = stripControlAndBidiChars(value).trim();
  if (!trimmed) return { ok: true, value: '' };
  const limit = options.maxLength ?? INPUT_LIMITS.url;
  if (trimmed.length > limit) {
    return { ok: false, value: '', reason: `حداکثر طول آدرس ${limit} کاراکتر است.` };
  }
  if (containsDangerousPayload(trimmed)) {
    return { ok: false, value: '', reason: 'آدرس لینک شامل عبارت غیرمجاز است.' };
  }
  if (/^(javascript|vbscript|data|file|blob):/i.test(trimmed)) {
    return { ok: false, value: '', reason: 'پروتکل آدرس لینک مجاز نیست.' };
  }
  if (options.allowPreset && /^preset:[a-z0-9_-]{1,40}$/i.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  if (options.allowRelative && (trimmed.startsWith('/') || trimmed.startsWith('#'))) {
    if (trimmed.startsWith('//')) {
      return { ok: false, value: '', reason: 'فرمت آدرس نسبی نامعتبر است.' };
    }
    return { ok: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, value: '', reason: 'فقط آدرس‌های http و https مجاز هستند.' };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, value: '', reason: 'فرمت آدرس URL معتبر نیست.' };
  }
}
