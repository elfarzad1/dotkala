import crypto from 'node:crypto';
import net from 'node:net';
import type express from 'express';

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogPayload {
  category: string;
  action: string;
  message: string;
  requestId?: string | null;
  userId?: string | null;
  method?: string;
  path?: string;
  statusCode?: number;
  pgCode?: string | null;
  pgConstraint?: string | null;
  meta?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERNS = [
  'password',
  'passwd',
  'secret',
  'token',
  'cookie',
  'authorization',
  'otp',
  'pin',
  'hash',
  'salt',
  'cardnumber',
  'card_number',
  'receiptnumber',
  'receipt_number',
  'shippingaddress',
  'shipping_address',
  'fulladdress',
  'chattext',
  'apikey',
  'api_key',
  'privatekey',
  'private_key',
];

const PHONE_KEY_PATTERNS = ['phone', 'mobile', 'tel'];
const EMAIL_KEY_PATTERNS = ['email'];

// Cloudflare published IPv4 ranges (used only when TRUST_CLOUDFLARE=1)
const CLOUDFLARE_IPV4_CIDRS = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
];

const CLOUDFLARE_IPV6_PREFIXES = [
  '2400:cb00:',
  '2606:4700:',
  '2803:f800:',
  '2405:b500:',
  '2405:8100:',
  '2a06:98c0:',
  '2c0f:f248:',
];

function ipv4ToUint32(ip: string): number | null {
  const clean = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (!net.isIPv4(clean)) return null;
  const parts = clean.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return null;
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

export function isIpv4InCidr(ip: string, cidr: string): boolean {
  const [netStr, maskStr] = cidr.split('/');
  const maskBits = Number.parseInt(maskStr, 10);
  if (!Number.isFinite(maskBits) || maskBits < 0 || maskBits > 32) return false;
  const ipNum = ipv4ToUint32(ip);
  const netNum = ipv4ToUint32(netStr);
  if (ipNum === null || netNum === null) return false;
  const mask = maskBits === 0 ? 0 : (~((1 << (32 - maskBits)) - 1)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

export function isCloudflarePeerIp(rawIp: string | undefined | null): boolean {
  if (!rawIp || typeof rawIp !== 'string') return false;
  const clean = rawIp.trim().toLowerCase();
  const normalizedV4 = clean.startsWith('::ffff:') ? clean.slice(7) : clean;
  if (net.isIPv4(normalizedV4)) {
    return CLOUDFLARE_IPV4_CIDRS.some((cidr) => isIpv4InCidr(normalizedV4, cidr));
  }
  if (net.isIPv6(clean)) {
    return CLOUDFLARE_IPV6_PREFIXES.some((prefix) => clean.startsWith(prefix));
  }
  return false;
}

export function createRequestId(): string {
  return `dvx-${crypto.randomBytes(6).toString('hex')}`;
}

export function getRequestId(req?: express.Request | null, res?: express.Response | null): string | null {
  const fromRes = res?.locals?.requestId;
  if (typeof fromRes === 'string' && fromRes) return fromRes;
  const fromReq = (req as any)?.requestId;
  if (typeof fromReq === 'string' && fromReq) return fromReq;
  const fromHeader = req?.headers?.['x-request-id'];
  if (typeof fromHeader === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(fromHeader)) return fromHeader;
  return null;
}

export function maskPhoneForLog(raw: string): string {
  const digits = String(raw || '').trim();
  if (digits.length <= 4) return '***';
  return `***${digits.slice(-4)}`;
}

export function maskEmailForLog(raw: string): string {
  const trimmed = String(raw || '').trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '***';
  return `${trimmed.slice(0, 1)}***${trimmed.slice(atIdx)}`;
}

function shouldRedactKey(key: string): boolean {
  const lower = key.toLowerCase();
  return SENSITIVE_KEY_PATTERNS.some((pattern) => lower.includes(pattern));
}

function isPhoneKey(key: string): boolean {
  const lower = key.toLowerCase();
  return PHONE_KEY_PATTERNS.some((pattern) => lower.includes(pattern));
}

function isEmailKey(key: string): boolean {
  const lower = key.toLowerCase();
  return EMAIL_KEY_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function sanitizeForLog(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message.slice(0, 500),
      ...(typeof (value as any).code === 'string' ? { code: (value as any).code } : {}),
    };
  }
  if (depth >= 4) return '[Truncated]';
  if (typeof value !== 'object') return String(value).slice(0, 200);

  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeForLog(item, depth + 1, seen));
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value).slice(0, 40)) {
    if (shouldRedactKey(k)) {
      out[k] = '[REDACTED]';
    } else if (typeof v === 'string' && isPhoneKey(k)) {
      out[k] = maskPhoneForLog(v);
    } else if (typeof v === 'string' && isEmailKey(k)) {
      out[k] = maskEmailForLog(v);
    } else {
      out[k] = sanitizeForLog(v, depth + 1, seen);
    }
  }
  return out;
}

export function extractPgErrorInfo(err: unknown): {
  pgCode: string | null;
  pgConstraint: string | null;
  message: string;
} {
  if (!err || typeof err !== 'object') {
    return { pgCode: null, pgConstraint: null, message: String(err || 'Unknown error') };
  }
  const e = err as Record<string, unknown>;
  return {
    pgCode: typeof e.code === 'string' ? e.code : null,
    pgConstraint: typeof e.constraint === 'string' ? e.constraint : null,
    message: typeof e.message === 'string' ? e.message.slice(0, 500) : 'Unexpected error',
  };
}

export function resolveClientIp(req: express.Request): string {
  const trustProxy = Boolean(req.app?.get('trust proxy'));
  const peerIp = req.socket?.remoteAddress || '';
  const trustCloudflare = process.env.TRUST_CLOUDFLARE === '1';

  // Only honor Cloudflare cf-connecting-ip when explicitly enabled AND the peer socket is Cloudflare (or trusted local loopback tunnel)
  if (trustProxy && trustCloudflare && req.headers['cf-ray']) {
    const cfIp = typeof req.headers['cf-connecting-ip'] === 'string' ? req.headers['cf-connecting-ip'].trim() : '';
    const peerIsLocal = peerIp === '127.0.0.1' || peerIp === '::1' || peerIp === '::ffff:127.0.0.1';
    if (cfIp && net.isIP(cfIp) && (isCloudflarePeerIp(peerIp) || peerIsLocal)) {
      return cfIp;
    }
  }

  if (trustProxy && req.ip) {
    return req.ip;
  }
  return peerIp || req.ip || 'unknown';
}

export function isRequestOriginAllowed(
  req: express.Request,
  origin: string,
  options?: { localAuthEnabled?: boolean }
): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return false;

  const allowlist = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (allowlist.includes(normalized)) return true;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(normalized);
  } catch {
    return false;
  }

  const reqHost = (req.get('x-forwarded-host') || req.get('host') || '').toLowerCase();
  const effectiveProto =
    req.secure ||
    String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase() === 'https'
      ? 'https'
      : req.protocol || 'http';

  if (reqHost && parsedOrigin.host.toLowerCase() === reqHost) {
    // Behind reverse proxies or strict HTTPS, allow exact host match when protocol aligns or TLS terminates at edge
    if (parsedOrigin.protocol === `${effectiveProto}:` || parsedOrigin.protocol === `${req.protocol}:`) {
      return true;
    }
  }

  if (options?.localAuthEnabled) {
    return false;
  }

  const hostname = parsedOrigin.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    return true;
  }
  if (
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.usercontent.goog') ||
    hostname === 'aistudio.google.com'
  ) {
    return true;
  }
  return false;
}

function emitLog(level: LogLevel, payload: StructuredLogPayload, req?: express.Request | null) {
  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    requestId: payload.requestId ?? getRequestId(req) ?? undefined,
    category: payload.category,
    action: payload.action,
    message: payload.message.slice(0, 500),
    method: payload.method ?? req?.method ?? undefined,
    path: payload.path ?? req?.originalUrl?.split('?')[0] ?? req?.path ?? undefined,
    userId: payload.userId ?? undefined,
    statusCode: payload.statusCode ?? undefined,
    pgCode: payload.pgCode ?? undefined,
    pgConstraint: payload.pgConstraint ?? undefined,
    meta: payload.meta ? sanitizeForLog(payload.meta) : undefined,
  };

  const line = JSON.stringify(record);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export function logInfo(payload: StructuredLogPayload, req?: express.Request | null) {
  emitLog('info', payload, req);
}

export function logWarn(payload: StructuredLogPayload, req?: express.Request | null) {
  emitLog('warn', payload, req);
}

export function logError(
  payload: Omit<StructuredLogPayload, 'pgCode' | 'pgConstraint' | 'message'> & { message?: string },
  err?: unknown,
  req?: express.Request | null
) {
  const pgInfo = err ? extractPgErrorInfo(err) : { pgCode: null, pgConstraint: null, message: '' };
  emitLog(
    'error',
    {
      ...payload,
      pgCode: pgInfo.pgCode,
      pgConstraint: pgInfo.pgConstraint,
      message: payload.message || pgInfo.message || 'Unhandled error',
      meta: {
        ...(payload.meta || {}),
        ...(pgInfo.message && payload.message ? { detail: pgInfo.message } : {}),
      },
    },
    req
  );
}

export function sendErrorResponse(
  res: express.Response,
  status: number,
  error: string,
  extra?: Record<string, unknown>
) {
  const requestId = typeof res.locals?.requestId === 'string' ? res.locals.requestId : undefined;
  return res.status(status).json({
    error,
    ...(requestId ? { requestId } : {}),
    ...(extra || {}),
  });
}
