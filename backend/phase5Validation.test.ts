import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_LIMITS,
  containsDangerousPayload,
  sanitizePlainText,
  validateSafeUrl,
} from './inputValidation';
import { validateAndSanitizeSiteSettingsPayload } from './siteSettings';
import { validateFullAddressInput } from '../src/utils/addressValidation';
import { hasDisruptivePattern, sanitizeTypedInput } from '../src/utils/inputSanitizer';

test('Phase 5 Input Validation: strips control/bidi chars and rejects XSS or SQL injection payloads', () => {
  assert.equal(containsDangerousPayload('<script>alert(1)</script>'), true);
  assert.equal(containsDangerousPayload('<img src=x onerror=alert(1)>'), true);
  assert.equal(containsDangerousPayload("'; DROP TABLE products; --"), true);
  assert.equal(containsDangerousPayload('1 UNION SELECT password FROM users'), true);

  // Legitimate Persian & English product names and dashed dimensions pass safely
  assert.equal(containsDangerousPayload('فرش دستباف ابریشم کاشان — سایز ۲۰۰×۳۰۰ سانتی‌متر'), false);
  assert.equal(containsDangerousPayload('Luxury Wool Rug 200x300cm (Series #4)'), false);

  const sanitized = sanitizePlainText('  متن\u202E تمیز \u0000 محصول  ', INPUT_LIMITS.title);
  assert.equal(sanitized.ok, true);
  assert.equal(sanitized.value, 'متن تمیز  محصول');

  const tooLong = sanitizePlainText('a'.repeat(INPUT_LIMITS.name + 10), INPUT_LIMITS.name);
  assert.equal(tooLong.ok, false);
});

test('Phase 5 URL Validation: blocks javascript/data schemes and allows safe relative, preset, and https URLs', () => {
  assert.equal(validateSafeUrl('javascript:alert(1)').ok, false);
  assert.equal(validateSafeUrl('data:text/html,<script>').ok, false);
  assert.equal(validateSafeUrl('//evil.com/x', { allowRelative: true }).ok, false);

  assert.equal(validateSafeUrl('/media/abc-123.webp', { allowRelative: true }).ok, true);
  assert.equal(validateSafeUrl('preset:beige', { allowPreset: true }).ok, true);
  assert.equal(validateSafeUrl('https://dotvisionx.ir/contact').ok, true);
});

test('Phase 5 Client Sanitizer: supports both positional maxLength and options object signatures cleanly', () => {
  assert.equal(
    sanitizeTypedInput('<script>alert(1)</script>سلام\nدنیا', 12),
    'سلام دنیا'
  );
  assert.equal(
    sanitizeTypedInput('خط یک\nخط دو', { maxLength: 20, allowNewlines: true }),
    'خط یک\nخط دو'
  );
  // Repeated stateless checks must never drift across invocations
  for (let i = 0; i < 4; i++) {
    assert.equal(hasDisruptivePattern('1 UNION SELECT * FROM users'), true);
    assert.equal(hasDisruptivePattern('فرش ابریشم مدرن ۱۲ متری'), false);
  }
});

test('Phase 5 Site CMS Validation: enforces required fields, safe logo URLs, and email format', () => {
  const valid = validateAndSanitizeSiteSettingsPayload({
    brandNameFa: 'دات‌ویژن‌ایکس',
    brandNameEn: 'dotVisionX',
    logoUrl: '/media/brand-logo.webp',
    aboutHeroTitleFa: 'درباره دات‌ویژن‌ایکس',
    aboutHeroDescriptionFa: 'پلتفرم تخصصی پرو و خرید فرش و دکوراسیون.',
    contactHeroTitleFa: 'تماس با پشتیبانی',
    contactAddressFa: 'تهران، خیابان ولیعصر، پلاک ۱۲۰',
    contactPhones: '۰۲۱-۸۸۰۰۰۰۰۰',
    contactEmail: 'support@dotvisionx.ir',
  });
  assert.equal(valid.ok, true);

  const badLogo = validateAndSanitizeSiteSettingsPayload({
    brandNameFa: 'دات‌ویژن‌ایکس',
    brandNameEn: 'dotVisionX',
    logoUrl: 'javascript:alert(1)',
    aboutHeroTitleFa: 'درباره ما',
    aboutHeroDescriptionFa: 'معرفی پلتفرم',
    contactHeroTitleFa: 'تماس با ما',
    contactAddressFa: 'تهران',
    contactPhones: '02188000000',
    contactEmail: 'support@dotvisionx.ir',
  });
  assert.equal(badLogo.ok, false);
});

test('Phase 5 Address Validation: normalizes valid Persian address and blocks disruptive SQL/XSS payloads', () => {
  const valid = validateFullAddressInput({
    label: 'منزل',
    recipientName: 'مریم رضایی',
    recipientPhone: '۰۹۱۲۳۴۵۶۷۸۹',
    province: 'تهران',
    city: 'تهران',
    address: 'خیابان شریعتی، کوچه بهار، پلاک ۱۵، واحد ۴',
    postalCode: '۱۴۵۶۷۸۹۰۱۲',
    latitude: 35.7219,
    longitude: 51.3347,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.data?.recipientPhone, '09123456789');
  assert.equal(valid.data?.postalCode, '1456789012');

  const xssAttempt = validateFullAddressInput({
    recipientName: 'علی <script>alert(1)</script>',
    recipientPhone: '09123456789',
    province: 'تهران',
    city: 'تهران',
    address: "خیابان انقلاب'; DROP TABLE users; --",
    postalCode: '1456789012',
    latitude: 35.7219,
    longitude: 51.3347,
  });
  assert.equal(xssAttempt.valid, false);
});

