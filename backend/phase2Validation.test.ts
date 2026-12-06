import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateIranPostalCode,
  validateIranMobile,
  validateCoordinates,
  validateReceiptNumber,
  validateFullAddressInput,
} from '../src/utils/addressValidation';
import {
  canTransitionOrderStatus,
  shouldReleaseCouponOnCancel,
  resolveInitialPaymentStatus,
  formatReadableInvoiceNumber,
} from './phase2Validation';

test('validateIranPostalCode normalizes Persian digits and rejects invalid patterns', () => {
  const ok = validateIranPostalCode('۱۴۳۹۹-۵۳۱۱۱');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, '1439953111');

  assert.equal(validateIranPostalCode('').valid, false);
  assert.equal(validateIranPostalCode('0000000000').valid, false);
  assert.equal(validateIranPostalCode('0123456789').valid, false);
  assert.equal(validateIranPostalCode('1111111111').valid, false);
  assert.equal(validateIranPostalCode('12345').valid, false);
});

test('validateIranMobile accepts 09, +98, and Persian digits', () => {
  const a = validateIranMobile('۰۹۱۲-۳۴۵-۶۷۸۹');
  assert.equal(a.valid, true);
  assert.equal(a.normalized, '09123456789');

  const b = validateIranMobile('+989123456789');
  assert.equal(b.valid, true);
  assert.equal(b.normalized, '09123456789');

  assert.equal(validateIranMobile('02188776655').valid, false);
  assert.equal(validateIranMobile('091234').valid, false);
});

test('validateCoordinates enforces non-zero finite coordinates', () => {
  assert.equal(validateCoordinates(null, 51.3).valid, false);
  assert.equal(validateCoordinates(0, 0).valid, false);
  assert.equal(validateCoordinates(95, 51.3).valid, false);

  const valid = validateCoordinates('35.6891975', '51.3889736');
  assert.equal(valid.valid, true);
  assert.equal(valid.lat, 35.689197);
  assert.equal(valid.lng, 51.388974);
});

test('validateFullAddressInput requires map coordinates, 10-digit postal code, and detailed street address', () => {
  const missingCoords = validateFullAddressInput({
    recipientName: 'سارا محمدی',
    recipientPhone: '۰۹۱۲۱۱۱۲۲۳۳',
    province: 'تهران',
    city: 'تهران',
    address: 'خیابان ولیعصر، نبش کوچه بهار، پلاک ۱۲',
    postalCode: '۱۴۳۹۹۵۳۱۱۱',
  });
  assert.equal(missingCoords.valid, false);

  const ok = validateFullAddressInput({
    recipientName: 'سارا محمدی',
    recipientPhone: '۰۹۱۲۱۱۱۲۲۳۳',
    province: 'تهران',
    city: 'تهران',
    address: 'خیابان ولیعصر، نبش کوچه بهار، پلاک ۱۲',
    postalCode: '۱۴۳۹۹۵۳۱۱۱',
    latitude: 35.715,
    longitude: 51.404,
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.postalCode, '1439953111');
    assert.equal(ok.data.recipientPhone, '09121112233');
  }
});

test('order state machine enforces monotonic lifecycle and releases coupons on pre-completion cancel', () => {
  assert.equal(canTransitionOrderStatus('submitted', 'processing').allowed, true);
  assert.equal(canTransitionOrderStatus('processing', 'completed').allowed, true);
  assert.equal(canTransitionOrderStatus('completed', 'submitted').allowed, false);
  assert.equal(canTransitionOrderStatus('cancelled', 'completed').allowed, false);
  assert.equal(canTransitionOrderStatus('submitted', 'completed').allowed, false);

  assert.equal(shouldReleaseCouponOnCancel('submitted', 'cancelled'), true);
  assert.equal(shouldReleaseCouponOnCancel('processing', 'cancelled'), true);
  assert.equal(shouldReleaseCouponOnCancel('completed', 'cancelled'), false);

  assert.equal(resolveInitialPaymentStatus('card_to_card'), 'pending_verification');
  assert.equal(resolveInitialPaymentStatus('cod'), 'cod_pending');
  assert.equal(validateReceiptNumber('۱۲۳۴۵۶').valid, true);
  assert.equal(validateReceiptNumber('12').valid, false);
  assert.equal(formatReadableInvoiceNumber(1042, new Date('2026-11-29T10:00:00Z')), 'DVX-2611-1042');
});
