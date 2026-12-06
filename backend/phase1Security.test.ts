import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EmailLoginLockoutTracker,
  classifyOrderDbError,
  isForbiddenSvgImage,
  isProxyHostAllowed,
  validateClientErrorReport,
} from './phase1Security';

test('EmailLoginLockoutTracker locks after maxFailures within window and resets on success', () => {
  const tracker = new EmailLoginLockoutTracker({
    maxFailures: 10,
    windowMs: 15 * 60_000,
    lockoutMs: 15 * 60_000,
  });

  const t0 = 1_700_000_000_000;
  for (let i = 1; i <= 9; i++) {
    const res = tracker.recordFailure('User@Example.com ', t0 + i * 1000);
    assert.equal(res.locked, false);
  }
  const locked = tracker.recordFailure('user@example.com', t0 + 10_000);
  assert.equal(locked.locked, true);
  assert.equal(locked.retryAfterSec, 900);

  const checkDuringLock = tracker.checkLocked('user@example.com', t0 + 70_000);
  assert.equal(checkDuringLock.locked, true);
  assert.ok(checkDuringLock.retryAfterSec > 800);

  const checkAfterExpiry = tracker.checkLocked('user@example.com', t0 + 10_000 + 15 * 60_000 + 1);
  assert.equal(checkAfterExpiry.locked, false);

  tracker.recordFailure('other@example.com', t0);
  tracker.clearSuccess('other@example.com');
  assert.equal(tracker.checkLocked('other@example.com', t0 + 1000).locked, false);
});

test('classifyOrderDbError distinguishes coupon redemptions from request_key and invoice 23505 collisions', () => {
  const couponErr = classifyOrderDbError({
    code: '23505',
    constraint: 'coupon_redemptions_coupon_id_user_id_key',
  });
  assert.equal(couponErr.status, 409);
  assert.equal(couponErr.kind, 'coupon_already_used');

  const idempotencyErr = classifyOrderDbError({
    code: '23505',
    constraint: 'orders_request_key_hash_key',
  });
  assert.equal(idempotencyErr.status, 409);
  assert.equal(idempotencyErr.kind, 'duplicate_request_key');
  assert.equal(idempotencyErr.code, 'ORDER_CONCURRENT_DUPLICATE');

  const invoiceErr = classifyOrderDbError({
    code: '23505',
    constraint: 'orders_invoice_number_key',
  });
  assert.equal(invoiceErr.kind, 'duplicate_invoice');

  const genericErr = classifyOrderDbError(new Error('connection timeout'));
  assert.equal(genericErr.status, 503);
  assert.equal(genericErr.kind, 'db_error');
});

test('isForbiddenSvgImage blocks SVG mime types and file extensions while permitting raster images', () => {
  assert.equal(isForbiddenSvgImage('https://cdn.example.com/icon.svg?v=1', 'image/png'), true);
  assert.equal(isForbiddenSvgImage('https://cdn.example.com/file', 'image/svg+xml; charset=utf-8'), true);
  assert.equal(isForbiddenSvgImage('https://cdn.example.com/pic.jpg', 'image/jpeg'), false);
  assert.equal(isForbiddenSvgImage('https://cdn.example.com/pic.webp?w=800', 'image/webp'), false);
});

test('isProxyHostAllowed supports wildcard subdomains and permissive empty default', () => {
  assert.equal(isProxyHostAllowed('images.unsplash.com', ''), true);
  assert.equal(isProxyHostAllowed('images.unsplash.com', 'images.unsplash.com,*.cdn.ir'), true);
  assert.equal(isProxyHostAllowed('a.cdn.ir', 'images.unsplash.com,*.cdn.ir'), true);
  assert.equal(isProxyHostAllowed('evil.com', 'images.unsplash.com,*.cdn.ir'), false);
});

test('validateClientErrorReport strips route query strings and enforces bounds', () => {
  assert.equal(validateClientErrorReport(null), null);
  assert.equal(validateClientErrorReport({ message: '   ' }), null);

  const report = validateClientErrorReport({
    source: 'ErrorBoundary',
    name: 'TypeError',
    message: 'Cannot read properties of undefined',
    route: '/checkout?token=secret123#hash',
    requestId: 'dvx-123456',
  });
  assert.ok(report);
  assert.equal(report?.route, '/checkout');
  assert.equal(report?.requestId, 'dvx-123456');
});
