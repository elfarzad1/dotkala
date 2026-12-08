export const INPUT_LIMITS = {
  name: 80,
  brandName: 80,
  categoryName: 80,
  categoryDescription: 400,
  heroTitle: 120,
  heroDescription: 400,
  heroAction: 50,
  slogan: 140,
  unit: 40,
  cmsBody: 2000,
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
const DANGEROUS_TAG_STRIP_RE = /<\s*\/?\s*(?:script|iframe|object|embed|applet|base|meta|link|style|form|svg)\b[^>]*>/gi;
const DANGEROUS_PROTO_RE = /(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/gi;
const DANGEROUS_EVENT_RE = /\bon(?:load|error|click|mouseover|focus|blur|submit|input|change)\s*=/gi;
const DANGEROUS_SQL_RE =
  /(?:\bUNION\s+(?:ALL\s+)?SELECT\b|\b(?:DROP|TRUNCATE|ALTER)\s+(?:TABLE|DATABASE|SCHEMA)\b|;\s*(?:DROP|DELETE|TRUNCATE|INSERT|UPDATE|EXEC|EXECUTE)\b|'\s*(?:OR|AND)\s+['"\d]+\s*=\s*['"\d]+|;\s*--|\bxp_cmdshell\b)/i;

export interface SanitizeTypedInputOptions {
  maxLength?: number;
  multiline?: boolean;
  allowNewlines?: boolean;
}

const DANGEROUS_BLOCK_STRIP_RE = /<\s*(script|style)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi;

/**
 * Cleans live typed input: strips invisible control characters, Trojan bidi overrides,
 * inline script/iframe tags, JS event handlers, and enforces maxLength.
 */
export function sanitizeTypedInput(
  raw: string,
  maxLength: number,
  options?: Pick<SanitizeTypedInputOptions, 'multiline' | 'allowNewlines'>
): string;
export function sanitizeTypedInput(raw: string, options?: SanitizeTypedInputOptions): string;
export function sanitizeTypedInput(
  raw: string,
  maxLengthOrOptions?: number | SanitizeTypedInputOptions,
  extraOptions?: Pick<SanitizeTypedInputOptions, 'multiline' | 'allowNewlines'>
): string {
  if (!raw) return '';
  const opts: SanitizeTypedInputOptions =
    typeof maxLengthOrOptions === 'object' && maxLengthOrOptions !== null
      ? maxLengthOrOptions
      : { maxLength: typeof maxLengthOrOptions === 'number' ? maxLengthOrOptions : undefined, ...extraOptions };
  const maxLength = typeof opts.maxLength === 'number' && opts.maxLength > 0 ? opts.maxLength : INPUT_LIMITS.longText;
  const preserveNewlines = Boolean(opts.multiline || opts.allowNewlines);

  let clean = raw
    .replace(CONTROL_AND_BIDI_RE, '')
    .replace(DANGEROUS_BLOCK_STRIP_RE, '')
    .replace(DANGEROUS_TAG_STRIP_RE, '')
    .replace(DANGEROUS_PROTO_RE, '')
    .replace(DANGEROUS_EVENT_RE, '');

  if (!preserveNewlines) {
    clean = clean.replace(/[\r\n]+/g, ' ');
  }
  return clean.slice(0, maxLength);
}

const DANGEROUS_TAG_CHECK_RE = /<\s*\/?\s*(?:script|iframe|object|embed|applet|base|meta|link|style|form|svg)\b[^>]*>/i;
const DANGEROUS_PROTO_CHECK_RE = /(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/i;
const DANGEROUS_EVENT_CHECK_RE = /\bon(?:load|error|click|mouseover|focus|blur|submit|input|change)\s*=/i;

export function hasDisruptivePattern(value: string): boolean {
  if (!value) return false;
  return (
    DANGEROUS_TAG_CHECK_RE.test(value) ||
    DANGEROUS_PROTO_CHECK_RE.test(value) ||
    DANGEROUS_EVENT_CHECK_RE.test(value) ||
    DANGEROUS_SQL_RE.test(value)
  );
}

/**
 * Restricts slug inputs to lowercase ASCII letters, digits, and single hyphens.
 */
export function sanitizeSlugInput(raw: string, maxLength: number = INPUT_LIMITS.slug): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/--+/g, '-')
    .slice(0, maxLength);
}

/**
 * Validates URLs on the client before rendering or saving.
 */
export function isSafeHttpOrRelativeUrl(
  value: string,
  options: { allowRelative?: boolean; allowPreset?: boolean } = { allowRelative: true, allowPreset: false }
): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^(javascript|vbscript|data|file|blob):/i.test(trimmed)) return false;
  if (options.allowPreset && /^preset:[a-z0-9_-]{1,40}$/i.test(trimmed)) return true;
  if (options.allowRelative && (trimmed.startsWith('/') || trimmed.startsWith('#'))) {
    return !trimmed.startsWith('//');
  }
  return /^https?:\/\//i.test(trimmed);
}
