import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeForLog,
  maskPhoneForLog,
  maskEmailForLog,
  isIpv4InCidr,
  isCloudflarePeerIp,
  resolveClientIp,
  isRequestOriginAllowed,
  extractPgErrorInfo,
} from './logger';

function mockRequest(overrides: Partial<any> = {}): any {
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(overrides.headers || {})) {
    headers[k.toLowerCase()] = String(v);
  }
  return {
    method: 'POST',
    path: '/test',
    protocol: overrides.protocol || 'https',
    secure: overrides.secure ?? true,
    ip: overrides.ip || '203.0.113.10',
    socket: { remoteAddress: overrides.remoteAddress || '203.0.113.10' },
    headers,
    app: {
      get(key: string) {
        if (key === 'trust proxy') return overrides.trustProxy ?? false;
        return undefined;
      },
    },
    get(headerName: string) {
      return headers[headerName.toLowerCase()];
    },
    ...(overrides.extra || {}),
  };
}

test('sanitizeForLog redacts sensitive fields and masks PII', () => {
  const cleaned = sanitizeForLog({
    password: 'super-secret-password',
    otpCode: '123456',
    receiptNumber: '99887766',
    shippingAddress: 'تهران خیابان ولیعصر پلاک ۱۲',
    customerPhone: '09123456789',
    email: 'buyer@example.com',
    nested: {
      token: 'abcdefg',
      okField: 42,
    },
  }) as Record<string, any>;

  assert.equal(cleaned.password, '[REDACTED]');
  assert.equal(cleaned.otpCode, '[REDACTED]');
  assert.equal(cleaned.receiptNumber, '[REDACTED]');
  assert.equal(cleaned.shippingAddress, '[REDACTED]');
  assert.equal(cleaned.customerPhone, '***6789');
  assert.equal(cleaned.email, 'b***@example.com');
  assert.equal(cleaned.nested.token, '[REDACTED]');
  assert.equal(cleaned.nested.okField, 42);
});

test('maskPhoneForLog & maskEmailForLog preserve anonymity', () => {
  assert.equal(maskPhoneForLog('09121234567'), '***4567');
  assert.equal(maskPhoneForLog('123'), '***');
  assert.equal(maskEmailForLog('ali@dotvisionx.com'), 'a***@dotvisionx.com');
});

test('isIpv4InCidr & isCloudflarePeerIp verify Cloudflare network ranges accurately', () => {
  assert.equal(isIpv4InCidr('104.16.10.5', '104.16.0.0/13'), true);
  assert.equal(isIpv4InCidr('8.8.8.8', '104.16.0.0/13'), false);
  assert.equal(isCloudflarePeerIp('172.64.5.10'), true);
  assert.equal(isCloudflarePeerIp('::ffff:173.245.48.20'), true);
  assert.equal(isCloudflarePeerIp('198.51.100.22'), false);
});

test('resolveClientIp blocks spoofed cf-connecting-ip headers', () => {
  const prevTrustCf = process.env.TRUST_CLOUDFLARE;

  try {
    process.env.TRUST_CLOUDFLARE = '0';
    const spoofedReq = mockRequest({
      trustProxy: true,
      ip: '198.51.100.77',
      remoteAddress: '198.51.100.77',
      headers: {
        'cf-connecting-ip': '1.2.3.4',
        'cf-ray': 'fake-ray-id',
      },
    });
    assert.equal(resolveClientIp(spoofedReq), '198.51.100.77');

    // Even with TRUST_CLOUDFLARE=1, non-Cloudflare peer socket must not trust cf-connecting-ip
    process.env.TRUST_CLOUDFLARE = '1';
    assert.equal(resolveClientIp(spoofedReq), '198.51.100.77');

    // Real Cloudflare peer socket with TRUST_CLOUDFLARE=1 should trust cf-connecting-ip
    const validCfReq = mockRequest({
      trustProxy: true,
      ip: '104.16.10.5',
      remoteAddress: '104.16.10.5',
      headers: {
        'cf-connecting-ip': '203.0.113.55',
        'cf-ray': '89ab-cf',
      },
    });
    assert.equal(resolveClientIp(validCfReq), '203.0.113.55');
  } finally {
    if (prevTrustCf === undefined) delete process.env.TRUST_CLOUDFLARE;
    else process.env.TRUST_CLOUDFLARE = prevTrustCf;
  }
});

test('isRequestOriginAllowed accepts exact host behind HTTPS proxy and rejects foreign origins', () => {
  const req = mockRequest({
    protocol: 'http',
    secure: false,
    headers: {
      host: 'dotvisionx.com',
      'x-forwarded-proto': 'https',
    },
  });
  assert.equal(isRequestOriginAllowed(req, 'https://dotvisionx.com', { localAuthEnabled: true }), true);
  assert.equal(isRequestOriginAllowed(req, 'https://evil.example', { localAuthEnabled: true }), false);
});

test('extractPgErrorInfo extracts code and constraint cleanly', () => {
  const pgErr = Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
    constraint: 'coupon_redemptions_coupon_id_user_id_key',
  });
  const info = extractPgErrorInfo(pgErr);
  assert.equal(info.pgCode, '23505');
  assert.equal(info.pgConstraint, 'coupon_redemptions_coupon_id_user_id_key');
});
