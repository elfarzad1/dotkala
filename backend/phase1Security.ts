export interface LockoutStatus {
  locked: boolean;
  retryAfterSec: number;
}

interface FailureRecord {
  timestamps: number[];
  lockedUntil: number;
}

export class EmailLoginLockoutTracker {
  private readonly records = new Map<string, FailureRecord>();
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly lockoutMs: number;

  constructor(options?: { maxFailures?: number; windowMs?: number; lockoutMs?: number }) {
    this.maxFailures = options?.maxFailures ?? 10;
    this.windowMs = options?.windowMs ?? 15 * 60_000;
    this.lockoutMs = options?.lockoutMs ?? 15 * 60_000;
  }

  private normalize(email: string): string {
    return String(email || '').trim().toLowerCase().slice(0, 254);
  }

  private sweepIfLarge(now: number) {
    if (this.records.size <= 5000) return;
    const cutoff = now - this.windowMs;
    for (const [key, rec] of this.records.entries()) {
      const latest = rec.timestamps[rec.timestamps.length - 1] ?? 0;
      if (rec.lockedUntil <= now && latest <= cutoff) {
        this.records.delete(key);
      }
    }
  }

  checkLocked(email: string, now = Date.now()): LockoutStatus {
    const key = this.normalize(email);
    if (!key) return { locked: false, retryAfterSec: 0 };
    const rec = this.records.get(key);
    if (!rec) return { locked: false, retryAfterSec: 0 };
    if (rec.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
      };
    }
    return { locked: false, retryAfterSec: 0 };
  }

  recordFailure(email: string, now = Date.now()): LockoutStatus {
    const key = this.normalize(email);
    if (!key) return { locked: false, retryAfterSec: 0 };

    const cutoff = now - this.windowMs;
    const existing = this.records.get(key);
    if (existing && existing.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((existing.lockedUntil - now) / 1000)),
      };
    }

    const recent = (existing?.timestamps || []).filter((ts) => ts > cutoff);
    recent.push(now);

    if (recent.length >= this.maxFailures) {
      const lockedUntil = now + this.lockoutMs;
      this.records.set(key, { timestamps: [], lockedUntil });
      this.sweepIfLarge(now);
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil(this.lockoutMs / 1000)),
      };
    }

    this.records.set(key, { timestamps: recent, lockedUntil: 0 });
    this.sweepIfLarge(now);
    return { locked: false, retryAfterSec: 0 };
  }

  clearSuccess(email: string): void {
    const key = this.normalize(email);
    if (key) this.records.delete(key);
  }
}

export type OrderDbErrorClassification = {
  status: number;
  kind:
    | 'coupon_already_used'
    | 'duplicate_request_key'
    | 'duplicate_invoice'
    | 'duplicate_receipt'
    | 'unique_violation'
    | 'db_error';
  error: string;
  code?: string;
};

export function classifyOrderDbError(err: unknown): OrderDbErrorClassification {
  const e = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
  const pgCode = typeof e.code === 'string' ? e.code : '';
  const constraint = typeof e.constraint === 'string' ? e.constraint.toLowerCase() : '';
  const detail = typeof e.detail === 'string' ? e.detail.toLowerCase() : '';

  if (pgCode === '23505') {
    if (constraint.includes('coupon_redemption') || detail.includes('coupon_id')) {
      return {
        status: 409,
        kind: 'coupon_already_used',
        error: 'شما قبلاً از این کد تخفیف استفاده کرده‌اید.',
      };
    }
    if (constraint.includes('receipt_number') || detail.includes('receipt_number')) {
      return {
        status: 409,
        kind: 'duplicate_receipt',
        error: 'این شماره پیگیری کارت‌به‌کارت قبلاً برای سفارش دیگری ثبت شده است.',
      };
    }
    if (constraint.includes('request_key') || detail.includes('request_key_hash')) {
      return {
        status: 409,
        kind: 'duplicate_request_key',
        error: 'درخواست تکراری یا هم‌زمان شناسایی شد؛ لطفاً وضعیت سفارش را در پروفایل خود بررسی کنید.',
        code: 'ORDER_CONCURRENT_DUPLICATE',
      };
    }
    if (constraint.includes('invoice') || detail.includes('invoice_number')) {
      return {
        status: 409,
        kind: 'duplicate_invoice',
        error: 'تداخل موقت در صدور شماره فاکتور رخ داد؛ لطفاً دوباره تلاش کنید.',
      };
    }
    return {
      status: 409,
      kind: 'unique_violation',
      error: 'تداخل اطلاعات تکراری هنگام ثبت سفارش رخ داد.',
    };
  }

  return {
    status: 503,
    kind: 'db_error',
    error: 'Order could not be saved.',
  };
}

export function isForbiddenSvgImage(urlString: string, rawContentType?: string | null): boolean {
  const ct = String(rawContentType || '').split(';')[0].trim().toLowerCase();
  if (ct === 'image/svg+xml' || ct === 'text/xml' || ct === 'application/xml') {
    return true;
  }
  try {
    const parsed = new URL(urlString);
    if (/\.svgz?$/i.test(parsed.pathname)) return true;
  } catch {
    if (/\.svgz?(\?|$|#)/i.test(urlString)) return true;
  }
  return false;
}

export function isProxyHostAllowed(hostname: string, allowlistRaw?: string | null): boolean {
  const raw = String(allowlistRaw ?? '').trim();
  if (!raw) return true;
  const cleanHost = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!cleanHost) return false;
  const entries = raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (entries.length === 0) return true;
  return entries.some((pattern) => {
    if (pattern.startsWith('*.')) {
      const suffix = pattern.slice(1); // '.domain.com'
      return cleanHost.endsWith(suffix) && cleanHost.length > suffix.length;
    }
    return cleanHost === pattern;
  });
}

export interface ValidatedClientErrorReport {
  source: string;
  name: string;
  message: string;
  route: string;
  stack?: string;
  componentStack?: string;
  requestId?: string;
  release?: string;
}

export function validateClientErrorReport(body: unknown): ValidatedClientErrorReport | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const obj = body as Record<string, unknown>;
  const rawMessage = typeof obj.message === 'string' ? obj.message.trim() : '';
  if (!rawMessage) return null;

  const sanitizeRoute = (val: unknown): string => {
    if (typeof val !== 'string') return '/';
    const cleaned = val.trim().split('?')[0].split('#')[0].slice(0, 200);
    return cleaned || '/';
  };

  const strOrUndef = (val: unknown, maxLen: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : undefined;
  };

  return {
    source: strOrUndef(obj.source, 60) || 'react-error-boundary',
    name: strOrUndef(obj.name, 80) || 'Error',
    message: rawMessage.slice(0, 500),
    route: sanitizeRoute(obj.route),
    stack: strOrUndef(obj.stack, 1500),
    componentStack: strOrUndef(obj.componentStack, 1500),
    requestId: strOrUndef(obj.requestId, 64),
    release: strOrUndef(obj.release, 64),
  };
}
